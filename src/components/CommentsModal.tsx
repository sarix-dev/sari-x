import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CommentItem,
  CommentReplyRef,
  VoiceCommentPayload,
  VoiceoverTrackItem,
} from '../types.ts';
import { formatCompactNumber } from '../data/initialVideos.ts';
import {
  CAR_STICKERS,
  FULL_EMOJI_LIST,
  StickerCategory,
  StickerItem,
  deleteCustomSticker,
  readCustomStickers,
  saveCustomSticker,
} from '../data/stickersData.ts';
import { useAudioRecorder } from '../hooks/useAudioRecorder.ts';

const MAX_VOICE_COMMENT_SEC = 30;
const DEFAULT_VOICE_PEAKS = [28, 45, 72, 54, 86, 62, 40, 78, 92, 65, 48, 74, 88, 56, 42, 68, 82, 50, 38, 60];

const formatAudioDuration = (seconds: number): string => {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

interface CommentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  comments: CommentItem[];
  commentsCount: number;
  onAddComment: (text: string, voice?: VoiceCommentPayload, replyTo?: CommentReplyRef) => void;
  onLikeComment: (commentId: string) => void;
  onBlockUser?: (handle: string, name: string) => void;
}

export const CommentsModal: React.FC<CommentsModalProps> = ({
  isOpen,
  onClose,
  comments,
  commentsCount,
  onAddComment,
  onLikeComment,
  onBlockUser,
}) => {
  const [inputText, setInputText] = useState('');
  const [showPicker, setShowPicker] = useState<'none' | 'emojis' | 'stickers'>('none');
  const [blockedUsers, setBlockedUsers] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingVoice, setPendingVoice] = useState<VoiceCommentPayload | null>(null);
  const [replyTarget, setReplyTarget] = useState<CommentReplyRef | null>(null);

  // Expanded Stickers & Custom Sticker Creator State
  const [stickerCat, setStickerCat] = useState<StickerCategory>('all');
  const [customStickers, setCustomStickers] = useState<StickerItem[]>(() => readCustomStickers());
  const [isCreatingSticker, setIsCreatingSticker] = useState(false);
  const [newStickerText, setNewStickerText] = useState('');
  const [newStickerEmoji, setNewStickerEmoji] = useState('🔥');
  const [newStickerBg, setNewStickerBg] = useState('#0891b2');
  const stickerUploadInputRef = useRef<HTMLInputElement | null>(null);

  // Smooth drawer drag-to-dismiss / drag-to-expand state
  const [drawerExpanded, setDrawerExpanded] = useState(false);
  const [drawerDragOffsetY, setDrawerDragOffsetY] = useState(0);
  const drawerDragStartYRef = useRef<number | null>(null);

  // Swipe-left to reply per comment row
  const [swipingCommentId, setSwipingCommentId] = useState<string | null>(null);
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const swipeStartRef = useRef<{ id: string; x: number; y: number } | null>(null);

  // Audio playback state (single active audio player at a time)
  const [activeAudioKey, setActiveAudioKey] = useState<string | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [audioCurrentSec, setAudioCurrentSec] = useState(0);
  const [audioProgressRatio, setAudioProgressRatio] = useState(0);

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioDurationHintRef = useRef<number>(1);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordingStopModeRef = useRef<'preview' | 'send' | 'discard'>('preview');
  const autoStoppedRef = useRef(false);
  const pendingVoiceRef = useRef<VoiceCommentPayload | null>(null);
  const replyTargetRef = useRef<CommentReplyRef | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    pendingVoiceRef.current = pendingVoice;
  }, [pendingVoice]);

  useEffect(() => {
    replyTargetRef.current = replyTarget;
  }, [replyTarget]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const stopAudioPlayback = useCallback(() => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
    }
    setIsAudioPlaying(false);
    setActiveAudioKey(null);
    setAudioCurrentSec(0);
    setAudioProgressRatio(0);
  }, []);

  const activateReplyToComment = useCallback(
    (comment: CommentItem) => {
      const snippet =
        comment.commentType === 'voice' || comment.audioUrl
          ? 'مقطع صوتي'
          : comment.text.slice(0, 70);
      setReplyTarget({
        commentId: comment.id,
        author: comment.author,
        handle: comment.handle,
        text: snippet,
      });
      setTimeout(() => {
        textInputRef.current?.focus();
      }, 60);
    },
    []
  );

  const handleRecordingComplete = useCallback(
    (track: VoiceoverTrackItem) => {
      const mode = recordingStopModeRef.current;
      recordingStopModeRef.current = 'preview';

      if (mode === 'discard') {
        URL.revokeObjectURL(track.audioUrl);
        return;
      }

      const payload: VoiceCommentPayload = {
        audioUrl: track.audioUrl,
        durationSec: track.durationSec,
        peaks: track.peaks,
      };

      if (mode === 'send') {
        onAddComment('مقطع صوتي', payload, replyTargetRef.current || undefined);
        setPendingVoice(null);
        setReplyTarget(null);
        setShowPicker('none');
        showToast('تم إرسال التعليق الصوتي');
        return;
      }

      setPendingVoice((prev) => {
        if (prev?.audioUrl) {
          URL.revokeObjectURL(prev.audioUrl);
        }
        return payload;
      });
    },
    [onAddComment, showToast]
  );

  const {
    permissionState,
    isRecording,
    elapsedSec,
    waveformLevels,
    errorMessage: recorderError,
    isPermissionModalOpen,
    closePermissionModal,
    requestMicrophoneAccess,
    startRecording,
    stopRecording,
  } = useAudioRecorder({
    onRecordingComplete: handleRecordingComplete,
    onError: showToast,
  });

  useEffect(() => {
    if (isRecording && elapsedSec >= MAX_VOICE_COMMENT_SEC && !autoStoppedRef.current) {
      autoStoppedRef.current = true;
      recordingStopModeRef.current = 'preview';
      stopRecording();
      showToast(`تم إيقاف التسجيل عند الحد الأقصى (${MAX_VOICE_COMMENT_SEC} ثانية)`);
    } else if (!isRecording) {
      autoStoppedRef.current = false;
    }
  }, [elapsedSec, isRecording, showToast, stopRecording]);

  useEffect(() => {
    if (!isOpen) {
      stopAudioPlayback();
      setShowPicker('none');
      setDrawerDragOffsetY(0);
      setDrawerExpanded(false);
      setReplyTarget(null);
      if (isRecording) {
        recordingStopModeRef.current = 'discard';
        stopRecording();
      }
      if (pendingVoiceRef.current?.audioUrl) {
        URL.revokeObjectURL(pendingVoiceRef.current.audioUrl);
        setPendingVoice(null);
      }
    }
  }, [isOpen, isRecording, stopAudioPlayback, stopRecording]);

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      if (showPicker !== 'none') {
        e.preventDefault();
        setShowPicker('none');
      }
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [isOpen, showPicker]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      if (pendingVoiceRef.current?.audioUrl) {
        URL.revokeObjectURL(pendingVoiceRef.current.audioUrl);
      }
    };
  }, []);

  const quickEmojis = ['🔥', '🏎️', '💨', '🖤', '👑', '⚡', '💎'];

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onAddComment(inputText.trim(), undefined, replyTarget || undefined);
    setInputText('');
    setReplyTarget(null);
    setShowPicker('none');
  };

  const handleAddEmoji = (emoji: string) => {
    setInputText((prev) => prev + emoji);
  };

  const handleAddSticker = (sticker: StickerItem) => {
    const token = sticker.emoji
      ? `${sticker.emoji} [ملصق: ${sticker.name}]`
      : `[ملصق: ${sticker.name}]`;
    setInputText((prev) => (prev ? `${prev} ${token} ` : `${token} `));
    showToast(`تمت إضافة ملصق ${sticker.name}`);
    setShowPicker('none');
  };

  const handleCreateCustomBadgeSticker = () => {
    const cleanName = newStickerText.trim() || `${newStickerEmoji} ملصق خاص`;
    const item: StickerItem = {
      id: `stk-custom-${Date.now()}`,
      name: cleanName.slice(0, 24),
      category: 'custom',
      icon: 'fa-sparkles',
      badge: 'ملصق مخصص',
      color: 'text-white',
      emoji: newStickerEmoji,
      bgHex: newStickerBg,
    };
    const updated = saveCustomSticker(item);
    setCustomStickers(updated);
    setStickerCat('custom');
    setNewStickerText('');
    setIsCreatingSticker(false);
    showToast(`تم إنشاء وحفظ الملصق: ${item.name}`);
  };

  const handleUploadStickerImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.clearRect(0, 0, size, size);
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(0, 0, size, size, 28);
          ctx.clip();
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          ctx.restore();
          const dataUrl = canvas.toDataURL('image/png', 0.9);
          const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 18) || 'ملصق مصوّر';
          const item: StickerItem = {
            id: `stk-img-${Date.now()}`,
            name: baseName,
            category: 'custom',
            icon: 'fa-image',
            badge: 'ملصق مرفوع',
            color: 'text-cyan-300',
            imageUrl: dataUrl,
          };
          const updated = saveCustomSticker(item);
          setCustomStickers(updated);
          setStickerCat('custom');
          setIsCreatingSticker(false);
          showToast(`تم تحميل وحفظ ملصق "${baseName}" بنجاح ✓`);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleBlock = (handle: string, author: string) => {
    if (!blockedUsers.includes(handle)) {
      setBlockedUsers((prev) => [...prev, handle]);
      if (onBlockUser) {
        onBlockUser(handle, author);
      }
      showToast(`تم حظر المستخدم @${handle} بنجاح`);
    }
  };

  const handleStartVoiceComment = async () => {
    stopAudioPlayback();
    setShowPicker('none');
    if (pendingVoice?.audioUrl) {
      URL.revokeObjectURL(pendingVoice.audioUrl);
      setPendingVoice(null);
    }
    recordingStopModeRef.current = 'preview';
    await startRecording(0);
  };

  const handleCancelVoiceRecording = () => {
    recordingStopModeRef.current = 'discard';
    stopRecording();
  };

  const handleStopToPreview = () => {
    recordingStopModeRef.current = 'preview';
    stopRecording();
  };

  const handleSendDirectlyFromRecording = () => {
    recordingStopModeRef.current = 'send';
    stopRecording();
  };

  const handleDiscardPendingVoice = () => {
    if (activeAudioKey === 'draft-preview') {
      stopAudioPlayback();
    }
    if (pendingVoice?.audioUrl) {
      URL.revokeObjectURL(pendingVoice.audioUrl);
    }
    setPendingVoice(null);
  };

  const handleSendPendingVoice = () => {
    if (!pendingVoice) return;
    if (activeAudioKey === 'draft-preview') {
      stopAudioPlayback();
    }
    onAddComment('مقطع صوتي', pendingVoice, replyTarget || undefined);
    setPendingVoice(null);
    setReplyTarget(null);
    setShowPicker('none');
    showToast('تم نشر المقطع الصوتي في التعليقات');
  };

  const togglePlayAudio = (key: string, url?: string, durationHintSec?: number) => {
    if (!url) {
      showToast('تعذر العثور على ملف المقطع الصوتي');
      return;
    }
    const audio = audioPlayerRef.current;
    if (!audio) return;

    if (activeAudioKey === key) {
      if (isAudioPlaying) {
        audio.pause();
        setIsAudioPlaying(false);
      } else {
        audio
          .play()
          .then(() => setIsAudioPlaying(true))
          .catch(() => {
            setIsAudioPlaying(false);
            showToast('تعذر تشغيل المقطع الصوتي');
          });
      }
      return;
    }

    audio.pause();
    audio.src = url;
    audio.currentTime = 0;
    activeAudioDurationHintRef.current = Math.max(0.8, durationHintSec || 1);
    setActiveAudioKey(key);
    setAudioCurrentSec(0);
    setAudioProgressRatio(0);
    audio
      .play()
      .then(() => setIsAudioPlaying(true))
      .catch(() => {
        setIsAudioPlaying(false);
        setActiveAudioKey(null);
        showToast('تعذر تشغيل هذا المقطع الصوتي في المتصفح');
      });
  };

  const handleSeekAudio = (
    key: string,
    url: string | undefined,
    e: React.MouseEvent<HTMLDivElement>,
    durationHintSec?: number
  ) => {
    const audio = audioPlayerRef.current;
    if (!audio || !url || activeAudioKey !== key) {
      togglePlayAudio(key, url, durationHintSec);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const rawDuration = audio.duration;
    const totalDur =
      Number.isFinite(rawDuration) && rawDuration > 0
        ? rawDuration
        : Math.max(0.8, durationHintSec || 1);
    try {
      audio.currentTime = ratio * totalDur;
      setAudioCurrentSec(ratio * totalDur);
      setAudioProgressRatio(ratio);
    } catch {
      // Ignore seek errors on unseekable streams
    }
  };

  const handleAudioTimeUpdate = () => {
    const audio = audioPlayerRef.current;
    if (!audio) return;
    const rawDuration = audio.duration;
    const totalDur =
      Number.isFinite(rawDuration) && rawDuration > 0
        ? rawDuration
        : activeAudioDurationHintRef.current;
    const current = audio.currentTime || 0;
    setAudioCurrentSec(current);
    setAudioProgressRatio(Math.min(1, Math.max(0, current / Math.max(0.5, totalDur))));
  };

  const handleAudioEnded = () => {
    setIsAudioPlaying(false);
    setActiveAudioKey(null);
    setAudioCurrentSec(0);
    setAudioProgressRatio(0);
  };

  const handleAudioError = () => {
    setIsAudioPlaying(false);
    setActiveAudioKey(null);
    setAudioCurrentSec(0);
    setAudioProgressRatio(0);
    showToast('تعذر تشغيل هذا المقطع الصوتي');
  };

  const visibleComments = comments.filter((c) => !blockedUsers.includes(c.handle));
  const combinedStickers = [...customStickers, ...CAR_STICKERS];
  const filteredStickers =
    stickerCat === 'all'
      ? combinedStickers
      : combinedStickers.filter((stk) => stk.category === stickerCat);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs transition-opacity">
      {/* Hidden shared audio player for voice comments & draft preview */}
      <audio
        ref={audioPlayerRef}
        preload="metadata"
        className="hidden"
        onTimeUpdate={handleAudioTimeUpdate}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      {/* Backdrop tap to close */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Drawer */}
      <div
        className={`relative w-full max-w-[440px] bg-neutral-900 border-t border-neutral-800 rounded-t-3xl flex flex-col z-10 shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-200 transition-all ${
          drawerExpanded ? 'h-[92vh] max-h-[92vh]' : 'max-h-[82vh]'
        }`}
        style={{
          transform: drawerDragOffsetY > 0 ? `translateY(${drawerDragOffsetY}px)` : undefined,
        }}
      >
        {/* Interactive Drag Handle (Swipe down to close, swipe up to expand) */}
        <div
          className="pt-2.5 pb-1.5 cursor-grab active:cursor-grabbing touch-none select-none flex flex-col items-center gap-1"
          onTouchStart={(e) => {
            drawerDragStartYRef.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (drawerDragStartYRef.current === null) return;
            const dy = e.touches[0].clientY - drawerDragStartYRef.current;
            if (dy > 0) {
              setDrawerDragOffsetY(Math.min(220, dy));
            } else if (dy < -40) {
              setDrawerExpanded(true);
            }
          }}
          onTouchEnd={() => {
            if (drawerDragOffsetY > 90) {
              setDrawerDragOffsetY(0);
              onClose();
            } else {
              setDrawerDragOffsetY(0);
            }
            drawerDragStartYRef.current = null;
          }}
          onClick={() => setDrawerExpanded((prev) => !prev)}
          title="اسحب للأسفل للإغلاق أو انقر لتوسيع النافذة"
        >
          <div className="w-12 h-1.5 bg-neutral-700 rounded-full" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-2 border-b border-neutral-800/80 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerExpanded((prev) => !prev)}
            className="w-8 h-8 rounded-full bg-neutral-800/80 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
            title={drawerExpanded ? 'تصغير القائمة' : 'توسيع القائمة'}
          >
            <i className={`fa-solid ${drawerExpanded ? 'fa-down-left-and-up-right-to-center' : 'fa-up-right-and-down-left-from-center'} text-[11px]`} />
          </button>
          <div className="text-center">
            <h3 className="text-sm font-bold text-white">
              التعليقات ({formatCompactNumber(commentsCount)})
            </h3>
            <span className="text-[10px] text-neutral-400 block">
              اسحب أي تعليق لليسار للرد المباشر
            </span>
            {blockedUsers.length > 0 && (
              <span className="text-[10px] text-amber-400 font-medium">
                (تم إخفاء تعليقات {blockedUsers.length} مستخدم محظور)
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center transition-colors text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Toast Notification */}
        {toastMessage && (
          <div className="absolute top-14 left-4 right-4 z-30 p-2.5 bg-neutral-950/95 border border-cyan-500 text-cyan-300 text-xs font-bold text-center rounded-xl shadow-lg animate-in fade-in">
            {toastMessage}
          </div>
        )}

        {/* Microphone Permission Guidance Banner */}
        {(isPermissionModalOpen || (permissionState === 'denied' && recorderError)) && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-red-950/50 border border-red-500/40 flex items-center justify-between gap-2 text-right shrink-0">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-red-300 flex items-center gap-1.5">
                <i className="fa-solid fa-microphone-slash text-[11px]" />
                <span>يلزم السماح بالوصول للميكروفون</span>
              </div>
              <p className="text-[10px] text-neutral-300 mt-0.5 leading-relaxed">
                فعّل إذن الميكروفون من إعدادات المتصفح لتسجيل تعليق صوتي قصير.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={requestMicrophoneAccess}
                className="px-2.5 py-1.5 rounded-lg bg-cyan-500 text-black text-[10px] font-bold hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                إعادة المحاولة
              </button>
              <button
                type="button"
                onClick={closePermissionModal}
                className="w-6 h-6 rounded-lg bg-neutral-800 text-neutral-400 hover:text-white text-[10px] flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Smooth Scrollable Comments List with Swipe-Left to Reply */}
        <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y scroll-smooth p-4 space-y-3.5 no-scrollbar">
          {visibleComments.length === 0 ? (
            <div className="py-12 text-center text-neutral-400 text-xs">
              كن أول من يترك تعليقاً نصياً أو صوتياً على هذا الفيديو! 🔥
            </div>
          ) : (
            visibleComments.map((comment) => {
              const isVoiceComment = comment.commentType === 'voice' || Boolean(comment.audioUrl);
              const isThisActive = activeAudioKey === comment.id;
              const isThisPlaying = isThisActive && isAudioPlaying;
              const totalDurSec = comment.audioDurationSec || 1;
              const peaks =
                comment.audioPeaks && comment.audioPeaks.length > 0
                  ? comment.audioPeaks.slice(0, 20)
                  : DEFAULT_VOICE_PEAKS;
              const activeSwipeOffset = swipingCommentId === comment.id ? swipeOffsetX : 0;

              return (
                <div
                  key={comment.id}
                  className="relative overflow-hidden rounded-2xl"
                  onTouchStart={(e) => {
                    if (e.touches.length !== 1) return;
                    swipeStartRef.current = {
                      id: comment.id,
                      x: e.touches[0].clientX,
                      y: e.touches[0].clientY,
                    };
                    setSwipingCommentId(comment.id);
                    setSwipeOffsetX(0);
                  }}
                  onTouchMove={(e) => {
                    if (!swipeStartRef.current || swipeStartRef.current.id !== comment.id) return;
                    const dx = e.touches[0].clientX - swipeStartRef.current.x;
                    const dy = e.touches[0].clientY - swipeStartRef.current.y;
                    // Swipe left only when horizontal motion clearly dominates vertical scroll
                    if (dx < -10 && Math.abs(dx) > Math.abs(dy) * 1.25) {
                      setSwipeOffsetX(Math.max(-84, dx));
                    }
                  }}
                  onTouchEnd={() => {
                    if (swipingCommentId === comment.id && swipeOffsetX <= -42) {
                      activateReplyToComment(comment);
                    }
                    swipeStartRef.current = null;
                    setSwipingCommentId(null);
                    setSwipeOffsetX(0);
                  }}
                  onTouchCancel={() => {
                    swipeStartRef.current = null;
                    setSwipingCommentId(null);
                    setSwipeOffsetX(0);
                  }}
                >
                  {/* Revealed Swipe-Left Reply Hint */}
                  {activeSwipeOffset < -12 && (
                    <div className="absolute inset-y-0 right-2 flex items-center gap-1 text-cyan-400 text-[11px] font-black pointer-events-none">
                      <i className="fa-solid fa-reply" />
                      <span>رد</span>
                    </div>
                  )}

                  <div
                    className="flex items-start gap-3 text-right group transition-transform duration-150 ease-out"
                    style={{
                      transform: activeSwipeOffset < 0 ? `translateX(${activeSwipeOffset}px)` : undefined,
                    }}
                  >
                    <img
                      src={comment.avatar}
                      alt={comment.author}
                      className="w-9 h-9 rounded-full object-cover shrink-0 border border-neutral-700"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-neutral-200 truncate">
                            {comment.author}
                          </span>
                          <span className="text-[10px] text-neutral-500 font-mono">
                            @{comment.handle}
                          </span>
                          <span className="text-[10px] text-neutral-500">· {comment.time}</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => activateReplyToComment(comment)}
                            title="الرد على هذا التعليق"
                            className="text-[10px] text-cyan-400 hover:text-cyan-300 px-1.5 py-0.5 rounded-sm hover:bg-cyan-950/50 transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <i className="fa-solid fa-reply text-[9px]" />
                            <span>رد</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBlock(comment.handle, comment.author)}
                            title="حظر هذا المستخدم"
                            className="opacity-40 group-hover:opacity-100 text-[10px] text-red-400 hover:text-red-300 px-1.5 py-0.5 rounded-sm hover:bg-red-950/50 transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <i className="fa-solid fa-ban text-[9px]" />
                            <span>حظر</span>
                          </button>
                        </div>
                      </div>

                      {/* Quoted Reply Preview Block */}
                      {comment.replyTo && (
                        <div className="mb-1.5 px-2.5 py-1.5 rounded-xl bg-neutral-950/80 border border-cyan-500/30 text-[10px] text-neutral-400">
                          <div className="font-bold text-cyan-300">
                            رد على {comment.replyTo.author} (@{comment.replyTo.handle})
                          </div>
                          <div className="truncate text-neutral-400 mt-0.5">
                            {comment.replyTo.text}
                          </div>
                        </div>
                      )}

                      {isVoiceComment ? (
                        <div className="mt-1.5 rounded-2xl bg-neutral-950/90 border border-neutral-800/90 px-3 py-2.5 max-w-[290px]">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-cyan-400">
                              <i className="fa-solid fa-microphone text-[10px]" />
                              <span>مقطع صوتي</span>
                            </span>
                            <span className="text-[10px] font-mono text-neutral-400">
                              {isThisActive
                                ? `${formatAudioDuration(audioCurrentSec)} / ${formatAudioDuration(totalDurSec)}`
                                : formatAudioDuration(totalDurSec)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                togglePlayAudio(comment.id, comment.audioUrl, comment.audioDurationSec)
                              }
                              aria-label={isThisPlaying ? 'إيقاف المقطع الصوتي' : 'تشغيل المقطع الصوتي'}
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer ${
                                isThisPlaying
                                  ? 'bg-cyan-400 text-black shadow-md shadow-cyan-500/20'
                                  : 'bg-neutral-800 hover:bg-cyan-500 text-cyan-400 hover:text-black border border-neutral-700'
                              }`}
                            >
                              <i
                                className={`fa-solid ${
                                  isThisPlaying ? 'fa-pause' : 'fa-play'
                                } text-[11px]`}
                              />
                            </button>

                            <div
                              onClick={(e) =>
                                handleSeekAudio(
                                  comment.id,
                                  comment.audioUrl,
                                  e,
                                  comment.audioDurationSec
                                )
                              }
                              role="slider"
                              aria-label="شريط تقدم المقطع الصوتي"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={isThisActive ? Math.round(audioProgressRatio * 100) : 0}
                              className="flex-1 h-7 flex items-center gap-[3px] overflow-hidden cursor-pointer"
                              dir="ltr"
                            >
                              {peaks.map((peak, idx) => {
                                const barThreshold = (idx + 1) / peaks.length;
                                const isPassed = isThisActive && audioProgressRatio >= barThreshold;
                                const barHeight = Math.max(22, Math.min(100, peak));
                                return (
                                  <span
                                    key={idx}
                                    className={`flex-1 rounded-full transition-colors duration-150 ${
                                      isPassed
                                        ? 'bg-cyan-400'
                                        : isThisPlaying
                                        ? 'bg-neutral-600'
                                        : 'bg-neutral-700'
                                    }`}
                                    style={{ height: `${barHeight}%` }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-neutral-300 leading-relaxed break-words">
                          {comment.text}
                        </p>
                      )}
                    </div>

                    {/* Comment like button */}
                    <button
                      type="button"
                      onClick={() => onLikeComment(comment.id)}
                      className="flex flex-col items-center gap-0.5 text-neutral-400 hover:text-red-500 transition-colors pt-1 cursor-pointer shrink-0"
                    >
                      <i
                        className={`fa-heart ${
                          comment.isLiked ? 'fa-solid text-red-500' : 'fa-regular'
                        } text-xs`}
                      />
                      <span className="text-[10px] font-medium text-neutral-500">
                        {comment.likes > 0 ? formatCompactNumber(comment.likes) : ''}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Emojis Drawer */}
        {showPicker === 'emojis' && !isRecording && !pendingVoice && (
          <div className="p-3 bg-neutral-950 border-t border-neutral-800 max-h-48 overflow-y-auto overscroll-contain touch-pan-y no-scrollbar animate-in slide-in-from-bottom-2 shrink-0">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-neutral-300">مكتبة الإيموجي الموسّعة ({FULL_EMOJI_LIST.length}):</span>
              <button
                type="button"
                onClick={() => setShowPicker('none')}
                className="text-[10px] text-neutral-400 hover:text-white cursor-pointer"
              >
                إغلاق ✕
              </button>
            </div>
            <div className="grid grid-cols-8 gap-2">
              {FULL_EMOJI_LIST.map((em, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleAddEmoji(em)}
                  className="w-9 h-9 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-lg flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Expanded Stickers Drawer + Custom Sticker Creator */}
        {showPicker === 'stickers' && !isRecording && !pendingVoice && (
          <div className="p-3 bg-neutral-950 border-t border-neutral-800 max-h-64 overflow-y-auto overscroll-contain touch-pan-y no-scrollbar animate-in slide-in-from-bottom-2 space-y-2.5 shrink-0">
            <input
              ref={stickerUploadInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadStickerImage}
              className="hidden"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-cyan-400">مكتبة الملصقات التفاعلية:</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsCreatingSticker((prev) => !prev)}
                  className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/50 text-cyan-300 text-[10px] font-bold cursor-pointer"
                >
                  + إنشاء ملصق جديد
                </button>
                <button
                  type="button"
                  onClick={() => stickerUploadInputRef.current?.click()}
                  className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/50 text-amber-300 text-[10px] font-bold cursor-pointer"
                >
                  تحميل ملصق
                </button>
                <button
                  type="button"
                  onClick={() => setShowPicker('none')}
                  className="text-[10px] text-neutral-400 hover:text-white px-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {isCreatingSticker && (
              <div className="p-2.5 rounded-xl bg-neutral-900 border border-cyan-500/40 space-y-2">
                <div className="text-[11px] font-black text-white">صانع الملصقات المخصصة:</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    maxLength={24}
                    value={newStickerText}
                    onChange={(e) => setNewStickerText(e.target.value)}
                    placeholder="عبارة الملصق (مثال: فخامة!)"
                    className="bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-hidden"
                  />
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {['🔥', '💎', '👑', '🚀', '🤝', '🏆', '❤️', '🥳'].map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setNewStickerEmoji(em)}
                        className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center shrink-0 cursor-pointer ${
                          newStickerEmoji === em
                            ? 'bg-cyan-500 text-black'
                            : 'bg-neutral-950 border border-neutral-800'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {['#0891b2', '#d97706', '#e11d48', '#059669', '#7c3aed'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setNewStickerBg(hex)}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                          newStickerBg === hex ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stickerUploadInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[10px] font-bold cursor-pointer"
                    >
                      صورة من الجهاز
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateCustomBadgeSticker}
                      className="px-3 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-black cursor-pointer"
                    >
                      حفظ الملصق
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Sticker Category Filter Row */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-[10px]">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'custom', label: `ملصقاتي (${customStickers.length})` },
                { id: 'reactions', label: 'تفاعل' },
                { id: 'luxury', label: 'فخامة' },
                { id: 'cars', label: 'سيارات' },
                { id: 'market', label: 'السوق والعقار' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setStickerCat(cat.id as StickerCategory)}
                  className={`px-2 py-1 rounded-lg font-bold whitespace-nowrap cursor-pointer border ${
                    stickerCat === cat.id
                      ? 'bg-cyan-500 text-black border-cyan-400'
                      : 'bg-neutral-900 text-neutral-300 border-neutral-800 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {filteredStickers.map((stk) => (
                <div
                  key={stk.id}
                  onClick={() => handleAddSticker(stk)}
                  className="p-2 rounded-xl bg-neutral-900/90 hover:bg-neutral-800 border border-neutral-800 flex items-center gap-2 text-right transition-colors cursor-pointer relative group"
                >
                  {stk.imageUrl ? (
                    <img
                      src={stk.imageUrl}
                      alt={stk.name}
                      className="w-9 h-9 rounded-lg object-cover shrink-0 border border-neutral-700"
                    />
                  ) : (
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${stk.color}`}
                      style={stk.bgHex ? { backgroundColor: stk.bgHex } : { backgroundColor: '#0a0a0a' }}
                    >
                      {stk.emoji ? (
                        <span className="text-base">{stk.emoji}</span>
                      ) : (
                        <i className={`fa-solid ${stk.icon} text-sm`} />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-white truncate">{stk.name}</div>
                    <div className="text-[9px] text-neutral-500 font-mono truncate">{stk.badge}</div>
                  </div>
                  {stk.category === 'custom' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCustomStickers(deleteCustomSticker(stk.id));
                        showToast('تم حذف الملصق المخصص');
                      }}
                      className="opacity-60 hover:opacity-100 text-rose-400 text-[10px] px-1 cursor-pointer"
                      title="حذف الملصق"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Reply Target Bar */}
        {replyTarget && (
          <div className="px-3.5 py-2 bg-cyan-950/50 border-t border-cyan-500/40 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0 flex-1 text-right">
              <div className="text-[10px] font-black text-cyan-300 flex items-center gap-1">
                <i className="fa-solid fa-reply text-[9px]" />
                <span>الرد على {replyTarget.author} (@{replyTarget.handle})</span>
              </div>
              <div className="text-[10px] text-neutral-300 truncate">{replyTarget.text}</div>
            </div>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-300 hover:text-white text-[10px] flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="إلغاء الرد"
            >
              ✕
            </button>
          </div>
        )}

        {/* Quick Bar with Full Emoji & Sticker Toggles (hidden while recording/previewing voice) */}
        {!isRecording && !pendingVoice && (
          <div className="px-3 py-1.5 flex items-center justify-between border-t border-neutral-800/60 bg-neutral-900/90 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {/* Quick Voice Comment Option */}
              <button
                type="button"
                onClick={handleStartVoiceComment}
                className="px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 border bg-neutral-800 text-cyan-400 border-neutral-700 hover:border-cyan-400 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <i className="fa-solid fa-microphone text-[11px]" />
                <span>تعليق صوتي</span>
              </button>

              {/* Full Emoji Suite Toggle Button */}
              <button
                type="button"
                onClick={() => setShowPicker(showPicker === 'emojis' ? 'none' : 'emojis')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 border transition-colors cursor-pointer shrink-0 ${
                  showPicker === 'emojis'
                    ? 'bg-cyan-500 text-black border-cyan-400'
                    : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:text-white'
                }`}
              >
                <i className="fa-regular fa-face-smile" />
                <span>إيموجي</span>
              </button>

              {/* Interactive Stickers Toggle Button */}
              <button
                type="button"
                onClick={() => setShowPicker(showPicker === 'stickers' ? 'none' : 'stickers')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 border transition-colors cursor-pointer shrink-0 ${
                  showPicker === 'stickers'
                    ? 'bg-cyan-500 text-black border-cyan-400'
                    : 'bg-neutral-800 text-cyan-400 border-neutral-700 hover:text-white'
                }`}
              >
                <i className="fa-solid fa-shapes text-[11px]" />
                <span>ملصقات ({combinedStickers.length})</span>
              </button>

              {/* Quick frequent emojis */}
              {quickEmojis.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleAddEmoji(emoji)}
                  className="w-7 h-7 rounded-lg bg-neutral-800/80 hover:bg-neutral-700 text-xs flex items-center justify-center transition-transform active:scale-90 cursor-pointer shrink-0"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Bottom Input / Voice Recording Bar */}
        {isRecording ? (
          <div className="p-3 border-t border-red-900/50 bg-neutral-950 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCancelVoiceRecording}
              title="إلغاء التسجيل"
              aria-label="إلغاء التسجيل"
              className="w-9 h-9 rounded-full bg-neutral-900 hover:bg-red-950 text-red-400 border border-neutral-800 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-trash-can text-xs" />
            </button>

            <div className="flex-1 bg-neutral-900 border border-red-500/40 rounded-full px-3 py-2 flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
              <span className="text-[11px] font-mono font-bold text-red-300 shrink-0">
                {formatAudioDuration(elapsedSec)} / {formatAudioDuration(MAX_VOICE_COMMENT_SEC)}
              </span>
              <div className="flex-1 h-5 flex items-center gap-[2px] overflow-hidden" dir="ltr">
                {waveformLevels.slice(0, 18).map((lvl, idx) => (
                  <span
                    key={idx}
                    className="flex-1 rounded-full bg-red-400/90 transition-all duration-75"
                    style={{ height: `${Math.max(18, Math.min(100, lvl))}%` }}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleStopToPreview}
              title="إيقاف ومعاينة"
              aria-label="إيقاف ومعاينة"
              className="w-9 h-9 rounded-full bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-stop text-xs" />
            </button>

            <button
              type="button"
              onClick={handleSendDirectlyFromRecording}
              title="إرسال المقطع الصوتي"
              aria-label="إرسال المقطع الصوتي"
              className="w-9 h-9 rounded-full bg-cyan-500 hover:bg-cyan-400 text-black font-bold flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <i className="fa-solid fa-arrow-up text-xs" />
            </button>
          </div>
        ) : pendingVoice ? (
          <div className="p-3 border-t border-neutral-800 bg-neutral-950 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDiscardPendingVoice}
              title="حذف المقطع الصوتي"
              aria-label="حذف المقطع الصوتي"
              className="w-9 h-9 rounded-full bg-neutral-900 hover:bg-red-950 text-red-400 border border-neutral-800 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-trash-can text-xs" />
            </button>

            <div className="flex-1 bg-neutral-900 border border-cyan-500/40 rounded-full px-3 py-1.5 flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() =>
                  togglePlayAudio('draft-preview', pendingVoice.audioUrl, pendingVoice.durationSec)
                }
                aria-label={
                  activeAudioKey === 'draft-preview' && isAudioPlaying
                    ? 'إيقاف المعاينة'
                    : 'استماع للمقطع الصوتي'
                }
                className="w-7 h-7 rounded-full bg-cyan-500 text-black flex items-center justify-center shrink-0 cursor-pointer"
              >
                <i
                  className={`fa-solid ${
                    activeAudioKey === 'draft-preview' && isAudioPlaying ? 'fa-pause' : 'fa-play'
                  } text-[10px]`}
                />
              </button>

              <span className="text-[11px] font-bold text-cyan-300 shrink-0">مقطع صوتي</span>

              <div className="flex-1 h-4 flex items-center gap-[2px] overflow-hidden" dir="ltr">
                {(pendingVoice.peaks && pendingVoice.peaks.length > 0
                  ? pendingVoice.peaks.slice(0, 16)
                  : DEFAULT_VOICE_PEAKS.slice(0, 16)
                ).map((peak, idx, arr) => {
                  const isPassed =
                    activeAudioKey === 'draft-preview' &&
                    audioProgressRatio >= (idx + 1) / arr.length;
                  return (
                    <span
                      key={idx}
                      className={`flex-1 rounded-full ${
                        isPassed ? 'bg-cyan-400' : 'bg-neutral-600'
                      }`}
                      style={{ height: `${Math.max(22, Math.min(100, peak))}%` }}
                    />
                  );
                })}
              </div>

              <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                {activeAudioKey === 'draft-preview'
                  ? formatAudioDuration(audioCurrentSec)
                  : formatAudioDuration(pendingVoice.durationSec)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSendPendingVoice}
              title="نشر المقطع الصوتي"
              aria-label="نشر المقطع الصوتي"
              className="w-9 h-9 rounded-full bg-cyan-500 hover:bg-cyan-400 text-black font-bold flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <i className="fa-solid fa-arrow-up text-xs" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-neutral-800 flex items-center gap-2 bg-neutral-950 shrink-0"
          >
            <input
              ref={textInputRef}
              type="text"
              enterKeyHint="send"
              autoComplete="off"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onFocus={(e) => {
                const el = e.currentTarget;
                window.setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 180);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
              }}
              placeholder={
                replyTarget
                  ? `رد على @${replyTarget.handle}...`
                  : 'أضف تعليقك، ملصقاتك أو إيموجي على ساري X...'
              }
              className="flex-1 bg-neutral-900 text-white placeholder-neutral-500 text-xs rounded-full px-4 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500 transition-colors"
            />
            <button
              type="button"
              onClick={handleStartVoiceComment}
              title="تسجيل تعليق صوتي قصير"
              aria-label="تسجيل تعليق صوتي قصير"
              className="w-9 h-9 rounded-full bg-neutral-900 hover:bg-neutral-800 text-cyan-400 border border-neutral-700 hover:border-cyan-500/60 flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <i className="fa-solid fa-microphone text-xs" />
            </button>
            <button
              type="submit"
              disabled={!inputText.trim()}
              className="w-9 h-9 rounded-full bg-cyan-500 disabled:bg-neutral-800 text-black disabled:text-neutral-600 font-bold flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer"
            >
              <i className="fa-solid fa-arrow-up text-xs" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
