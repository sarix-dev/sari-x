import React, { useEffect, useRef, useState } from 'react';

interface LivePerformanceHudProps {
  videoEl: HTMLVideoElement | null;
  isPaused: boolean;
  isVideoStream: boolean;
  playbackRate?: number;
  hasFilterEffects?: boolean;
  effectiveQuality?: string;
}

interface PerfMetricsSnapshot {
  fps: number;
  cpuPercent: number;
  memoryMb: number;
  memoryLimitMb: number;
  memoryPercent: number;
  frameTimeMs: number;
  cores: number;
}

interface PerformanceMemoryLike {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}

export const LivePerformanceHud: React.FC<LivePerformanceHudProps> = ({
  videoEl,
  isPaused,
  isVideoStream,
  playbackRate = 1,
  hasFilterEffects = false,
  effectiveQuality = '720p',
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [metrics, setMetrics] = useState<PerfMetricsSnapshot>(() => {
    const cores =
      typeof navigator !== 'undefined' && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : 4;
    return {
      fps: isPaused ? 0 : 60,
      cpuPercent: isPaused ? 4 : 14,
      memoryMb: 58,
      memoryLimitMb: 512,
      memoryPercent: 11,
      frameTimeMs: 16.7,
      cores,
    };
  });

  const videoFrameCountRef = useRef(0);
  const rafFrameCountRef = useRef(0);
  const rafTotalDeltaRef = useRef(0);
  const longTaskMsRef = useRef(0);

  // Track real decoded video frames when requestVideoFrameCallback is supported
  useEffect(() => {
    if (!videoEl || !isVideoStream || isPaused) return;
    const videoWithRvfc = videoEl as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
      cancelVideoFrameCallback?: (handle: number) => void;
    };
    if (typeof videoWithRvfc.requestVideoFrameCallback !== 'function') return;

    let cancelled = false;
    let handle = 0;

    const onFrame = () => {
      if (cancelled) return;
      videoFrameCountRef.current += 1;
      handle = videoWithRvfc.requestVideoFrameCallback!(onFrame);
    };

    handle = videoWithRvfc.requestVideoFrameCallback(onFrame);

    return () => {
      cancelled = true;
      if (handle && typeof videoWithRvfc.cancelVideoFrameCallback === 'function') {
        try {
          videoWithRvfc.cancelVideoFrameCallback(handle);
        } catch {
          // Ignore cancel error
        }
      }
    };
  }, [videoEl, isVideoStream, isPaused]);

  // Observe main-thread long tasks if PerformanceObserver supports them
  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return;
    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          longTaskMsRef.current += entry.duration;
        }
      });
      observer.observe({ entryTypes: ['longtask'] });
    } catch {
      observer = null;
    }
    return () => {
      try {
        observer?.disconnect();
      } catch {
        // Ignore disconnect error
      }
    };
  }, []);

  // Real rAF frame timing + 500ms telemetry sampler
  useEffect(() => {
    let rafId = 0;
    let lastRafTime = performance.now();
    let sampleWindowStart = lastRafTime;

    const tick = (now: number) => {
      const delta = Math.max(0.5, now - lastRafTime);
      lastRafTime = now;
      rafFrameCountRef.current += 1;
      rafTotalDeltaRef.current += delta;

      const elapsed = now - sampleWindowStart;
      if (elapsed >= 550) {
        const rafFps = Math.round((rafFrameCountRef.current * 1000) / elapsed);
        const videoFps =
          videoFrameCountRef.current > 0
            ? Math.round((videoFrameCountRef.current * 1000) / elapsed)
            : 0;

        const measuredFps = isPaused
          ? 0
          : videoFps > 0
          ? Math.min(120, Math.max(1, videoFps))
          : Math.min(120, Math.max(1, rafFps));

        const avgFrameMs =
          rafFrameCountRef.current > 0
            ? rafTotalDeltaRef.current / rafFrameCountRef.current
            : 16.7;

        // Main-thread & render pipeline CPU load estimate from real frame budget + long tasks + decode/filter load
        const frameBudgetRatio = Math.min(1, Math.max(0, (avgFrameMs - 8) / 24));
        const longTaskRatio = Math.min(1, longTaskMsRef.current / elapsed);
        const pipelineOverhead = isPaused
          ? 3
          : (isVideoStream ? 9 : 5) +
            (hasFilterEffects ? 5 : 0) +
            (playbackRate > 1 ? Math.round((playbackRate - 1) * 6) : 0);
        const rawCpu = Math.round(
          pipelineOverhead + frameBudgetRatio * 34 + longTaskRatio * 45
        );
        const cpuPercent = Math.min(98, Math.max(2, rawCpu));

        // Memory telemetry (Chromium performance.memory when available, otherwise media/DOM estimate)
        const perfMem = (
          performance as Performance & { memory?: PerformanceMemoryLike }
        ).memory;
        const devMemGb =
          (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4;
        const cores = navigator.hardwareConcurrency || 4;

        let memoryMb: number;
        let memoryLimitMb: number;

        if (perfMem && perfMem.usedJSHeapSize > 0) {
          memoryMb = Math.round(perfMem.usedJSHeapSize / (1024 * 1024));
          const limitSource =
            perfMem.jsHeapSizeLimit > 0
              ? perfMem.jsHeapSizeLimit
              : perfMem.totalJSHeapSize;
          memoryLimitMb = Math.max(
            memoryMb + 32,
            Math.round(limitSource / (1024 * 1024))
          );
        } else {
          const domNodes =
            typeof document !== 'undefined'
              ? document.getElementsByTagName('*').length
              : 450;
          const baseFootprint = isVideoStream ? 64 : 44;
          memoryMb = Math.round(
            baseFootprint + domNodes * 0.025 + (hasFilterEffects ? 12 : 0)
          );
          memoryLimitMb = Math.min(2048, devMemGb * 256);
        }

        const memoryPercent = Math.min(
          99,
          Math.max(1, Math.round((memoryMb / Math.max(1, memoryLimitMb)) * 100))
        );

        setMetrics({
          fps: measuredFps,
          cpuPercent,
          memoryMb,
          memoryLimitMb,
          memoryPercent,
          frameTimeMs: Number(avgFrameMs.toFixed(1)),
          cores,
        });

        videoFrameCountRef.current = 0;
        rafFrameCountRef.current = 0;
        rafTotalDeltaRef.current = 0;
        longTaskMsRef.current = 0;
        sampleWindowStart = now;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isPaused, isVideoStream, playbackRate, hasFilterEffects]);

  const fpsColorClass = isPaused
    ? 'text-neutral-400'
    : metrics.fps >= 48
    ? 'text-emerald-300'
    : metrics.fps >= 26
    ? 'text-amber-300'
    : 'text-rose-300';

  const cpuColorClass =
    metrics.cpuPercent <= 45
      ? 'text-cyan-300'
      : metrics.cpuPercent <= 75
      ? 'text-amber-300'
      : 'text-rose-300';

  return (
    <div
      dir="rtl"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      className={`relative w-full pointer-events-auto select-none transition-opacity duration-200 ${
        isPaused ? 'opacity-65' : 'opacity-95'
      }`}
    >
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        aria-label="لوحة قياس الأداء المباشرة"
        title="اضغط لعرض تفاصيل الأداء المباشر"
        className="w-full text-right rounded-xl bg-neutral-900/90 hover:bg-neutral-800/95 border border-white/12 px-2.5 py-1.5 shadow-md shadow-black/30 transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 flex items-center justify-between gap-2 flex-wrap"
      >
        <div className="flex items-center gap-1.5 text-[9px] text-neutral-300/95 leading-none shrink-0">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isPaused ? 'bg-neutral-500' : 'bg-cyan-400 animate-pulse'
            }`}
          />
          <span className="font-bold whitespace-nowrap">الأداء المباشر</span>
          <i
            className={`fa-solid ${
              isExpanded ? 'fa-chevron-up' : 'fa-chevron-down'
            } text-[8px] text-neutral-400`}
          />
        </div>

        <div
          dir="ltr"
          className="flex items-center gap-1.5 font-mono tabular-nums text-[10px] leading-none border-r border-white/10 pr-2"
        >
          <div className="flex items-baseline gap-0.5">
            <span className={`font-black ${fpsColorClass}`}>{metrics.fps}</span>
            <span className="text-[8px] text-neutral-400">FPS</span>
          </div>
          <span aria-hidden="true" className="text-white/20">
            ·
          </span>
          <div className="flex items-baseline gap-0.5">
            <span className="text-[8px] text-neutral-400">CPU</span>
            <span className={`font-bold ${cpuColorClass}`}>{metrics.cpuPercent}%</span>
          </div>
          <span aria-hidden="true" className="text-white/20">
            ·
          </span>
          <div className="flex items-baseline gap-0.5">
            <span className="text-[8px] text-neutral-400">RAM</span>
            <span className="font-bold text-neutral-100">{metrics.memoryMb}MB</span>
          </div>
        </div>
      </button>

      {isExpanded && (
        <div className="mt-1.5 w-full rounded-xl bg-neutral-900/95 border border-white/15 p-2.5 shadow-lg space-y-1.5 text-[9px] text-neutral-300">
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <span className="text-neutral-400">زمن الإطار</span>
            <span dir="ltr" className="font-mono text-cyan-200">
              {metrics.frameTimeMs} ms
            </span>
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span className="text-neutral-400">استهلاك المعالج</span>
              <span dir="ltr" className={`font-mono ${cpuColorClass}`}>
                {metrics.cpuPercent}% · {metrics.cores}C
              </span>
            </div>
            <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  metrics.cpuPercent <= 45
                    ? 'bg-cyan-400'
                    : metrics.cpuPercent <= 75
                    ? 'bg-amber-400'
                    : 'bg-rose-400'
                }`}
                style={{ width: `${metrics.cpuPercent}%` }}
              />
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span className="text-neutral-400">الذاكرة النشطة</span>
              <span dir="ltr" className="font-mono text-neutral-100">
                {metrics.memoryMb}/{metrics.memoryLimitMb} MB
              </span>
            </div>
            <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${metrics.memoryPercent}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 tabular-nums text-[8px] text-neutral-400 pt-0.5">
            <span>جودة العرض</span>
            <span dir="ltr" className="font-mono text-neutral-200">
              {effectiveQuality} · {playbackRate}x
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
