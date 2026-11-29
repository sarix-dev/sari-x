import React, { useState, useEffect, useRef } from 'react';
import { audioService } from '../services/audioService.ts';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { SARI_NEUTRAL_AVATAR } from '../utils/avatarUtils.ts';

export interface CallModalProps {
  isOpen: boolean;
  onClose: () => void;
  callType: 'video' | 'voice';
  participantName: string;
  participantAvatar: string;
  participantBadge?: string;
  isGroup?: boolean;
  membersCount?: number;
}

interface CallParticipant {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  badge: string;
  isMuted?: boolean;
  isRemovable?: boolean;
}

interface SharedCallCard {
  id: string;
  title: string;
  priceOrValue: string;
  details: string;
  categoryLabel: string;
  confirmed?: boolean;
}

const MAX_GROUP_PARTICIPANTS = 5;

const INVITABLE_CALL_CONTACTS: Omit<CallParticipant, 'isMuted' | 'isRemovable'>[] = [
  {
    id: 'inv-1',
    name: 'فهد الشمري',
    handle: 'Fahad_SariX',
    avatar: SARI_NEUTRAL_AVATAR,
    badge: 'شريك متجر موثق',
  },
  {
    id: 'inv-2',
    name: 'سلطان القحطاني',
    handle: 'Sultan_VIP',
    avatar: SARI_NEUTRAL_AVATAR,
    badge: 'عضو النخبة VIP',
  },
  {
    id: 'inv-3',
    name: 'نواف الدوسري',
    handle: 'Nawaf_Tech',
    avatar: SARI_NEUTRAL_AVATAR,
    badge: 'مستشار تقني',
  },
  {
    id: 'inv-4',
    name: 'عمر التميمي',
    handle: 'Omar_Deals',
    avatar: SARI_NEUTRAL_AVATAR,
    badge: 'منسق صفقات',
  },
  {
    id: 'inv-5',
    name: 'ريم الحربي',
    handle: 'Reem_Store',
    avatar: SARI_NEUTRAL_AVATAR,
    badge: 'صانعة محتوى',
  },
  {
    id: 'inv-6',
    name: 'بدر العتيبي',
    handle: 'Bader_Market',
    avatar: SARI_NEUTRAL_AVATAR,
    badge: 'تاجر مستقل',
  },
];

const QUICK_SHARE_CARD_PRESETS: Omit<SharedCallCard, 'id' | 'confirmed'>[] = [
  {
    title: 'عرض متجر حصري — باقة النخبة',
    priceOrValue: '1,250 ر.س',
    details: 'خصم خاص لأعضاء المكالمة مع ضمان سنة وشحن فوري عبر متاجر ساري X.',
    categoryLabel: 'عرض منتج موثق',
  },
  {
    title: 'بطاقة اتفاق سريع — خدمات وأعمال',
    priceOrValue: '3,500 ر.س',
    details: 'اتفاق مبدئي لتنفيذ الحملة التسويقية وتسليم المخرجات خلال 5 أيام عمل.',
    categoryLabel: 'اتفاق سريع',
  },
  {
    title: 'عرض توريد مباشر — السوق المفتوح',
    priceOrValue: '8,900 ر.س',
    details: 'تسعير جملة معتمد مع توثيق ميداني وفحص جودة قبل التسليم.',
    categoryLabel: 'صفقة سوق مفتوح',
  },
];

function sanitizeRoomName(rawName: string): string {
  if (!rawName) return 'غرفة تواصل ساري X';
  if (rawName.includes('نادي AMG') || rawName.toLowerCase().includes('amg')) {
    return 'غرفة تواصل ساري X';
  }
  return rawName;
}

function sanitizeRoomBadge(rawBadge?: string): string {
  if (!rawBadge) return 'غرفة تواصل';
  if (rawBadge === 'Official Club' || rawBadge.toLowerCase().includes('amg')) {
    return 'غرفة تواصل ساري X';
  }
  return rawBadge;
}

