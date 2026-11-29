import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasElementItem, TextOverlayItem } from '../../types.ts';
import { audioService } from '../../services/audioService.ts';
import { CAR_STICKERS } from '../../data/stickersData.ts';

interface InteractiveCanvasStudioProps {
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  filterStyle?: string;
  initialTextOverlays: TextOverlayItem[];
  initialCanvasElements: CanvasElementItem[];
  initialSelectedTextId?: string | null;
  onCancel: () => void;
  onSave: (texts: TextOverlayItem[], elements: CanvasElementItem[]) => void;
  onNotify: (msg: string) => void;
}

type SheetTab = 'compose' | 'style' | 'stickers' | 'motion';
type SheetHeightMode = 'compact' | 'medium' | 'expanded';

interface CanvasHistorySnapshot {
  texts: TextOverlayItem[];
  elements: CanvasElementItem[];
  selectedRef: { type: 'text' | 'element'; id: string } | null;
}

const LUXURY_FONTS = [
  { id: 'Tajawal', label: 'تجوال الحديث', preview: 'تجوال' },
  { id: 'Cairo', label: 'القاهرة العصري', preview: 'القاهرة' },
  { id: 'Amiri', label: 'الأميري الكلاسيكي', preview: 'الأميري' },
  { id: 'Aref Ruqaa', label: 'خط الرقعة الفني', preview: 'الرقعة' },
  { id: 'Reem Kufi', label: 'الكوفي الهندسي', preview: 'الكوفي' },
  { id: 'Playfair Display', label: 'Playfair Serif', preview: 'Luxury' },
  { id: 'Orbitron', label: 'Orbitron Speed', preview: 'SPEED' },
  { id: 'Montserrat', label: 'Montserrat Pro', preview: 'SARI X' },
];

const MOTION_EFFECTS: { id: TextOverlayItem['animation']; label: string; icon: string }[] = [
  { id: 'none', label: 'ثابت', icon: 'fa-font' },
  { id: 'fade', label: 'تلاشي تدريجي', icon: 'fa-sun' },
  { id: 'slide', label: 'انزلاق جانبي', icon: 'fa-wind' },
  { id: 'zoom_pulse', label: 'نبض التكبير', icon: 'fa-expand' },
  { id: 'glow', label: 'توهج نيون', icon: 'fa-wand-sparkles' },
  { id: 'shake', label: 'اهتزاز', icon: 'fa-bolt' },
  { id: 'bounce', label: 'ارتداد', icon: 'fa-heart-pulse' },
];

const TASHKEEL_MARKS = [
  { char: 'َ', name: 'فتحة' },
  { char: 'ُ', name: 'ضمة' },
  { char: 'ِ', name: 'كسرة' },
  { char: 'ّ', name: 'شدة' },
  { char: 'ْ', name: 'سكون' },
  { char: 'ً', name: 'تنوين' },
  { char: 'ـ', name: 'تطويل' },
];

const ORNAMENT_WRAPPERS = [
  { label: '✦ نجوم ✦', prefix: '✦ ', suffix: ' ✦' },
  { label: '꧁ ملكي ꧂', prefix: '꧁ ', suffix: ' ꧂' },
  { label: '♛ تاج ♛', prefix: '♛ ', suffix: ' ♛' },
  { label: '◈ هندسي ◈', prefix: '◈ ', suffix: ' ◈' },
];

const TEXT_COLORS = ['#ffffff', '#22d3ee', '#facc15', '#fb7185', '#34d399', '#c084fc'];

const getAnimClass = (anim: TextOverlayItem['animation']) => {
  switch (anim) {
    case 'slide':
      return 'animate-text-slide';
    case 'fade':
      return 'animate-text-fade';
    case 'shake':
      return 'animate-text-shake';
    case 'glow':
      return 'animate-text-glow';
    case 'bounce':
      return 'animate-text-bounce';
    case 'zoom_pulse':
      return 'animate-text-zoom-pulse';
    default:
      return '';
  }
};

