import React, { useEffect, useRef } from 'react';

interface InertiaScrollStripProps {
  children: React.ReactNode;
  className?: string;
  dir?: 'rtl' | 'ltr' | 'auto';
  ariaLabel?: string;
}

/**
 * Horizontal scroll strip with hardware touch inertia on mobile
 * and smooth pointer-drag + rAF momentum coasting on mouse/trackpad.
 */
export const InertiaScrollStrip: React.FC<InertiaScrollStripProps> = ({
  children,
  className = '',
  dir = 'rtl',
  ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    isDown: boolean;
    startX: number;
    startScrollLeft: number;
    lastX: number;
    lastTime: number;
    velocity: number;
    movedPx: number;
    suppressNextClick: boolean;
  }>({
    isDown: false,
    startX: 0,
    startScrollLeft: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
    movedPx: 0,
    suppressNextClick: false,
  });
  const rafRef = useRef<number | null>(null);

  const stopMomentum = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopMomentum();
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Let native mobile touch inertia handle finger swipes at 120fps without interference
    if (e.pointerType === 'touch') {
      stopMomentum();
      return;
    }
    if (e.button !== 0) return;

    const el = containerRef.current;
    if (!el) return;

    stopMomentum();
    const now = performance.now();
    dragStateRef.current = {
      isDown: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      lastX: e.clientX,
      lastTime: now,
      velocity: 0,
      movedPx: 0,
      suppressNextClick: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const ds = dragStateRef.current;
    const el = containerRef.current;
    if (!ds.isDown || !el) return;

    const dxFromStart = e.clientX - ds.startX;
    ds.movedPx = Math.max(ds.movedPx, Math.abs(dxFromStart));
    if (ds.movedPx >= 6) {
      ds.suppressNextClick = true;
    }

    const now = performance.now();
    const dt = Math.max(1, now - ds.lastTime);
    const stepDx = e.clientX - ds.lastX;
    const instantVel = -stepDx / dt; // px/ms in scrollLeft direction
    ds.velocity = ds.velocity * 0.45 + instantVel * 0.55;
    ds.lastX = e.clientX;
    ds.lastTime = now;

    el.scrollLeft = ds.startScrollLeft - dxFromStart;
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const ds = dragStateRef.current;
    if (!ds.isDown) return;
    ds.isDown = false;

    const el = containerRef.current;
    if (!el) return;

    let velocity = ds.velocity * 16; // convert px/ms -> px/frame (~16ms)
    if (Math.abs(velocity) < 0.45) return;

    const glide = () => {
      if (!containerRef.current) return;
      containerRef.current.scrollLeft += velocity;
      velocity *= 0.93;
      if (Math.abs(velocity) >= 0.25) {
        rafRef.current = requestAnimationFrame(glide);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(glide);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
      el.scrollLeft += e.deltaY;
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragStateRef.current.suppressNextClick) {
      dragStateRef.current.suppressNextClick = false;
      e.stopPropagation();
      e.preventDefault();
    }
  };

  return (
    <div
      ref={containerRef}
      dir={dir}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointerDrag}
      onPointerCancel={finishPointerDrag}
      onPointerLeave={finishPointerDrag}
      onWheel={handleWheel}
      onClickCapture={handleClickCapture}
      className={`scroll-inertia-x no-scrollbar cursor-grab active:cursor-grabbing ${className}`}
    >
      {children}
    </div>
  );
};
