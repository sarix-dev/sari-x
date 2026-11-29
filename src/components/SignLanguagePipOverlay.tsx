import React, { useEffect, useMemo, useRef, useState } from 'react';
import { VideoPost } from '../types.ts';

interface SignLanguagePipOverlayProps {
  video: VideoPost;
  currentTimeSec: number;
  durationSec: number;
  isPaused: boolean;
  playbackRate?: number;
}

interface SignSegment {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  gestureMode: 'intro' | 'explain' | 'enumerate' | 'focus' | 'summary';
}

function buildSignSegments(video: VideoPost, durationSec: number): SignSegment[] {
  const safeDuration = Math.max(durationSec, 8);
  if (video.autoCaptions && video.autoCaptions.length > 0) {
    const modes: SignSegment['gestureMode'][] = ['intro', 'explain', 'enumerate', 'focus', 'summary'];
    return video.autoCaptions.map((cap, idx) => ({
      id: cap.id || `cap-${idx}`,
      startSec: cap.startSec,
      endSec: Math.max(cap.endSec, cap.startSec + 1.5),
      text: cap.text,
      gestureMode: modes[idx % modes.length],
    }));
  }

  const cleanedCaption = (video.caption || '')
    .replace(/#[\p{L}\p{N}_]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  const rawParts: string[] = [];
  if (video.postTitle?.trim()) {
    rawParts.push(video.postTitle.trim());
  }
  if (cleanedCaption) {
    const sentenceChunks = cleanedCaption
      .split(/[.!؟،\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6);
    rawParts.push(...sentenceChunks);
  }

  const uniqueParts = Array.from(new Set(rawParts)).slice(0, 5);
  const parts =
    uniqueParts.length > 0
      ? uniqueParts
      : ['ترجمة لغة الإشارة متزامنة مع المحتوى التعليمي'];

  const sliceLen = safeDuration / parts.length;
  const modes: SignSegment['gestureMode'][] = ['intro', 'explain', 'enumerate', 'focus', 'summary'];

  return parts.map((text, idx) => ({
    id: `seg-${idx}`,
    startSec: idx * sliceLen,
    endSec: (idx + 1) * sliceLen,
    text,
    gestureMode: modes[idx % modes.length],
  }));
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawSignHand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  openness: number,
  side: 'left' | 'right',
  fingerCount: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const flip = side === 'left' ? -1 : 1;

  // Wrist & Palm
  ctx.fillStyle = '#e7bfa0';
  ctx.strokeStyle = 'rgba(120, 72, 46, 0.45)';
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, -6.5, -7.5, 13, 14, 5);
  ctx.fill();
  ctx.stroke();

  // Thumb
  ctx.save();
  ctx.translate(flip * 6.5, 0);
  ctx.rotate(flip * (0.45 + openness * 0.35));
  drawRoundedRectPath(ctx, -2, -7.5, 4, 9, 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Four articulated fingers
  const fingerOffsets = [-4.2, -1.4, 1.4, 4.2];
  const fingerHeights = [9.5, 11.5, 10.5, 8.5];
  for (let i = 0; i < 4; i++) {
    const isExtended = i < fingerCount;
    const h = isExtended ? fingerHeights[i] * (0.65 + 0.35 * openness) : 4.5;
    const splay = (i - 1.5) * (0.14 * openness);
    ctx.save();
    ctx.translate(fingerOffsets[i], -6.5);
    ctx.rotate(splay);
    drawRoundedRectPath(ctx, -1.5, -h, 3, h, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function renderInterpreterFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  gestureMode: SignSegment['gestureMode'],
  isPaused: boolean
) {
  ctx.clearRect(0, 0, width, height);

  // Dark studio background tailored for clear sign-language hand contrast
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#0b1220');
  bgGrad.addColorStop(0.55, '#0f172a');
  bgGrad.addColorStop(1, '#090d16');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle studio backlight halo behind interpreter
  const halo = ctx.createRadialGradient(width * 0.5, height * 0.42, 6, width * 0.5, height * 0.42, width * 0.56);
  halo.addColorStop(0, 'rgba(34, 211, 238, 0.16)');
  halo.addColorStop(0.6, 'rgba(56, 189, 248, 0.05)');
  halo.addColorStop(1, 'rgba(9, 13, 22, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  const cx = width * 0.5;
  const phase = timeSec * 3.1;
  const headNod = isPaused ? 0 : Math.sin(phase * 0.7) * 1.8;
  const headTilt = isPaused ? 0 : Math.sin(phase * 0.45) * 0.04;

  // Shoulders & Dark Studio Blazer (high contrast for hands)
  ctx.save();
  ctx.fillStyle = '#182235';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.36, height + 4);
  ctx.quadraticCurveTo(cx - width * 0.34, height * 0.58, cx - width * 0.14, height * 0.53);
  ctx.lineTo(cx + width * 0.14, height * 0.53);
  ctx.quadraticCurveTo(cx + width * 0.34, height * 0.58, cx + width * 0.36, height + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner subtle V-neck collar detail
  ctx.fillStyle = '#0b1220';
  ctx.beginPath();
  ctx.moveTo(cx - 10, height * 0.53);
  ctx.lineTo(cx, height * 0.67);
  ctx.lineTo(cx + 10, height * 0.53);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Neck & Head
  ctx.save();
  ctx.translate(cx, height * 0.34 + headNod);
  ctx.rotate(headTilt);

  // Neck
  ctx.fillStyle = '#d7ac8c';
  drawRoundedRectPath(ctx, -7, 13, 14, 17, 5);
  ctx.fill();

  // Hair / Head contour
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(0, -3, 18, 21, 0, 0, Math.PI * 2);
  ctx.fill();

  // Face
  ctx.fillStyle = '#e7bfa0';
  ctx.beginPath();
  ctx.ellipse(0, 1, 15.5, 18.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Top hair sweep
  ctx.fillStyle = '#162032';
  ctx.beginPath();
  ctx.arc(0, -5, 16.2, Math.PI * 1.05, Math.PI * 1.95);
  ctx.quadraticCurveTo(6, -10, -14, -7);
  ctx.closePath();
  ctx.fill();

  // Eyes & eyebrows (subtle natural blinking synced to timeSec)
  const blinkCycle = timeSec % 4.2;
  const isBlinking = !isPaused && blinkCycle > 4.02;
  ctx.strokeStyle = '#1e293b';
  ctx.fillStyle = '#1e293b';
  ctx.lineWidth = 1.3;

  [-5.5, 5.5].forEach((ex) => {
    // Eyebrow
    ctx.beginPath();
    ctx.moveTo(ex - 3.2, -4.5);
    ctx.quadraticCurveTo(ex, -6, ex + 3.2, -4.5);
    ctx.stroke();

    if (isBlinking) {
      ctx.beginPath();
      ctx.moveTo(ex - 2.5, -0.5);
      ctx.lineTo(ex + 2.5, -0.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(ex, -0.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Gentle focused mouth expression
  const mouthOpen = isPaused ? 0 : Math.abs(Math.sin(phase * 1.25)) * 1.4;
  ctx.strokeStyle = '#9c664e';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, 8);
  ctx.quadraticCurveTo(0, 9.5 + mouthOpen, 4, 8);
  ctx.stroke();
  ctx.restore();

  // Expressive gesture targets driven strictly by currentTimeSec & gestureMode
  let leftHandX = cx - width * 0.2;
  let leftHandY = height * 0.7;
  let rightHandX = cx + width * 0.2;
  let rightHandY = height * 0.66;
  let leftAngle = -0.3;
  let rightAngle = 0.28;
  let leftOpen = 0.85;
  let rightOpen = 0.9;
  let leftFingers = 4;
  let rightFingers = 4;

  if (gestureMode === 'intro') {
    leftHandX = cx - width * (0.18 + 0.05 * Math.sin(phase));
    leftHandY = height * (0.68 - 0.06 * Math.cos(phase));
    rightHandX = cx + width * (0.18 + 0.06 * Math.sin(phase + 0.6));
    rightHandY = height * (0.64 - 0.08 * Math.sin(phase));
    leftAngle = -0.35 + 0.25 * Math.sin(phase);
    rightAngle = 0.35 - 0.28 * Math.cos(phase);
    leftFingers = 4;
    rightFingers = 4;
  } else if (gestureMode === 'enumerate') {
    const countStep = Math.floor((timeSec * 1.2) % 3) + 1;
    leftHandX = cx - width * 0.16;
    leftHandY = height * 0.72;
    leftAngle = -0.15;
    leftOpen = 0.45;
    leftFingers = 4;
    rightHandX = cx + width * (0.12 + 0.07 * Math.sin(phase * 1.1));
    rightHandY = height * (0.58 - 0.06 * Math.abs(Math.cos(phase)));
    rightAngle = 0.12 * Math.sin(phase);
    rightFingers = countStep;
    rightOpen = 0.95;
  } else if (gestureMode === 'focus') {
    leftHandX = cx - width * (0.09 + 0.06 * Math.cos(phase));
    leftHandY = height * (0.67 + 0.04 * Math.sin(phase));
    rightHandX = cx + width * (0.09 + 0.06 * Math.cos(phase));
    rightHandY = height * (0.65 - 0.05 * Math.sin(phase));
    leftAngle = -0.55 + 0.2 * Math.sin(phase);
    rightAngle = 0.55 - 0.2 * Math.sin(phase);
    leftFingers = 2;
    rightFingers = 2;
    leftOpen = 0.75;
    rightOpen = 0.85;
  } else if (gestureMode === 'summary') {
    const sweep = Math.sin(phase * 0.85);
    leftHandX = cx - width * (0.15 + 0.08 * sweep);
    leftHandY = height * (0.69 - 0.05 * Math.cos(phase));
    rightHandX = cx + width * (0.15 + 0.08 * sweep);
    rightHandY = height * (0.69 - 0.05 * Math.cos(phase));
    leftAngle = -0.45 * sweep;
    rightAngle = 0.45 * sweep;
    leftFingers = 4;
    rightFingers = 4;
  } else {
    // 'explain' rhythmic natural bilingual-friendly signing
    leftHandX = cx - width * (0.16 + 0.07 * Math.sin(phase * 0.9));
    leftHandY = height * (0.71 - 0.06 * Math.sin(phase * 1.3));
    rightHandX = cx + width * (0.14 + 0.09 * Math.cos(phase * 1.1));
    rightHandY = height * (0.62 - 0.08 * Math.sin(phase * 1.4));
    leftAngle = -0.3 + 0.28 * Math.cos(phase);
    rightAngle = 0.25 + 0.35 * Math.sin(phase * 1.2);
    leftOpen = 0.65 + 0.3 * Math.sin(phase);
    rightOpen = 0.7 + 0.3 * Math.cos(phase);
    leftFingers = 4;
    rightFingers = Math.sin(phase * 0.6) > 0 ? 4 : 2;
  }

  // Draw articulated forearms from shoulders to active hand coordinates
  const drawForearm = (shoulderX: number, shoulderY: number, handX: number, handY: number) => {
    const elbowX = shoulderX + (handX - shoulderX) * 0.35 + (shoulderX < cx ? -10 : 10);
    const elbowY = Math.max(shoulderY + 18, handY + 14);
    ctx.strokeStyle = '#1e293b';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10.5;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(handX, handY + 4);
    ctx.stroke();

    // Subtle sleeve rim
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };

  drawForearm(cx - width * 0.24, height * 0.62, leftHandX, leftHandY);
  drawForearm(cx + width * 0.24, height * 0.62, rightHandX, rightHandY);

  drawSignHand(ctx, leftHandX, leftHandY, leftAngle, leftOpen, 'left', leftFingers);
  drawSignHand(ctx, rightHandX, rightHandY, rightAngle, rightOpen, 'right', rightFingers);
}

export const SignLanguagePipOverlay: React.FC<SignLanguagePipOverlayProps> = ({
  video,
  currentTimeSec,
  durationSec,
  isPaused,
  playbackRate = 1,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const signVideoRef = useRef<HTMLVideoElement | null>(null);
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  // Reset per-video collapse/position smoothly when switching videos
  useEffect(() => {
    setIsMinimized(false);
  }, [video.id]);

  const segments = useMemo(() => buildSignSegments(video, durationSec), [video, durationSec]);

  const activeSegment = useMemo(() => {
    const t = Math.max(0, currentTimeSec);
    return (
      segments.find((seg) => t >= seg.startSec && t <= seg.endSec) ||
      segments[segments.length - 1]
    );
  }, [segments, currentTimeSec]);

  // Sync external sign-language video track if present
  useEffect(() => {
    const el = signVideoRef.current;
    if (!el || !video.signLanguageVideoUrl) return;
    el.playbackRate = playbackRate;
    if (Math.abs(el.currentTime - currentTimeSec) > 0.45) {
      try {
        el.currentTime = currentTimeSec;
      } catch {
        // Ignore seek constraint before metadata
      }
    }
    if (isPaused) {
      if (!el.paused) el.pause();
    } else if (el.paused) {
      el.play().catch(() => {});
    }
  }, [video.signLanguageVideoUrl, currentTimeSec, isPaused, playbackRate]);

  // Draw synchronized animated Sign Language Interpreter onto the PiP video canvas
  useEffect(() => {
    if (isMinimized || video.signLanguageVideoUrl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const cssWidth = isExpanded ? 148 : 116;
    const cssHeight = isExpanded ? 142 : 108;

    if (canvas.width !== cssWidth * dpr || canvas.height !== cssHeight * dpr) {
      canvas.width = cssWidth * dpr;
      canvas.height = cssHeight * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    renderInterpreterFrame(
      ctx,
      cssWidth,
      cssHeight,
      currentTimeSec * (playbackRate || 1),
      activeSegment.gestureMode,
      isPaused
    );
    ctx.restore();
  }, [
    isMinimized,
    isExpanded,
    video.signLanguageVideoUrl,
    currentTimeSec,
    playbackRate,
    activeSegment.gestureMode,
    isPaused,
  ]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setIsDragging(true);
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - dragOriginRef.current.pointerX;
    const dy = e.clientY - dragOriginRef.current.pointerY;
    const clampedX = Math.max(-220, Math.min(12, dragOriginRef.current.startX + dx));
    const clampedY = Math.max(0, Math.min(340, dragOriginRef.current.startY + dy));
    setOffset({ x: clampedX, y: clampedY });
  };

  const handleDragPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    e.stopPropagation();
    dragOriginRef.current = null;
    setIsDragging(false);
  };

  const progressRatio = Math.max(0, Math.min(100, (currentTimeSec / Math.max(durationSec, 0.5)) * 100));

  if (isMinimized) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        className="absolute top-6 right-3 z-35 pointer-events-auto"
      >
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          aria-label="إظهار نافذة ترجمة لغة الإشارة"
          className="min-h-[34px] px-3 py-1.5 rounded-xl bg-neutral-950/90 hover:bg-neutral-900 backdrop-blur-md border border-cyan-400/60 text-cyan-200 shadow-xl flex items-center gap-1.5 text-[11px] font-bold cursor-pointer transition-colors"
        >
          <i className="fa-solid fa-hands text-cyan-400 text-xs" />
          <span>مترجم الإشارة</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="نافذة ترجمة لغة الإشارة للمقطع التعليمي"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onPointerDown={handleDragPointerDown}
      onPointerMove={handleDragPointerMove}
      onPointerUp={handleDragPointerEnd}
      onPointerCancel={handleDragPointerEnd}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
      className={`absolute top-6 right-3 z-35 pointer-events-auto select-none touch-none rounded-2xl overflow-hidden bg-neutral-950/92 backdrop-blur-md border shadow-[0_14px_34px_rgba(0,0,0,0.72)] transition-[width,border-color] duration-200 ${
        isExpanded ? 'w-[148px]' : 'w-[116px]'
      } ${
        isDragging ? 'border-cyan-400 cursor-grabbing' : 'border-white/20 hover:border-cyan-400/70 cursor-grab'
      }`}
    >
      {/* Compact PiP Top Header */}
      <div className="px-2 py-1 bg-black/75 border-b border-white/10 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              isPaused ? 'bg-amber-400' : 'bg-cyan-400 animate-pulse'
            }`}
          />
          <span className="text-[9px] font-black text-cyan-200 truncate">لغة الإشارة</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? 'تصغير نافذة لغة الإشارة' : 'تكبير نافذة لغة الإشارة'}
            title={isExpanded ? 'تصغير النافذة' : 'تكبير النافذة'}
            className="w-5 h-5 rounded-md bg-white/10 hover:bg-white/20 text-neutral-200 flex items-center justify-center text-[9px] cursor-pointer"
          >
            <i className={`fa-solid ${isExpanded ? 'fa-compress' : 'fa-expand'}`} />
          </button>
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            aria-label="طي نافذة لغة الإشارة"
            title="طي النافذة مؤقتاً"
            className="w-5 h-5 rounded-md bg-white/10 hover:bg-rose-500/30 text-neutral-200 flex items-center justify-center text-[9px] cursor-pointer"
          >
            <i className="fa-solid fa-minus" />
          </button>
        </div>
      </div>

      {/* Synchronized Sign Language Video Frame */}
      <div className={`relative w-full overflow-hidden bg-slate-950 ${isExpanded ? 'h-[142px]' : 'h-[108px]'}`}>
        {video.signLanguageVideoUrl ? (
          <video
            ref={signVideoRef}
            src={video.signLanguageVideoUrl}
            muted
            loop
            playsInline
            className="w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <canvas
            ref={canvasRef}
            className="w-full h-full block pointer-events-none"
          />
        )}

        {/* Synced Pause Indicator */}
        {isPaused && (
          <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 border border-amber-400/50 text-[8px] font-bold text-amber-300 flex items-center gap-1">
            <i className="fa-solid fa-pause text-[7px]" />
            <span>متوقف</span>
          </div>
        )}
      </div>

      {/* Synchronized Sign Translation Phrase Strip */}
      <div className="px-2 py-1.5 bg-neutral-950/95 border-t border-white/10 text-right">
        <p className="text-[9.5px] leading-snug font-bold text-neutral-100 line-clamp-2 min-h-[26px]">
          {activeSegment.text}
        </p>
      </div>

      {/* Synced PiP Micro Progress Track */}
      <div dir="ltr" className="h-[2px] w-full bg-white/10">
        <div
          style={{ width: `${progressRatio}%` }}
          className="h-full bg-cyan-400 transition-[width] duration-75 ease-linear"
        />
      </div>
    </div>
  );
};