export const InteractiveCanvasStudio: React.FC<InteractiveCanvasStudioProps> = ({
  mediaUrl,
  mediaType = 'image',
  filterStyle,
  initialTextOverlays,
  initialCanvasElements,
  initialSelectedTextId,
  onCancel,
  onSave,
  onNotify,
}) => {
  // Local working copies so "Cancel" cleanly discards all edits
  const [texts, setTexts] = useState<TextOverlayItem[]>(() =>
    initialTextOverlays.map((t, i) => ({ ...t, zIndex: t.zIndex ?? 20 + i }))
  );
  const [elements, setElements] = useState<CanvasElementItem[]>(() =>
    initialCanvasElements.map((el, i) => ({ ...el, zIndex: el.zIndex ?? 15 + i }))
  );

  const [selectedRef, setSelectedRef] = useState<{ type: 'text' | 'element'; id: string } | null>(() => {
    if (initialSelectedTextId && initialTextOverlays.some((t) => t.id === initialSelectedTextId)) {
      return { type: 'text', id: initialSelectedTextId };
    }
    if (initialTextOverlays[0]) return { type: 'text', id: initialTextOverlays[0].id };
    if (initialCanvasElements[0]) return { type: 'element', id: initialCanvasElements[0].id };
    return null;
  });

  const [sheetTab, setSheetTab] = useState<SheetTab>('compose');
  const [sheetHeightMode, setSheetHeightMode] = useState<SheetHeightMode>('medium');
  const [stickerInsertMode, setStickerInsertMode] = useState<'add' | 'replace'>('add');

  // Dragging & Smart Guides state
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    type: 'text' | 'element';
    id: string;
    startPointerX: number;
    startPointerY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const pinchStateRef = useRef<{
    active: boolean;
    startDist: number;
    startAngle: number;
    origSizeOrScale: number;
    origRot: number;
  } | null>(null);

  const sheetDragStartYRef = useRef<number | null>(null);

  const [isDraggingItem, setIsDraggingItem] = useState(false);
  const [isPinching, setIsPinching] = useState(false);
  const [isInTrashZone, setIsInTrashZone] = useState(false);
  const [smartGuideX, setSmartGuideX] = useState<number | null>(null);
  const [smartGuideY, setSmartGuideY] = useState<number | null>(null);

  // Step-by-Step Undo / Redo History Engine (coalesces dragging, pinching & rapid slider/typing ticks)
  const [historyPast, setHistoryPast] = useState<CanvasHistorySnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<CanvasHistorySnapshot[]>([]);
  const committedSnapshotRef = useRef<{ json: string; data: CanvasHistorySnapshot } | null>(null);
  const isRestoringSnapshotRef = useRef(false);
  const lastEditMetaRef = useRef<{ kind: string | null; atTs: number }>({ kind: null, atTs: 0 });

  const currentSnapshotData = useMemo<CanvasHistorySnapshot>(
    () => ({
      texts: texts.map((t) => ({ ...t })),
      elements: elements.map((el) => ({ ...el })),
      selectedRef: selectedRef ? { ...selectedRef } : null,
    }),
    [texts, elements, selectedRef]
  );

  useEffect(() => {
    if (isDraggingItem || isPinching) return;
    const contentJson = JSON.stringify({
      texts: currentSnapshotData.texts,
      elements: currentSnapshotData.elements,
    });
    if (!committedSnapshotRef.current) {
      committedSnapshotRef.current = { json: contentJson, data: currentSnapshotData };
      return;
    }
    if (isRestoringSnapshotRef.current) {
      committedSnapshotRef.current = { json: contentJson, data: currentSnapshotData };
      lastEditMetaRef.current = { kind: null, atTs: 0 };
      isRestoringSnapshotRef.current = false;
      return;
    }
    const prevCommitted = committedSnapshotRef.current;
    if (prevCommitted.json === contentJson) {
      committedSnapshotRef.current = { json: contentJson, data: currentSnapshotData };
      return;
    }

    const now = Date.now();
    const prevT = prevCommitted.data.texts;
    const nextT = currentSnapshotData.texts;
    const prevE = prevCommitted.data.elements;
    const nextE = currentSnapshotData.elements;

    let editKind: string | null = null;
    if (
      prevT.length === nextT.length &&
      prevE.length === nextE.length &&
      prevT.every((t, i) => t.id === nextT[i].id) &&
      prevE.every((e, i) => e.id === nextE[i].id)
    ) {
      const changedText = nextT.find((t, i) => JSON.stringify(t) !== JSON.stringify(prevT[i]));
      const changedEl = nextE.find((e, i) => JSON.stringify(e) !== JSON.stringify(prevE[i]));
      if (changedText && !changedEl) {
        const prevTextObj = prevT.find((t) => t.id === changedText.id);
        if (prevTextObj && prevTextObj.text !== changedText.text) {
          editKind = `text-edit:${changedText.id}`;
        } else if (
          prevTextObj &&
          (prevTextObj.fontSize !== changedText.fontSize || prevTextObj.rotation !== changedText.rotation)
        ) {
          editKind = `text-transform:${changedText.id}`;
        }
      } else if (changedEl && !changedText) {
        const prevElObj = prevE.find((e) => e.id === changedEl.id);
        if (
          prevElObj &&
          (prevElObj.scale !== changedEl.scale || prevElObj.rotation !== changedEl.rotation || prevElObj.opacity !== changedEl.opacity)
        ) {
          editKind = `el-transform:${changedEl.id}`;
        }
      }
    }

    const canCoalesce =
      Boolean(editKind) &&
      lastEditMetaRef.current.kind === editKind &&
      now - lastEditMetaRef.current.atTs < 450;

    if (canCoalesce) {
      committedSnapshotRef.current = { json: contentJson, data: currentSnapshotData };
      lastEditMetaRef.current.atTs = now;
      return;
    }

    setHistoryPast((past) => [...past.slice(-39), prevCommitted.data]);
    setHistoryFuture([]);
    committedSnapshotRef.current = { json: contentJson, data: currentSnapshotData };
    lastEditMetaRef.current = { kind: editKind, atTs: now };
  }, [currentSnapshotData, isDraggingItem, isPinching]);

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    audioService.playClickSound();
    const previous = historyPast[historyPast.length - 1];
    isRestoringSnapshotRef.current = true;
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [currentSnapshotData, ...f.slice(0, 39)]);
    setTexts(previous.texts.map((t) => ({ ...t })));
    setElements(previous.elements.map((el) => ({ ...el })));
    setSelectedRef(previous.selectedRef ? { ...previous.selectedRef } : null);
    onNotify(`تم التراجع خطوة للخلف ↶ (${historyPast.length - 1} متبقية)`);
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    audioService.playClickSound();
    const next = historyFuture[0];
    isRestoringSnapshotRef.current = true;
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p.slice(-39), currentSnapshotData]);
    setTexts(next.texts.map((t) => ({ ...t })));
    setElements(next.elements.map((el) => ({ ...el })));
    setSelectedRef(next.selectedRef ? { ...next.selectedRef } : null);
    onNotify('تمت إعادة الخطوة ↷');
  };

  const undoRedoRef = useRef({ handleUndo, handleRedo });
  undoRedoRef.current = { handleUndo, handleRedo };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoRedoRef.current.handleUndo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        undoRedoRef.current.handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeText =
    selectedRef?.type === 'text' ? texts.find((t) => t.id === selectedRef.id) || null : null;
  const activeElement =
    selectedRef?.type === 'element' ? elements.find((e) => e.id === selectedRef.id) || null : null;

  // Update helpers
  const updateSelectedText = (patch: Partial<TextOverlayItem>) => {
    if (!activeText) return;
    setTexts((prev) => prev.map((t) => (t.id === activeText.id ? { ...t, ...patch } : t)));
  };

  const updateSelectedElement = (patch: Partial<CanvasElementItem>) => {
    if (!activeElement) return;
    setElements((prev) => prev.map((e) => (e.id === activeElement.id ? { ...e, ...patch } : e)));
  };

  const handleAddNewText = () => {
    const newId = `txt-${Date.now()}`;
    const maxZ = Math.max(20, ...texts.map((t) => t.zIndex || 20), ...elements.map((e) => e.zIndex || 15));
    const newItem: TextOverlayItem = {
      id: newId,
      text: 'نص جديد فاخر',
      fontFamily: 'Cairo',
      color: '#22d3ee',
      bgStyle: 'pill_dark',
      animation: 'slide',
      fontSize: 22,
      rotation: 0,
      align: 'center',
      xPercent: 50,
      yPercent: 42,
      zIndex: maxZ + 1,
    };
    setTexts((prev) => [...prev, newItem]);
    setSelectedRef({ type: 'text', id: newId });
    setSheetTab('compose');
    audioService.playClickSound();
  };

  const handleAddSticker = (badge: string, icon: string, color: string) => {
    audioService.playClickSound();
    if (stickerInsertMode === 'replace' && activeElement) {
      updateSelectedElement({
        kind: 'sticker',
        label: badge,
        icon,
        color,
      });
      onNotify(`تم استبدال العنصر المحدد بـ: ${badge} ↻`);
      return;
    }
    const newId = `el-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const maxZ = Math.max(20, ...texts.map((t) => t.zIndex || 20), ...elements.map((e) => e.zIndex || 15));
    const idx = elements.length;
    const item: CanvasElementItem = {
      id: newId,
      kind: 'sticker',
      label: badge,
      icon,
      color,
      xPercent: Number(Math.max(18, Math.min(82, 50 + ((idx % 4) - 1.5) * 9)).toFixed(1)),
      yPercent: Number(Math.max(20, Math.min(76, 32 + ((idx % 3) - 1) * 9)).toFixed(1)),
      scale: 1,
      opacity: 100,
      rotation: 0,
      animation: 'zoom_pulse',
      zIndex: maxZ + 1,
    };
    setElements((prev) => [...prev, item]);
    setSelectedRef({ type: 'element', id: newId });
    onNotify(`تمت إضافة طبقة ملصق: ${badge} ✨`);
  };

  const handleAddHudWidget = (style: 'amg_hud' | 'porsche_chrono' | 'lambo_corsa', label: string) => {
    audioService.playClickSound();
    if (stickerInsertMode === 'replace' && activeElement) {
      updateSelectedElement({
        kind: 'hud',
        label,
        hudStyle: style,
      });
      onNotify(`تم استبدال العنصر المحدد بـ: ${label} ↻`);
      return;
    }
    const newId = `hud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const maxZ = Math.max(20, ...texts.map((t) => t.zIndex || 20), ...elements.map((e) => e.zIndex || 15));
    const idx = elements.length;
    const item: CanvasElementItem = {
      id: newId,
      kind: 'hud',
      label,
      hudStyle: style,
      xPercent: Number(Math.max(22, Math.min(82, 72 - (idx % 3) * 14)).toFixed(1)),
      yPercent: Number(Math.max(18, Math.min(72, 24 + (idx % 4) * 11)).toFixed(1)),
      scale: 1,
      opacity: 100,
      rotation: 0,
      animation: 'glow',
      zIndex: maxZ + 1,
    };
    setElements((prev) => [...prev, item]);
    setSelectedRef({ type: 'element', id: newId });
    onNotify(`تمت إضافة طبقة ${label} للتحكم الحر 🏎️`);
  };

  const handleDeleteById = (type: 'text' | 'element', id: string) => {
    audioService.playClickSound();
    if (type === 'text') {
      setTexts((prev) => prev.filter((t) => t.id !== id));
    } else {
      setElements((prev) => prev.filter((e) => e.id !== id));
    }
    if (selectedRef?.id === id) setSelectedRef(null);
    onNotify('تم حذف العنصر بنجاح 🗑');
  };

  const handleLayerOrder = (delta: 1 | -1) => {
    if (!selectedRef) return;
    audioService.playClickSound();
    if (selectedRef.type === 'text' && activeText) {
      const nextZ = Math.max(5, Math.min(99, (activeText.zIndex || 20) + delta * 5));
      updateSelectedText({ zIndex: nextZ });
      onNotify(delta > 0 ? 'تم تقديم النص للأمام ▲' : 'تم إرجاع النص للخلف ▼');
    } else if (selectedRef.type === 'element' && activeElement) {
      const nextZ = Math.max(5, Math.min(99, (activeElement.zIndex || 15) + delta * 5));
      updateSelectedElement({ zIndex: nextZ });
      onNotify(delta > 0 ? 'تم تقديم العنصر للأمام ▲' : 'تم إرجاع العنصر للخلف ▼');
    }
  };

  // Pointer Free Drag with Smart Alignment Guides & Trash Zone
  const handleItemPointerDown = (
    e: React.PointerEvent,
    type: 'text' | 'element',
    id: string,
    origX: number,
    origY: number
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedRef({ type, id });
    dragStateRef.current = {
      active: true,
      type,
      id,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      origX,
      origY,
    };
    setIsDraggingItem(true);
  };

  const handleItemPointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    if (!drag || !drag.active || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dxPercent = ((e.clientX - drag.startPointerX) / rect.width) * 100;
    const dyPercent = ((e.clientY - drag.startPointerY) / rect.height) * 100;

    let nextX = Math.max(6, Math.min(94, drag.origX + dxPercent));
    let nextY = Math.max(6, Math.min(94, drag.origY + dyPercent));

    // Smart Alignment Guides & Gentle Snapping
    let guideX: number | null = null;
    let guideY: number | null = null;

    if (Math.abs(nextX - 50) < 2.8) {
      nextX = 50;
      guideX = 50;
    } else if (Math.abs(nextX - 15) < 2.2) {
      nextX = 15;
      guideX = 15;
    } else if (Math.abs(nextX - 85) < 2.2) {
      nextX = 85;
      guideX = 85;
    }

    if (Math.abs(nextY - 50) < 2.8) {
      nextY = 50;
      guideY = 50;
    } else if (Math.abs(nextY - 18) < 2.2) {
      nextY = 18;
      guideY = 18;
    }

    setSmartGuideX(guideX);
    setSmartGuideY(guideY);
    setIsInTrashZone(nextY >= 82);

    if (drag.type === 'text') {
      setTexts((prev) =>
        prev.map((t) => (t.id === drag.id ? { ...t, xPercent: nextX, yPercent: nextY } : t))
      );
    } else {
      setElements((prev) =>
        prev.map((el) => (el.id === drag.id ? { ...el, xPercent: nextX, yPercent: nextY } : el))
      );
    }
  };

  const handleItemPointerUp = () => {
    const drag = dragStateRef.current;
    if (drag && drag.active && isInTrashZone) {
      handleDeleteById(drag.type, drag.id);
    }
    dragStateRef.current = null;
    setIsDraggingItem(false);
    setIsInTrashZone(false);
    setSmartGuideX(null);
    setSmartGuideY(null);
  };

  // Multi-Touch 2-Finger Pinch-to-Zoom & Rotation on Selected Canvas Element
  const getTouchDistAndAngle = (t1: React.Touch, t2: React.Touch) => {
    const dx = t2.clientX - t1.clientX;
    const dy = t2.clientY - t1.clientY;
    return {
      dist: Math.hypot(dx, dy),
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    };
  };

  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && selectedRef) {
      dragStateRef.current = null;
      setIsDraggingItem(false);
      setIsPinching(true);
      const { dist, angle } = getTouchDistAndAngle(e.touches[0], e.touches[1]);
      const origSizeOrScale =
        selectedRef.type === 'text'
          ? activeText?.fontSize || 22
          : activeElement?.scale || 1;
      const origRot =
        selectedRef.type === 'text'
          ? activeText?.rotation || 0
          : activeElement?.rotation || 0;
      pinchStateRef.current = {
        active: true,
        startDist: Math.max(10, dist),
        startAngle: angle,
        origSizeOrScale,
        origRot,
      };
    }
  };

  const handleCanvasTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const pinch = pinchStateRef.current;
    if (!pinch || !pinch.active || e.touches.length !== 2 || !selectedRef) return;
    const { dist, angle } = getTouchDistAndAngle(e.touches[0], e.touches[1]);
    const scaleRatio = dist / pinch.startDist;
    const deltaAngle = angle - pinch.startAngle;
    const nextRot = Math.max(-180, Math.min(180, Math.round(pinch.origRot + deltaAngle)));

    if (selectedRef.type === 'text') {
      const nextFontSize = Math.max(12, Math.min(54, Math.round(pinch.origSizeOrScale * scaleRatio)));
      updateSelectedText({ fontSize: nextFontSize, rotation: nextRot });
    } else {
      const nextScale = Math.max(0.5, Math.min(2.4, Number((pinch.origSizeOrScale * scaleRatio).toFixed(2))));
      updateSelectedElement({ scale: nextScale, rotation: nextRot });
    }
  };

  const handleCanvasTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStateRef.current = null;
      setIsPinching(false);
    }
  };

  // Bottom Sheet Vertical Drag Handle
  const handleSheetTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    sheetDragStartYRef.current = e.touches[0].clientY;
  };

  const handleSheetTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (sheetDragStartYRef.current === null) return;
    const dy = e.changedTouches[0].clientY - sheetDragStartYRef.current;
    sheetDragStartYRef.current = null;
    if (dy < -35) {
      // Swipe up -> expand
      setSheetHeightMode((prev) => (prev === 'compact' ? 'medium' : 'expanded'));
    } else if (dy > 35) {
      // Swipe down -> collapse
      setSheetHeightMode((prev) => (prev === 'expanded' ? 'medium' : 'compact'));
    }
  };

  const getSheetHeightClass = () => {
    switch (sheetHeightMode) {
      case 'compact':
        return 'h-[118px]';
      case 'expanded':
        return 'h-[58%]';
      case 'medium':
      default:
        return 'h-[44%]';
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-black flex flex-col text-right select-none animate-in fade-in">
      {/* 1. Top Studio Action Bar: Cancel, Active Step-by-Step Undo/Redo, Quick Add & Save */}
      <div className="h-[52px] px-2.5 bg-neutral-950/90 backdrop-blur-md border-b border-neutral-800 flex items-center justify-between gap-1.5 z-30 shrink-0 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => {
            audioService.playClickSound();
            onCancel();
          }}
          className="min-h-[36px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-rose-400 text-neutral-200 hover:text-rose-300 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
        >
          إلغاء
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyPast.length === 0}
            className="min-h-[36px] px-2.5 rounded-xl bg-neutral-900 border border-cyan-500/45 hover:border-cyan-400 text-cyan-300 disabled:opacity-35 disabled:pointer-events-none text-[11px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-colors"
            title="تراجع خطوة واحدة للخلف (Ctrl+Z)"
            aria-label="تراجع"
          >
            <i className="fa-solid fa-rotate-right text-[10px]" />
            <span>تراجع{historyPast.length > 0 ? ` (${historyPast.length})` : ''}</span>
          </button>

          {historyFuture.length > 0 && (
            <button
              type="button"
              onClick={handleRedo}
              className="min-h-[36px] w-8 rounded-xl bg-neutral-900 border border-neutral-700 hover:border-cyan-400 text-cyan-300 text-[10px] font-bold flex items-center justify-center cursor-pointer shrink-0"
              title="إعادة الخطوة (Ctrl+Shift+Z)"
              aria-label="إعادة"
            >
              <i className="fa-solid fa-rotate-left" />
            </button>
          )}

          <button
            type="button"
            onClick={handleAddNewText}
            className="min-h-[36px] px-2.5 rounded-xl bg-cyan-950/80 border border-cyan-500/60 text-cyan-300 text-[11px] font-black cursor-pointer whitespace-nowrap shrink-0"
          >
            + نص
          </button>
          <button
            type="button"
            onClick={() => {
              setSheetTab('stickers');
              if (sheetHeightMode === 'compact') setSheetHeightMode('medium');
            }}
            className="min-h-[36px] px-2.5 rounded-xl bg-neutral-900 border border-neutral-700 text-amber-300 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            + ملصق
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            audioService.playClickSound();
            onSave(texts, elements);
          }}
          className="min-h-[36px] px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer whitespace-nowrap shrink-0 shadow-md shadow-cyan-500/20"
        >
          تم وحفظ
        </button>
      </div>

      {/* 2. Interactive Live Media Canvas (Background stays visible + Sticky Live Text + Free Drag + Pinch/Rotate) */}
      <div
        ref={canvasRef}
        onTouchStart={handleCanvasTouchStart}
        onTouchMove={handleCanvasTouchMove}
        onTouchEnd={handleCanvasTouchEnd}
        className="relative flex-1 bg-black overflow-hidden touch-none"
      >
        {/* Background Media Layer */}
        {mediaUrl ? (
          mediaType === 'video' && mediaUrl.startsWith('blob:') ? (
            <video
              src={mediaUrl}
              autoPlay
              loop
              muted
              playsInline
              style={{ filter: filterStyle && filterStyle !== 'none' ? filterStyle : undefined }}
              className="w-full h-full object-cover pointer-events-none"
            />
          ) : (
            <img
              src={mediaUrl}
              alt="Interactive Studio Canvas"
              style={{ filter: filterStyle && filterStyle !== 'none' ? filterStyle : undefined }}
              className="w-full h-full object-cover pointer-events-none"
            />
          )
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-neutral-900 via-black to-neutral-950 pointer-events-none" />
        )}

        {/* Smart Alignment Guides during Dragging */}
        {smartGuideX !== null && (
          <div
            style={{ left: `${smartGuideX}%` }}
            className="absolute top-0 bottom-0 w-[1.5px] bg-cyan-400 shadow-[0_0_8px_#22d3ee] pointer-events-none z-40"
          />
        )}
        {smartGuideY !== null && (
          <div
            style={{ top: `${smartGuideY}%` }}
            className="absolute left-0 right-0 h-[1.5px] bg-cyan-400 shadow-[0_0_8px_#22d3ee] pointer-events-none z-40"
          />
        )}

        {/* Interactive Hint Pill at top of Canvas */}
        <div className="absolute top-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-xs border border-white/10 text-[9px] text-neutral-300 pointer-events-none z-10 whitespace-nowrap">
          اسحب بحرية · إصبعين للتكبير والتدوير
        </div>

        {/* Draggable Canvas Stickers & HUD Widgets */}
        {elements.map((el) => {
          const isSelected = selectedRef?.type === 'element' && selectedRef.id === el.id;
          return (
            <div
              key={el.id}
              onPointerDown={(e) => handleItemPointerDown(e, 'element', el.id, el.xPercent, el.yPercent)}
              onPointerMove={handleItemPointerMove}
              onPointerUp={handleItemPointerUp}
              onPointerCancel={handleItemPointerUp}
              style={{
                left: `${el.xPercent}%`,
                top: `${el.yPercent}%`,
                zIndex: el.zIndex || 15,
                transform: `translate(-50%, -50%) scale(${el.scale}) rotate(${el.rotation}deg)`,
              }}
              className={`absolute cursor-move touch-none select-none ${getAnimClass(el.animation)} ${
                isSelected ? 'ring-2 ring-cyan-400 rounded-xl p-0.5 shadow-[0_0_14px_rgba(34,211,238,0.65)]' : ''
              }`}
            >
              {el.kind === 'hud' ? (
                <div className="bg-black/80 backdrop-blur-md border border-cyan-400/70 px-3 py-1.5 rounded-xl text-right shadow-xl">
                  <div className="text-[8px] font-mono font-black text-cyan-400">{el.label}</div>
                  <div className="text-sm font-black font-mono text-white">164 KM/H</div>
                </div>
              ) : (
                <div className="bg-black/70 backdrop-blur-md border border-cyan-400/60 px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-xs text-white shadow-lg">
                  {el.icon && <i className={`fa-solid ${el.icon} ${el.color || 'text-cyan-400'}`} />}
                  <span className="font-bold whitespace-nowrap">{el.label}</span>
                </div>
              )}

              {/* Quick Delete Button attached to Selected Element */}
              {isSelected && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteById('element', el.id);
                  }}
                  className="absolute -top-2.5 -left-2.5 w-6 h-6 rounded-full bg-rose-600 text-white border border-white flex items-center justify-center text-[10px] shadow-lg cursor-pointer"
                  title="حذف سريع"
                >
                  <i className="fa-solid fa-trash" />
                </button>
              )}
            </div>
          );
        })}

        {/* Draggable Sticky Live Text Overlays */}
        {texts.map((item) => {
          const isSelected = selectedRef?.type === 'text' && selectedRef.id === item.id;
          const boxClasses =
            item.bgStyle === 'pill_dark'
              ? 'bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/15'
              : item.bgStyle === 'pill_cyan'
              ? 'bg-cyan-500/90 text-black px-3 py-1.5 rounded-xl shadow-lg'
              : item.bgStyle === 'outline'
              ? 'px-2.5 py-1 border-2 border-white/85 rounded-xl bg-black/25'
              : 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]';

          return (
            <div
              key={item.id}
              onPointerDown={(e) =>
                handleItemPointerDown(e, 'text', item.id, item.xPercent, item.yPercent)
              }
              onPointerMove={handleItemPointerMove}
              onPointerUp={handleItemPointerUp}
              onPointerCancel={handleItemPointerUp}
              style={{
                left: `${item.xPercent}%`,
                top: `${item.yPercent}%`,
                zIndex: item.zIndex || 20,
                transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
                fontFamily: `"${item.fontFamily}", sans-serif`,
                fontSize: `${item.fontSize}px`,
                color: item.bgStyle === 'pill_cyan' ? '#000000' : item.color,
                textAlign: item.align,
              }}
              className={`absolute max-w-[86%] whitespace-pre-wrap break-words font-black leading-snug cursor-move touch-none select-none ${boxClasses} ${getAnimClass(
                item.animation
              )} ${
                isSelected ? 'ring-2 ring-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.65)]' : ''
              }`}
            >
              {item.text || 'اكتب نصك هنا'}

              {/* Quick Delete Badge on Selected Text Layer */}
              {isSelected && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteById('text', item.id);
                  }}
                  className="absolute -top-3 -left-3 w-6 h-6 rounded-full bg-rose-600 text-white border border-white flex items-center justify-center text-[10px] shadow-lg cursor-pointer"
                  title="حذف الطبقة"
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              )}
            </div>
          );
        })}

        {/* Smart Drag-to-Trash Zone at bottom of Canvas */}
        {isDraggingItem && (
          <div
            className={`absolute bottom-2 left-1/2 -translate-x-1/2 px-5 py-2 rounded-2xl border flex items-center gap-2 text-xs font-black transition-all z-50 pointer-events-none ${
              isInTrashZone
                ? 'bg-rose-600 text-white border-white scale-110 shadow-[0_0_25px_rgba(225,29,72,0.9)]'
                : 'bg-black/80 text-rose-400 border-rose-500/60'
            }`}
          >
            <i className="fa-solid fa-trash-can" />
            <span>{isInTrashZone ? 'أفلت للحذف الآن!' : 'اسحب للأسفل للحذف'}</span>
          </div>
        )}
      </div>

      {/* 3. Dynamic Draggable Bottom Sheet (Tabs + Handle + Smooth Controls) */}
      <div
        className={`bg-neutral-950/95 backdrop-blur-xl border-t border-neutral-800 rounded-t-3xl flex flex-col transition-all duration-200 z-30 shrink-0 ${getSheetHeightClass()}`}
      >
        {/* Drag Handle Bar */}
        <div
          onTouchStart={handleSheetTouchStart}
          onTouchEnd={handleSheetTouchEnd}
          onClick={() =>
            setSheetHeightMode((prev) =>
              prev === 'compact' ? 'medium' : prev === 'medium' ? 'expanded' : 'compact'
            )
          }
          className="py-2 flex flex-col items-center justify-center cursor-pointer shrink-0"
          title="اسحب أو انقر لتغيير ارتفاع اللوحة"
        >
          <div className="w-10 h-1.5 rounded-full bg-neutral-700" />
        </div>

        {/* Bottom Sheet Tool Tabs */}
        <div className="px-2.5 pb-2 border-b border-neutral-800 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
          {[
            { id: 'compose', label: 'الكتابة والتشكيل', icon: 'fa-pen-nib' },
            { id: 'style', label: 'الخط واللون', icon: 'fa-palette' },
            { id: 'stickers', label: 'ملصقات وHUD', icon: 'fa-icons' },
            { id: 'motion', label: 'الحركة والطبقات', icon: 'fa-layer-group' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setSheetTab(t.id as SheetTab);
                if (sheetHeightMode === 'compact') setSheetHeightMode('medium');
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                sheetTab === t.id
                  ? 'bg-cyan-500 text-black font-black'
                  : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
              }`}
            >
              <i className={`fa-solid ${t.icon} text-[10px]`} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Sheet Body */}
        {sheetHeightMode !== 'compact' && (
          <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-3">
            {/* TAB 1: COMPOSE + TASHKEEL + ORNAMENTATION */}
            {sheetTab === 'compose' && (
              <>
                {activeText ? (
                  <>
                    <textarea
                      rows={2}
                      value={activeText.text}
                      onChange={(e) => updateSelectedText({ text: e.target.value })}
                      placeholder="اكتب النص وشاهده مباشرة فوق الفيديو..."
                      className="w-full bg-neutral-900 text-white text-xs rounded-xl p-2.5 border border-neutral-800 focus:border-cyan-500 resize-none font-bold"
                    />

                    {/* Arabic Tashkeel & Ornamentation 1-Tap Bar */}
                    <div className="p-2.5 rounded-2xl bg-neutral-900/90 border border-amber-500/30 space-y-2">
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                        {TASHKEEL_MARKS.map((m) => (
                          <button
                            key={m.name}
                            type="button"
                            onClick={() => {
                              updateSelectedText({ text: `${activeText.text}${m.char}` });
                              audioService.playClickSound();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-amber-500 hover:text-black border border-neutral-800 text-xs font-bold text-white cursor-pointer shrink-0"
                          >
                            {m.name} ({m.char})
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {ORNAMENT_WRAPPERS.map((orn) => (
                          <button
                            key={orn.label}
                            type="button"
                            onClick={() => {
                              const clean = activeText.text.replace(/^[✦꧁♛◈\s]+|[✦꧂♛◈\s]+$/g, '');
                              updateSelectedText({ text: `${orn.prefix}${clean}${orn.suffix}` });
                              audioService.playClickSound();
                            }}
                            className="py-1.5 px-1 rounded-lg bg-amber-950/60 hover:bg-amber-500 hover:text-black border border-amber-700/60 text-[10px] font-bold text-amber-200 cursor-pointer"
                          >
                            {orn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-4 text-center space-y-2">
                    <p className="text-xs text-neutral-400">
                      اضغط على أي نص فوق الفيديو لتعديله أو أضف نصاً جديداً
                    </p>
                    <button
                      type="button"
                      onClick={handleAddNewText}
                      className="px-4 py-2 rounded-xl bg-cyan-500 text-black font-black text-xs cursor-pointer"
                    >
                      + إضافة نص جديد
                    </button>
                  </div>
                )}
              </>
            )}

            {/* TAB 2: LUXURY FONTS + COLORS + BOX STYLES (Never Empty!) */}
            {sheetTab === 'style' && (
              activeText ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {TEXT_COLORS.map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => updateSelectedText({ color: col })}
                          style={{ backgroundColor: col }}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            activeText.color === col ? 'border-white scale-110' : 'border-transparent'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      {(['transparent', 'pill_dark', 'pill_cyan', 'outline'] as const).map((bs) => (
                        <button
                          key={bs}
                          type="button"
                          onClick={() => updateSelectedText({ bgStyle: bs })}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            activeText.bgStyle === bs
                              ? 'bg-cyan-500 text-black border-cyan-400'
                              : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                          }`}
                        >
                          {bs === 'transparent'
                            ? 'شفاف'
                            : bs === 'pill_dark'
                            ? 'داكن'
                            : bs === 'pill_cyan'
                            ? 'سيان'
                            : 'إطار'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Alignment & Size Quick Sliders */}
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-neutral-900 border border-neutral-800 text-[10px]">
                    <div className="flex items-center gap-1">
                      {(['right', 'center', 'left'] as const).map((al) => (
                        <button
                          key={al}
                          type="button"
                          onClick={() => updateSelectedText({ align: al })}
                          className={`px-2 py-1 rounded-lg border font-bold cursor-pointer ${
                            activeText.align === al
                              ? 'bg-cyan-500 text-black border-cyan-400'
                              : 'bg-neutral-950 text-neutral-300 border-neutral-800'
                          }`}
                        >
                          <i
                            className={`fa-solid ${
                              al === 'right'
                                ? 'fa-align-right'
                                : al === 'center'
                                ? 'fa-align-center'
                                : 'fa-align-left'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 flex-1 max-w-[170px]">
                      <span className="text-neutral-400">الحجم:</span>
                      <input
                        type="range"
                        min={12}
                        max={54}
                        value={activeText.fontSize}
                        onChange={(e) => updateSelectedText({ fontSize: Number(e.target.value) })}
                        className="flex-1 accent-cyan-400 cursor-pointer"
                      />
                      <span className="font-mono text-cyan-400 tabular-nums">{activeText.fontSize}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {LUXURY_FONTS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updateSelectedText({ fontFamily: f.id })}
                        style={{ fontFamily: `"${f.id}", sans-serif` }}
                        className={`p-2 rounded-xl border text-right flex items-center justify-between cursor-pointer ${
                          activeText.fontFamily === f.id
                            ? 'bg-cyan-950/80 border-cyan-400 text-white'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                        }`}
                      >
                        <span className="text-xs font-bold">{f.label}</span>
                        <span className="text-xs text-cyan-400">{f.preview}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : activeElement ? (
                <div className="space-y-3">
                  <div className="p-2.5 rounded-xl bg-neutral-900 border border-cyan-500/40 flex items-center justify-between">
                    <span className="text-xs font-black text-white">تنسيق العنصر: {activeElement.label}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteById('element', activeElement.id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600/20 border border-rose-500/50 text-rose-300 text-[10px] font-bold cursor-pointer"
                    >
                      حذف العنصر
                    </button>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2 text-[10px]">
                    <div>
                      <div className="flex justify-between text-neutral-300 mb-1">
                        <span>حجم العنصر</span>
                        <span className="font-mono text-cyan-400">{Math.round(activeElement.scale * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={240}
                        value={Math.round(activeElement.scale * 100)}
                        onChange={(e) => updateSelectedElement({ scale: Number(e.target.value) / 100 })}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-neutral-300 mb-1">
                        <span>زاوية التدوير</span>
                        <span className="font-mono text-cyan-400">{activeElement.rotation}°</span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        value={activeElement.rotation}
                        onChange={(e) => updateSelectedElement({ rotation: Number(e.target.value) })}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-5 text-center space-y-2.5">
                  <p className="text-xs text-neutral-400">
                    حدد طبقة نص أو ملصق فوق الفيديو لتنسيق خطه ولونه، أو أضف نصاً جديداً الآن
                  </p>
                  <button
                    type="button"
                    onClick={handleAddNewText}
                    className="px-4 py-2 rounded-xl bg-cyan-500 text-black font-black text-xs cursor-pointer"
                  >
                    + إضافة نص لتنسيقه
                  </button>
                </div>
              )
            )}

            {/* TAB 3: DRAGGABLE STICKERS & HUD WIDGETS */}
            {sheetTab === 'stickers' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-neutral-900 border border-neutral-800">
                  <div className="flex items-center gap-1 bg-neutral-950 p-0.5 rounded-lg border border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setStickerInsertMode('add')}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-black cursor-pointer ${
                        stickerInsertMode === 'add' ? 'bg-cyan-500 text-black' : 'text-neutral-300'
                      }`}
                    >
                      + إضافة جديد
                    </button>
                    <button
                      type="button"
                      onClick={() => setStickerInsertMode('replace')}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-black cursor-pointer ${
                        stickerInsertMode === 'replace' ? 'bg-amber-400 text-black' : 'text-neutral-300'
                      }`}
                    >
                      ↻ استبدال المحدد
                    </button>
                  </div>
                  <span className="text-[10px] font-mono text-cyan-400 tabular-nums">
                    الطبقات: {elements.length}
                  </span>
                </div>

                {/* Independent Added Layers Strip: Select or Delete Any Element Independently */}
                {elements.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {elements.map((el, idx) => {
                      const isSel = selectedRef?.type === 'element' && selectedRef.id === el.id;
                      return (
                        <div
                          key={el.id}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold shrink-0 ${
                            isSel
                              ? 'bg-cyan-950/80 border-cyan-400 text-cyan-200'
                              : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              audioService.playClickSound();
                              setSelectedRef({ type: 'element', id: el.id });
                            }}
                            className="flex items-center gap-1 cursor-pointer"
                          >
                            {el.icon && <i className={`fa-solid ${el.icon} ${el.color || 'text-cyan-400'}`} />}
                            <span className="tabular-nums">#{idx + 1}</span>
                            <span className="max-w-[85px] truncate">{el.label}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteById('element', el.id)}
                            className="text-rose-400 hover:text-rose-300 px-1 cursor-pointer"
                            title="حذف هذه الطبقة فقط"
                            aria-label={`حذف ${el.label}`}
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
                <span className="text-[11px] font-bold text-neutral-300 block">
                  إضافة عداد سرعة HUD حر الحركة:
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddHudWidget('amg_hud', 'MERCEDES-AMG HUD')}
                    className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-[10px] font-black text-cyan-300 cursor-pointer"
                  >
                    + AMG HUD
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddHudWidget('porsche_chrono', 'PORSCHE CHRONO')}
                    className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-500/40 text-[10px] font-black text-amber-300 cursor-pointer"
                  >
                    + Porsche HUD
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddHudWidget('lambo_corsa', 'CORSA V12')}
                    className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-rose-500/40 text-[10px] font-black text-rose-300 cursor-pointer"
                  >
                    + Corsa V12
                  </button>
                </div>

                <span className="text-[11px] font-bold text-neutral-300 block pt-1">
                  ملصقات السيارات التفاعلية:
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {CAR_STICKERS.map((stk) => (
                    <button
                      key={stk.id}
                      type="button"
                      onClick={() => handleAddSticker(stk.badge, stk.icon, stk.color)}
                      className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <i className={`fa-solid ${stk.icon} ${stk.color}`} />
                      <span className="truncate">{stk.badge}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: MOTION ANIMATIONS + LAYER Z-ORDER + TRANSFORM SLIDERS */}
            {sheetTab === 'motion' && (
              <div className="space-y-3">
                {/* Layer Order & Quick Delete Row */}
                <div className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-white">ترتيب الطبقات:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!selectedRef}
                      onClick={() => handleLayerOrder(1)}
                      className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-cyan-500 hover:text-black text-[10px] font-bold text-cyan-300 disabled:opacity-40 cursor-pointer"
                    >
                      ▲ تقديم للأمام
                    </button>
                    <button
                      type="button"
                      disabled={!selectedRef}
                      onClick={() => handleLayerOrder(-1)}
                      className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-[10px] font-bold text-neutral-200 disabled:opacity-40 cursor-pointer"
                    >
                      ▼ إرجاع للخلف
                    </button>
                  </div>
                </div>

                {/* Motion & Kinetic Effects */}
                <div>
                  <span className="text-[11px] font-bold text-neutral-300 block mb-1.5">
                    تأثيرات الحركة والدخول (Motion Effects):
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MOTION_EFFECTS.map((ef) => {
                      const currentAnim = activeText?.animation || activeElement?.animation || 'none';
                      return (
                        <button
                          key={ef.id}
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            if (activeText) updateSelectedText({ animation: ef.id });
                            else if (activeElement) updateSelectedElement({ animation: ef.id });
                          }}
                          className={`py-1.5 px-2 rounded-xl border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                            currentAnim === ef.id
                              ? 'bg-cyan-500 text-black border-cyan-400'
                              : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                          }`}
                        >
                          <i className={`fa-solid ${ef.icon}`} />
                          <span>{ef.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fine Size / Scale & Rotation Sliders */}
                {(activeText || activeElement) && (
                  <div className="grid grid-cols-2 gap-3 text-[10px] p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800">
                    <div>
                      <div className="flex justify-between text-neutral-300 mb-0.5">
                        <span>الحجم (التكبير)</span>
                        <span className="font-mono text-cyan-400 tabular-nums">
                          {activeText ? `${activeText.fontSize}px` : `${Math.round((activeElement?.scale || 1) * 100)}%`}
                        </span>
                      </div>
                      {activeText ? (
                        <input
                          type="range"
                          min={12}
                          max={54}
                          value={activeText.fontSize}
                          onChange={(e) => updateSelectedText({ fontSize: Number(e.target.value) })}
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      ) : (
                        <input
                          type="range"
                          min={50}
                          max={240}
                          value={Math.round((activeElement?.scale || 1) * 100)}
                          onChange={(e) =>
                            updateSelectedElement({ scale: Number(e.target.value) / 100 })
                          }
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                      )}
                    </div>

                    <div>
                      <div className="flex justify-between text-neutral-300 mb-0.5">
                        <span>زاوية التدوير</span>
                        <span className="font-mono text-cyan-400 tabular-nums">
                          {activeText ? activeText.rotation : activeElement?.rotation || 0}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        value={activeText ? activeText.rotation : activeElement?.rotation || 0}
                        onChange={(e) => {
                          const deg = Number(e.target.value);
                          if (activeText) updateSelectedText({ rotation: deg });
                          else updateSelectedElement({ rotation: deg });
                        }}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