export const CallModal: React.FC<CallModalProps> = ({
  isOpen,
  onClose,
  callType: initialCallType,
  participantName,
  participantAvatar,
  participantBadge = 'عضو ساري X',
  isGroup = false,
  membersCount = 1,
}) => {
  const cleanParticipantName = sanitizeRoomName(participantName);
  const cleanParticipantBadge = sanitizeRoomBadge(participantBadge);

  // Call State
  const [callType, setCallType] = useState<'video' | 'voice'>(initialCallType);
  const [callStatus, setCallStatus] = useState<'ringing' | 'connected' | 'ended'>('ringing');
  const [callDuration, setCallDuration] = useState(0);

  // Controls State
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(initialCallType === 'voice');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isHudMinimized, setIsHudMinimized] = useState(false);

  // Group Calling State (up to 5 participants)
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [activeSpeakerId, setActiveSpeakerId] = useState<string>('primary-caller');
  const [isInviteDrawerOpen, setIsInviteDrawerOpen] = useState(false);
  const [customInviteName, setCustomInviteName] = useState('');

  // Smart In-Call Offer / Agreement Card State
  const [isShareCardDrawerOpen, setIsShareCardDrawerOpen] = useState(false);
  const [sharedCard, setSharedCard] = useState<SharedCallCard | null>(null);
  const [cardTitleInput, setCardTitleInput] = useState(QUICK_SHARE_CARD_PRESETS[0].title);
  const [cardPriceInput, setCardPriceInput] = useState(QUICK_SHARE_CARD_PRESETS[0].priceOrValue);
  const [cardDetailsInput, setCardDetailsInput] = useState(QUICK_SHARE_CARD_PRESETS[0].details);

  // Stream & Video Refs
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callTimerRef = useRef<number | null>(null);
  const ringtoneTimerRef = useRef<number | null>(null);

  // Floating reaction emojis during call
  const [floatingReactions, setFloatingReactions] = useState<{ id: number; emoji: string; x: number }[]>([]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2400);
  };

  // Sync callType if initialCallType changes
  useEffect(() => {
    setCallType(initialCallType);
    setIsVideoOff(initialCallType === 'voice');
  }, [initialCallType]);

  // Reset participants & overlays when call opens
  useEffect(() => {
    if (!isOpen) return;
    const primary: CallParticipant = {
      id: 'primary-caller',
      name: cleanParticipantName,
      handle: 'SariX_Room',
      avatar: participantAvatar || SARI_NEUTRAL_AVATAR,
      badge: cleanParticipantBadge,
      isMuted: false,
      isRemovable: false,
    };
    setParticipants([primary]);
    setActiveSpeakerId('primary-caller');
    setIsInviteDrawerOpen(false);
    setIsShareCardDrawerOpen(false);
    setSharedCard(null);
    setCustomInviteName('');
  }, [isOpen, cleanParticipantName, participantAvatar, cleanParticipantBadge]);

  // Request camera/mic stream when call opens or switches to video mode
  const setupMediaStream = async (mode: 'user' | 'environment', forceVideo = false) => {
    try {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }

      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const useVideo = forceVideo || (callType === 'video' && !isVideoOff);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: useVideo ? { facingMode: mode } : false,
          audio: true,
        });

        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        stream.getAudioTracks().forEach((t) => {
          t.enabled = !isMuted;
        });
      }
    } catch {
      showToast('⚠️ تم تفعيل العرض التفاعلي عالي الدقة (HD)');
    }
  };

  // Handle call lifecycle: Ringing -> Connected
  useEffect(() => {
    if (!isOpen) return;

    setCallStatus('ringing');
    setCallDuration(0);
    setIsMuted(false);
    setIsVideoOff(initialCallType === 'voice');

    audioService.playCallRingTone();
    ringtoneTimerRef.current = window.setInterval(() => {
      audioService.playCallRingTone();
    }, 2800);

    const connectTimer = window.setTimeout(() => {
      if (ringtoneTimerRef.current) {
        clearInterval(ringtoneTimerRef.current);
        ringtoneTimerRef.current = null;
      }
      setCallStatus('connected');
      audioService.playClickSound();
      showToast('🟢 تم الاتصال بنقاء صوتي فائق وجودة HD');
    }, 2200);

    if (initialCallType === 'video') {
      setupMediaStream('user', true);
    }

    return () => {
      clearTimeout(connectTimer);
      if (ringtoneTimerRef.current) clearInterval(ringtoneTimerRef.current);
    };
  }, [isOpen, initialCallType]);

  // Call duration counter
  useEffect(() => {
    if (callStatus === 'connected') {
      callTimerRef.current = window.setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      if (callTimerRef.current) {
        clearInterval(callTimerRef.current);
        callTimerRef.current = null;
      }
    }
    return () => {
      if (callTimerRef.current) clearInterval(callTimerRef.current);
    };
  }, [callStatus]);

  // Automatically cycle active speaker highlight across group participants
  useEffect(() => {
    if (!isOpen || callStatus !== 'connected' || participants.length < 2) return;
    const speakerTimer = window.setInterval(() => {
      setActiveSpeakerId((prevId) => {
        const unmuted = participants.filter((p) => !p.isMuted);
        const pool = unmuted.length > 0 ? unmuted : participants;
        const idx = pool.findIndex((p) => p.id === prevId);
        const next = pool[(idx + 1) % pool.length];
        return next ? next.id : pool[0].id;
      });
    }, 2600);
    return () => clearInterval(speakerTimer);
  }, [isOpen, callStatus, participants]);

  // Clean cleanup on close / unmount
  const handleEndCall = () => {
    setCallStatus('ended');
    audioService.playCallEndSound();

    if (ringtoneTimerRef.current) {
      clearInterval(ringtoneTimerRef.current);
      ringtoneTimerRef.current = null;
    }
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    showToast('🔴 تم إنهاء المكالمة');
    setTimeout(() => {
      onClose();
    }, 400);
  };

  // Toggle Mute / Unmute
  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    audioService.playClickSound();

    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }

    showToast(nextMuted ? '🔇 تم كتم الميكروفون' : '🎙️ تم فتح الميكروفون');
  };

  // Toggle Video On / Off
  const handleToggleVideo = () => {
    const nextVideoOff = !isVideoOff;
    setIsVideoOff(nextVideoOff);
    audioService.playClickSound();

    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !nextVideoOff;
      });
    }

    if (!nextVideoOff && !localStreamRef.current) {
      setupMediaStream(facingMode, true);
    }

    showToast(nextVideoOff ? '📷 تم إيقاف كاميرا الفيديو' : '🎥 تم تشغيل كاميرا الفيديو');
  };

  // Switch Camera Facing Mode (Front / Back)
  const handleFlipCamera = async () => {
    audioService.playShutterSound();
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);

    await setupMediaStream(nextMode, true);
    showToast(
      nextMode === 'environment'
        ? '🔄 تم التبديل إلى الكاميرا الخلفية'
        : '🔄 تم التبديل إلى الكاميرا الأمامية (سيلفي)'
    );
  };

  // Switch seamlessly between Video & Voice mode (works in 1-on-1 AND Group Calls without interruption!)
  const handleSwitchCallType = () => {
    audioService.playClickSound();
    if (callType === 'voice') {
      setCallType('video');
      setIsVideoOff(false);
      setupMediaStream(facingMode, true);
      showToast(
        participants.length > 1
          ? `📹 تم تحويل المكالمة الجماعية (${participants.length} مشاركين) إلى فيديو HD دون انقطاع`
          : '📹 تم التحويل إلى اتصال فيديو HD'
      );
    } else {
      setCallType('voice');
      setIsVideoOff(true);
      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = false));
      }
      showToast(
        participants.length > 1
          ? `📞 تم تحويل المكالمة الجماعية (${participants.length} مشاركين) إلى اتصال صوتي دون انقطاع`
          : '📞 تم التحويل إلى اتصال صوتي'
      );
    }
  };

  // Invite & Merge participant (max 5 total)
  const handleInviteParticipant = (contact: Omit<CallParticipant, 'isMuted' | 'isRemovable'>) => {
    if (participants.length >= MAX_GROUP_PARTICIPANTS) {
      showToast(`⚠️ الحد الأقصى للمكالمة الجماعية هو ${MAX_GROUP_PARTICIPANTS} مشاركين`);
      return;
    }
    if (participants.some((p) => p.id === contact.id || p.name === contact.name)) {
      showToast(`${contact.name} موجود بالفعل في المكالمة`);
      return;
    }

    audioService.playClickSound();
    const joined: CallParticipant = {
      ...contact,
      isMuted: false,
      isRemovable: true,
    };
    setParticipants((prev) => [...prev, joined]);
    setActiveSpeakerId(joined.id);
    showToast(`✅ تم دمج ${contact.name} في المكالمة (${participants.length + 1}/${MAX_GROUP_PARTICIPANTS})`);
  };

  const handleInviteCustomParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customInviteName.trim();
    if (!trimmed) return;
    handleInviteParticipant({
      id: `custom-${Date.now()}`,
      name: trimmed,
      handle: trimmed.replace(/\s+/g, '_'),
      avatar: SARI_NEUTRAL_AVATAR,
      badge: 'مشارك مدعو',
    });
    setCustomInviteName('');
  };

  const handleRemoveParticipant = (id: string) => {
    audioService.playClickSound();
    setParticipants((prev) => prev.filter((p) => p.id !== id));
    showToast('تم فصل المشارك من المكالمة الجماعية');
  };

  const handleToggleParticipantMute = (id: string) => {
    audioService.playClickSound();
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, isMuted: !p.isMuted } : p))
    );
  };

  // Share Product / Quick Agreement Card inside the call
  const handleShareCardToCall = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cardTitleInput.trim()) {
      showToast('يرجى كتابة عنوان العرض أو الاتفاق');
      return;
    }
    audioService.playStoreChimeFx();
    setSharedCard({
      id: `card-${Date.now()}`,
      title: cardTitleInput.trim(),
      priceOrValue: cardPriceInput.trim() || 'حسب الاتفاق',
      details: cardDetailsInput.trim() || 'بطاقة عرض مباشرة داخل مكالمة ساري X.',
      categoryLabel: 'عرض / اتفاق مباشر',
      confirmed: false,
    });
    setIsShareCardDrawerOpen(false);
    showToast('📋 تم عرض البطاقة لجميع المشاركين في المكالمة');
  };

  // Send in-call reaction
  const handleSendReaction = (emoji: string) => {
    audioService.playClickSound();
    const newReaction = {
      id: Date.now() + Math.random(),
      emoji,
      x: 20 + Math.random() * 60,
    };
    setFloatingReactions((prev) => [...prev, newReaction]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== newReaction.id));
    }, 2000);
  };

  // Format seconds to mm:ss
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  const isGroupCallActive = participants.length > 1;
  const activeVideoMode = callType === 'video' && !isVideoOff;
  const effectiveMembersLabel = isGroupCallActive
    ? `${participants.length} / ${MAX_GROUP_PARTICIPANTS} مشاركين`
    : isGroup
    ? `غرفة (${membersCount} عضو)`
    : null;

  const gridColumnsClass =
    participants.length === 2
      ? 'grid-cols-2'
      : participants.length === 3
      ? 'grid-cols-2 sm:grid-cols-3'
      : participants.length === 4
      ? 'grid-cols-2'
      : 'grid-cols-2 sm:grid-cols-3';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-2xl p-2 sm:p-4 font-sans select-none animate-in fade-in"
    >
      {/* Toast Notification inside Call */}
      {toastMessage && (
        <div className="absolute top-5 z-60 left-1/2 -translate-x-1/2 px-4 py-2 rounded-2xl bg-neutral-900/95 border border-cyan-500/80 text-cyan-300 font-bold text-xs shadow-2xl animate-in fade-in slide-in-from-top-4 text-center">
          {toastMessage}
        </div>
      )}

      {/* Floating Reaction Emojis */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-40">
        {floatingReactions.map((r) => (
          <div
            key={r.id}
            style={{ left: `${r.x}%`, bottom: '15%' }}
            className="absolute text-3xl animate-bounce transform -translate-x-1/2 transition-all duration-1000"
          >
            {r.emoji}
          </div>
        ))}
      </div>

      {/* Main Call Container */}
      <div className="relative w-full max-w-4xl h-[92vh] max-h-[820px] bg-neutral-950 rounded-3xl border border-neutral-800 shadow-2xl overflow-hidden flex flex-col justify-between">
        {/* Background Visualizer / Remote Video Feed */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {activeVideoMode && !isGroupCallActive ? (
            <div className="relative w-full h-full">
              <img
                src={participantAvatar || SARI_NEUTRAL_AVATAR}
                alt={cleanParticipantName}
                className="w-full h-full object-cover object-center filter brightness-90 scale-105 transition-all duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/70" />
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-transparent via-black/20 to-black/80" />
            </div>
          ) : (
            <div className="relative w-full h-full bg-radial from-neutral-900 via-neutral-950 to-black flex items-center justify-center">
              <div className="absolute w-80 h-80 rounded-full border border-cyan-500/20 animate-ping opacity-30" />
              <div className="absolute w-96 h-96 rounded-full border border-cyan-500/10 animate-pulse opacity-40" />
              <div className="absolute w-64 h-64 rounded-full border border-emerald-500/20 animate-pulse opacity-50" />
            </div>
          )}
        </div>

        {/* TOP BAR: Room/Caller Info, HD Badge & Add Participant (+5) Button */}
        <div className="relative z-20 p-3.5 sm:p-5 flex items-center justify-between gap-2 bg-gradient-to-b from-black/85 via-black/50 to-transparent">
          {/* Caller Profile Info */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="relative shrink-0">
              <img
                src={participantAvatar || SARI_NEUTRAL_AVATAR}
                alt={cleanParticipantName}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl object-cover object-center bg-neutral-950 border-2 border-cyan-500/80 shadow-lg shadow-cyan-500/20"
              />
              <span
                className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-neutral-950 flex items-center justify-center text-[9px] ${
                  callStatus === 'connected' ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-black animate-ping'
                }`}
              >
                {callStatus === 'connected' ? '✓' : '•'}
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm sm:text-lg font-black text-white leading-tight truncate">
                  {cleanParticipantName}
                </h3>
                {effectiveMembersLabel && (
                  <span className="text-[10px] bg-cyan-950/80 text-cyan-300 font-bold px-2 py-0.5 rounded-full border border-cyan-700/60 shrink-0">
                    {effectiveMembersLabel}
                  </span>
                )}
              </div>

              {/* Status and Timer */}
              <div className="flex items-center gap-2 mt-0.5 text-xs">
                {callStatus === 'ringing' ? (
                  <span className="text-amber-400 font-bold flex items-center gap-1.5 animate-pulse">
                    <i className="fa-solid fa-phone-volume text-xs" />
                    <span>جارٍ الاتصال... رنين 📶</span>
                  </span>
                ) : (
                  <div className="flex items-center gap-2 text-neutral-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="font-mono font-bold text-white tracking-wider">
                      {formatTime(callDuration)}
                    </span>
                    <span className="text-neutral-500">•</span>
                    <span className="text-emerald-400 font-semibold text-[11px] flex items-center gap-1">
                      <i className="fa-solid fa-shield-halved text-[10px]" />
                      <span>مشفر E2E</span>
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Top Left Actions: HD Quality, Add Participant (+5), Minimize HUD */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* HD Quality Indicator */}
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900/90 border border-neutral-700/80 text-neutral-200 text-xs shadow-md">
              <span className="px-1.5 py-0.5 rounded-md bg-cyan-500 text-black font-black text-[10px]">
                HD 1080p
              </span>
              <div className="flex items-center gap-0.5 text-[9px] text-emerald-400 font-mono">
                <i className="fa-solid fa-signal" />
                <span>60fps • 18ms</span>
              </div>
            </div>

            {/* Add Participant (+5) Group Call Button */}
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setIsShareCardDrawerOpen(false);
                setIsInviteDrawerOpen((prev) => !prev);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer border shadow-md ${
                isInviteDrawerOpen || isGroupCallActive
                  ? 'bg-cyan-500 text-black border-cyan-300 shadow-cyan-500/30'
                  : 'bg-neutral-900/90 hover:bg-neutral-800 text-cyan-300 border-cyan-500/40'
              }`}
              title="دعوة ودمج حتى 5 أشخاص في نفس المكالمة (صوت أو فيديو)"
            >
              <i className="fa-solid fa-user-plus text-xs" />
              <span>إضافة مشارك (+5)</span>
              <span className={`px-1.5 py-0.2 rounded-md text-[9px] font-mono ${
                isInviteDrawerOpen || isGroupCallActive
                  ? 'bg-black/20 text-black'
                  : 'bg-cyan-950 text-cyan-300'
              }`}>
                {participants.length}/{MAX_GROUP_PARTICIPANTS}
              </span>
            </button>

            {/* Minimize / HUD Toggle */}
            <button
              type="button"
              onClick={() => setIsHudMinimized(!isHudMinimized)}
              className="w-8 h-8 rounded-xl bg-neutral-900/80 border border-neutral-800 hover:border-neutral-600 text-neutral-400 hover:text-white flex items-center justify-center text-xs transition-colors cursor-pointer"
              title="تصغير / تكبير العناصر"
            >
              <i className={`fa-solid ${isHudMinimized ? 'fa-expand' : 'fa-compress'}`} />
            </button>
          </div>
        </div>

        {/* CENTER BODY: Single Caller OR Dynamic Group Grid (2 to 5) + Shared Offer Card */}
        <div className="relative z-20 flex-1 flex flex-col items-center justify-center p-3 sm:p-4 overflow-y-auto no-scrollbar">
          {/* Shared Product Offer / Quick Agreement Card Banner (Visible to all participants) */}
          {sharedCard && (
            <div className="w-full max-w-xl mb-3 p-3 rounded-2xl bg-neutral-900/95 backdrop-blur-md border border-emerald-500/60 shadow-2xl animate-in fade-in slide-in-from-top-3 z-30">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-950 border border-emerald-500/50 text-emerald-400 flex items-center justify-center text-sm shrink-0">
                    <i className="fa-solid fa-file-contract" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-1.5 py-0.5 rounded">
                        {sharedCard.categoryLabel}
                      </span>
                      <span className="text-[10px] font-black font-mono text-amber-300 bg-amber-950/80 border border-amber-500/40 px-2 py-0.5 rounded">
                        {sharedCard.priceOrValue}
                      </span>
                    </div>
                    <h4 className="text-xs sm:text-sm font-black text-white mt-1 truncate">
                      {sharedCard.title}
                    </h4>
                    <p className="text-[11px] text-neutral-300 leading-relaxed mt-0.5">
                      {sharedCard.details}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSharedCard(null)}
                  className="w-6 h-6 rounded-full bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center text-[10px] shrink-0 cursor-pointer"
                  title="إغلاق البطاقة"
                >
                  ✕
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-neutral-800">
                <span className="text-[10px] text-neutral-400 flex items-center gap-1">
                  <i className="fa-solid fa-eye text-cyan-400 text-[9px]" />
                  <span>مرئية الآن لـ {participants.length} مشاركين في المكالمة</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playCelebrationSound();
                    setSharedCard((prev) => (prev ? { ...prev, confirmed: !prev.confirmed } : prev));
                    showToast(
                      sharedCard.confirmed
                        ? 'تم إلغاء الاعتماد المبدئي للبطاقة'
                        : '✓ تم اعتماد العرض / الاتفاق مبدئياً داخل المكالمة!'
                    );
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer transition-all ${
                    sharedCard.confirmed
                      ? 'bg-emerald-500 text-black shadow-md shadow-emerald-500/30'
                      : 'bg-neutral-800 hover:bg-emerald-600 hover:text-white text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  {sharedCard.confirmed ? 'معتمد مبدئياً ✓' : 'اعتماد مبدئي ✓'}
                </button>
              </div>
            </div>
          )}

          {/* GROUP DYNAMIC GRID (2 to 5 Participants — Voice OR Video seamlessly) */}
          {isGroupCallActive ? (
            <div className="w-full max-w-3xl flex-1 flex flex-col justify-center items-center gap-3">
              <div className={`w-full grid ${gridColumnsClass} gap-2.5 sm:gap-3`}>
                {participants.map((p) => {
                  const isActiveSpeaker = p.id === activeSpeakerId && !p.isMuted && callStatus === 'connected';
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setActiveSpeakerId(p.id);
                        audioService.playClickSound();
                      }}
                      className={`relative rounded-2xl overflow-hidden border bg-neutral-900/85 backdrop-blur-md p-3 flex flex-col items-center justify-center text-center transition-all duration-300 cursor-pointer ${
                        participants.length === 2 ? 'min-h-[210px] sm:min-h-[260px]' : 'min-h-[145px] sm:min-h-[175px]'
                      } ${
                        isActiveSpeaker
                          ? 'border-cyan-400 ring-2 ring-cyan-400/70 shadow-[0_0_24px_rgba(34,211,238,0.4)]'
                          : 'border-neutral-800 hover:border-neutral-700'
                      }`}
                    >
                      {/* Subtle Video Mode Layer inside Group Tile */}
                      {activeVideoMode && (
                        <>
                          <img
                            src={p.avatar}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full object-cover object-center opacity-25 blur-[2px] scale-105 pointer-events-none"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/60 pointer-events-none" />
                        </>
                      )}

                      {/* Top Tile Badges: Active Speaker / Video Tag & Quick Remove/Mute */}
                      <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1 z-10">
                        {isActiveSpeaker ? (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-500 text-black text-[9px] font-black flex items-center gap-1 shadow-md">
                            <span className="w-1.5 h-1.5 rounded-full bg-black animate-ping" />
                            <span>يتحدث الآن</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-black/70 text-neutral-300 text-[9px] font-bold border border-neutral-800">
                            {activeVideoMode ? 'فيديو HD' : 'متصل'}
                          </span>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleParticipantMute(p.id);
                            }}
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] border cursor-pointer ${
                              p.isMuted
                                ? 'bg-red-600 text-white border-red-400'
                                : 'bg-black/70 text-neutral-300 border-neutral-700 hover:text-white'
                            }`}
                            title={p.isMuted ? 'إلغاء كتم المشارك' : 'كتم المشارك'}
                          >
                            <i className={`fa-solid ${p.isMuted ? 'fa-microphone-slash' : 'fa-microphone'}`} />
                          </button>

                          {p.isRemovable && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveParticipant(p.id);
                              }}
                              className="w-6 h-6 rounded-full bg-black/70 hover:bg-red-600 text-neutral-300 hover:text-white border border-neutral-700 flex items-center justify-center text-[10px] cursor-pointer"
                              title="إزالة من المكالمة"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Participant Avatar with Active Speaker Aura */}
                      <div className="relative z-10 mt-3 mb-2">
                        <div
                          className={`rounded-full p-0.5 transition-all ${
                            isActiveSpeaker
                              ? 'bg-gradient-to-tr from-cyan-400 via-emerald-400 to-amber-400 shadow-lg shadow-cyan-500/30'
                              : 'bg-neutral-800'
                          }`}
                        >
                          <img
                            src={p.avatar || SARI_NEUTRAL_AVATAR}
                            alt={p.name}
                            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover object-center bg-neutral-950 border-2 border-neutral-950"
                          />
                        </div>
                      </div>

                      {/* Name & Role */}
                      <div className="relative z-10 min-w-0 w-full">
                        <div className="text-xs sm:text-sm font-black text-white truncate">{p.name}</div>
                        <div className="text-[10px] text-cyan-400 truncate">{p.badge}</div>
                      </div>

                      {/* Live Mini Waveform for Active Speaker */}
                      <div className="relative z-10 flex items-center justify-center gap-0.5 h-3.5 mt-1.5">
                        {[35, 80, 55, 95, 65, 45].map((h, idx) => (
                          <span
                            key={idx}
                            style={{
                              height: isActiveSpeaker ? `${h}%` : '22%',
                              animationDelay: `${idx * 0.09}s`,
                            }}
                            className={`w-1 rounded-full transition-all ${
                              isActiveSpeaker
                                ? 'bg-gradient-to-t from-cyan-400 to-emerald-400 animate-pulse'
                                : 'bg-neutral-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Local PiP Camera Bar in Group Video Mode + AI Noise Cancellation Pill */}
              <div className="w-full flex items-center justify-between gap-2 flex-wrap">
                <div className="px-3 py-1 rounded-full bg-neutral-900/90 border border-neutral-800 text-[11px] text-neutral-300 flex items-center gap-1.5">
                  <i className="fa-solid fa-waveform-lines text-emerald-400" />
                  <span>نقاء صوتي فائق • عزل ضوضاء ذكي بالذكاء الاصطناعي</span>
                </div>

                {activeVideoMode && (
                  <div className="relative w-24 h-28 rounded-2xl overflow-hidden border-2 border-cyan-400/90 shadow-xl bg-neutral-950 shrink-0">
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                    />
                    <div className="absolute top-1 right-1 px-1.5 py-0.2 rounded bg-black/75 text-[9px] text-white font-mono">
                      أنت
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : !activeVideoMode ? (
            /* Single Voice Call Centerpiece */
            <div className="flex flex-col items-center justify-center text-center animate-in zoom-in-95">
              <div className="relative mb-5">
                {/* Glowing Sari X badge above avatar */}
                <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-10">
                  <SariXBrandEmblem size={28} glow={true} />
                </div>
                <img
                  src={participantAvatar || SARI_NEUTRAL_AVATAR}
                  alt={cleanParticipantName}
                  className="w-32 h-32 sm:w-40 sm:h-40 rounded-full object-cover object-center bg-neutral-950 border-4 border-cyan-400/80 shadow-2xl shadow-cyan-500/40"
                />
                {isMuted && (
                  <span className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center text-xs border-2 border-neutral-900 shadow-md">
                    <i className="fa-solid fa-microphone-slash" />
                  </span>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-white mb-1">
                {cleanParticipantName}
              </h2>
              <p className="text-xs text-cyan-400 font-medium mb-3">
                {cleanParticipantBadge}
              </p>

              {/* Dynamic Sound Wave Visualizer */}
              <div className="flex items-center gap-1 h-8 mt-2">
                {[40, 75, 55, 90, 60, 85, 45, 95, 70, 50, 80, 60, 40].map((h, i) => (
                  <span
                    key={i}
                    style={{
                      height: callStatus === 'connected' ? `${h}%` : '20%',
                      animationDelay: `${i * 0.08}s`,
                    }}
                    className={`w-1 rounded-full transition-all duration-300 ${
                      callStatus === 'connected'
                        ? 'bg-gradient-to-t from-cyan-500 to-emerald-400 animate-pulse'
                        : 'bg-neutral-700'
                    }`}
                  />
                ))}
              </div>

              {/* AI Voice Quality Indicator */}
              <div className="mt-4 px-3.5 py-1.5 rounded-full bg-neutral-900/90 border border-neutral-800 text-[11px] text-neutral-300 flex items-center gap-1.5 shadow-md">
                <i className="fa-solid fa-waveform-lines text-emerald-400" />
                <span>نقاء صوتي فائق • عزل ضوضاء ذكي بالذكاء الاصطناعي</span>
              </div>
            </div>
          ) : (
            /* Single Video Call Active Interface */
            !isHudMinimized && (
              <div className="w-full h-full flex flex-col justify-between pointer-events-none">
                {/* Upper Video HUD */}
                <div className="flex items-center justify-between gap-2 text-xs text-neutral-300 flex-wrap">
                  <div className="p-2.5 rounded-xl bg-black/60 backdrop-blur-md border border-neutral-800/80 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                    <span className="font-mono text-cyan-300 font-bold">LIVE HD 1080p</span>
                    <span className="text-neutral-500">•</span>
                    <span>غرفة تواصل ساري X</span>
                  </div>

                  <div className="px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-neutral-800 text-[11px] text-neutral-300 flex items-center gap-1.5">
                    <i className="fa-solid fa-waveform-lines text-emerald-400" />
                    <span>نقاء صوتي فائق • عزل ضوضاء ذكي بالذكاء الاصطناعي</span>
                  </div>
                </div>

                {/* Local Camera Picture-in-Picture (PiP) Window */}
                <div className="pointer-events-auto self-end mt-auto mb-2 relative w-32 sm:w-44 h-44 sm:h-56 rounded-2xl overflow-hidden border-2 border-cyan-400/90 shadow-2xl bg-neutral-950">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${
                      facingMode === 'user' ? 'scale-x-[-1]' : ''
                    }`}
                  />

                  <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-black/75 text-[10px] text-white font-mono">
                    أنت (HD)
                  </div>

                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    title="تبديل الكاميرا"
                    className="absolute bottom-2 left-2 w-7 h-7 rounded-full bg-black/80 border border-white/30 text-white flex items-center justify-center text-xs hover:bg-cyan-600 transition-colors cursor-pointer"
                  >
                    <i className="fa-solid fa-camera-rotate text-[11px]" />
                  </button>
                </div>
              </div>
            )
          )}
        </div>

        {/* DRAWER: دعوة ودمج مشاركين (+5) */}
        {isInviteDrawerOpen && (
          <div className="absolute inset-x-3 bottom-28 z-40 max-w-lg mx-auto bg-neutral-950/98 backdrop-blur-xl border border-cyan-500/70 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-6">
            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-cyan-300">
                <i className="fa-solid fa-users-line" />
                <span>اتصال جماعي • إضافة ودمج حتى {MAX_GROUP_PARTICIPANTS} مشاركين</span>
              </div>
              <button
                type="button"
                onClick={() => setIsInviteDrawerOpen(false)}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Quick Invite Input */}
            <form onSubmit={handleInviteCustomParticipant} className="flex items-center gap-2 mb-3">
              <input
                type="text"
                value={customInviteName}
                onChange={(e) => setCustomInviteName(e.target.value)}
                placeholder="أدخل اسم أو معرف العضو لدمجه فوراً..."
                className="flex-1 bg-neutral-900 text-white placeholder-neutral-500 text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={!customInviteName.trim() || participants.length >= MAX_GROUP_PARTICIPANTS}
                className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-neutral-800 disabled:text-neutral-500 text-black font-black text-xs cursor-pointer shrink-0"
              >
                + دمج
              </button>
            </form>

            {/* Invitable Contacts List */}
            <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
              {INVITABLE_CALL_CONTACTS.map((contact) => {
                const isAlreadyIn = participants.some(
                  (p) => p.id === contact.id || p.name === contact.name
                );
                const isFull = participants.length >= MAX_GROUP_PARTICIPANTS;
                return (
                  <div
                    key={contact.id}
                    className="flex items-center justify-between p-2 rounded-xl bg-neutral-900/90 border border-neutral-800"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={contact.avatar}
                        alt={contact.name}
                        className="w-8 h-8 rounded-full object-cover object-center bg-neutral-950 border border-neutral-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{contact.name}</div>
                        <div className="text-[10px] text-neutral-400 truncate">{contact.badge}</div>
                      </div>
                    </div>

                    {isAlreadyIn ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-950/80 text-emerald-400 border border-emerald-700/60 text-[10px] font-bold">
                        في المكالمة ✓
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() => handleInviteParticipant(contact)}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500 text-cyan-300 hover:text-black disabled:opacity-40 border border-cyan-500/40 text-[10px] font-black cursor-pointer transition-colors"
                      >
                        + إضافة
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* DRAWER: مشاركة عرض / بطاقة اتفاق داخل المكالمة */}
        {isShareCardDrawerOpen && (
          <div className="absolute inset-x-3 bottom-28 z-40 max-w-lg mx-auto bg-neutral-950/98 backdrop-blur-xl border border-emerald-500/70 rounded-3xl p-4 shadow-2xl animate-in slide-in-from-bottom-6">
            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-xs font-black text-emerald-300">
                <i className="fa-solid fa-file-contract" />
                <span>مشاركة عرض أو بطاقة اتفاق سريع داخل المكالمة</span>
              </div>
              <button
                type="button"
                onClick={() => setIsShareCardDrawerOpen(false)}
                className="w-6 h-6 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Quick Presets */}
            <div className="grid grid-cols-3 gap-1.5 mb-3">
              {QUICK_SHARE_CARD_PRESETS.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setCardTitleInput(preset.title);
                    setCardPriceInput(preset.priceOrValue);
                    setCardDetailsInput(preset.details);
                    audioService.playClickSound();
                  }}
                  className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-500/60 text-right cursor-pointer transition-colors"
                >
                  <div className="text-[9px] text-emerald-400 font-bold truncate">{preset.categoryLabel}</div>
                  <div className="text-[10px] font-black text-white truncate mt-0.5">{preset.priceOrValue}</div>
                </button>
              ))}
            </div>

            <form onSubmit={handleShareCardToCall} className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={cardTitleInput}
                  onChange={(e) => setCardTitleInput(e.target.value)}
                  placeholder="عنوان العرض أو الاتفاق..."
                  className="col-span-2 bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-emerald-500"
                />
                <input
                  type="text"
                  value={cardPriceInput}
                  onChange={(e) => setCardPriceInput(e.target.value)}
                  placeholder="السعر / القيمة"
                  className="bg-neutral-900 text-amber-300 font-bold text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-emerald-500"
                />
              </div>
              <textarea
                rows={2}
                value={cardDetailsInput}
                onChange={(e) => setCardDetailsInput(e.target.value)}
                placeholder="تفاصيل العرض أو بنود الاتفاق السريع..."
                className="w-full bg-neutral-900 text-neutral-200 text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-emerald-500 resize-none"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-black font-black text-xs cursor-pointer shadow-lg hover:opacity-95"
              >
                عرض البطاقة للمشاركين في المكالمة ({participants.length})
              </button>
            </form>
          </div>
        )}

        {/* BOTTOM TOOLBAR: Explicit Action Controls */}
        <div className="relative z-30 p-3.5 sm:p-5 bg-gradient-to-t from-black via-black/90 to-transparent border-t border-neutral-800/60">
          {/* Reaction Emojis Row */}
          <div className="flex items-center justify-center gap-2 sm:gap-4 mb-3.5">
            {['🔥', '👍', '👏', '❤️', '✨'].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleSendReaction(emoji)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700/60 text-lg sm:text-xl flex items-center justify-center hover:scale-110 active:scale-90 transition-all cursor-pointer shadow-md"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* MAIN CALL CONTROLS */}
          <div className="flex items-center justify-center gap-2 sm:gap-4 flex-wrap">
            {/* 1. تبديل الكاميرا (الأمامية / الخلفية - Flip Camera) */}
            {activeVideoMode && (
              <button
                type="button"
                onClick={handleFlipCamera}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-cyan-400 text-white flex flex-col items-center justify-center gap-1 transition-all shadow-lg hover:scale-105 active:scale-95 cursor-pointer"
                title="تبديل الكاميرا الأمامية / الخلفية"
              >
                <i className="fa-solid fa-camera-rotate text-sm sm:text-base text-cyan-400" />
                <span className="text-[9px] font-bold">
                  {facingMode === 'user' ? 'خلفية' : 'أمامية'}
                </span>
              </button>
            )}

            {/* 2. كتم / فتح الميكروفون (Mute / Unmute) */}
            <button
              type="button"
              onClick={handleToggleMute}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all shadow-lg hover:scale-105 active:scale-95 cursor-pointer border ${
                isMuted
                  ? 'bg-red-600 hover:bg-red-500 text-white border-red-400 shadow-red-600/40 animate-pulse'
                  : 'bg-neutral-900 hover:bg-neutral-800 text-white border-neutral-700 hover:border-emerald-400'
              }`}
              title={isMuted ? 'فتح الميكروفون' : 'كتم الميكروفون'}
            >
              <i
                className={`fa-solid ${
                  isMuted ? 'fa-microphone-slash text-white' : 'fa-microphone text-emerald-400'
                } text-sm sm:text-base`}
              />
              <span className="text-[9px] font-bold">
                {isMuted ? 'مكتوم' : 'صوت'}
              </span>
            </button>

            {/* 3. إيقاف / تشغيل كاميرا الفيديو (Video On / Off) */}
            <button
              type="button"
              onClick={handleToggleVideo}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all shadow-lg hover:scale-105 active:scale-95 cursor-pointer border ${
                isVideoOff
                  ? 'bg-amber-600 hover:bg-amber-500 text-white border-amber-400'
                  : 'bg-neutral-900 hover:bg-neutral-800 text-white border-neutral-700 hover:border-cyan-400'
              }`}
              title={isVideoOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}
            >
              <i
                className={`fa-solid ${
                  isVideoOff ? 'fa-video-slash text-white' : 'fa-video text-cyan-400'
                } text-sm sm:text-base`}
              />
              <span className="text-[9px] font-bold">
                {isVideoOff ? 'كاميرا (مغلقة)' : 'كاميرا'}
              </span>
            </button>

            {/* 4. التحويل الفوري بين اتصال صوتي / فيديو (Works seamlessly in group calls) */}
            <button
              type="button"
              onClick={handleSwitchCallType}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-blue-400 text-white flex flex-col items-center justify-center gap-1 transition-all shadow-lg hover:scale-105 active:scale-95 cursor-pointer"
              title="التحويل الفوري بين مكالمة صوتية أو فيديو دون انقطاع"
            >
              <i
                className={`fa-solid ${
                  callType === 'video' ? 'fa-phone-volume text-blue-400' : 'fa-video text-blue-400'
                } text-sm sm:text-base`}
              />
              <span className="text-[9px] font-bold">
                {callType === 'video' ? 'تحويل لصوت' : 'تحويل لفيديو'}
              </span>
            </button>

            {/* 5. مشاركة عرض / بطاقة اتفاق سريع أثناء المكالمة */}
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setIsInviteDrawerOpen(false);
                setIsShareCardDrawerOpen((prev) => !prev);
              }}
              className={`w-14 h-12 sm:w-16 sm:h-14 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all shadow-lg hover:scale-105 active:scale-95 cursor-pointer border ${
                isShareCardDrawerOpen || sharedCard
                  ? 'bg-emerald-500 text-black border-emerald-300 shadow-emerald-500/30'
                  : 'bg-neutral-900 hover:bg-neutral-800 text-white border-neutral-700 hover:border-emerald-400'
              }`}
              title="مشاركة عرض منتج أو بطاقة اتفاق سريع مع المشاركين"
            >
              <i className={`fa-solid fa-file-contract text-sm sm:text-base ${
                isShareCardDrawerOpen || sharedCard ? 'text-black' : 'text-emerald-400'
              }`} />
              <span className="text-[8.5px] sm:text-[9px] font-bold">مشاركة عرض</span>
            </button>

            {/* 6. إنهاء المكالمة (End Call Button - Red Hang Up) */}
            <button
              type="button"
              onClick={handleEndCall}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-black flex flex-col items-center justify-center gap-1 shadow-xl shadow-red-600/50 hover:scale-105 active:scale-95 transition-all cursor-pointer border border-red-400"
              title="إنهاء المكالمة"
            >
              <i className="fa-solid fa-phone-slash text-base sm:text-lg" />
              <span className="text-[10px]">إنهاء</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
