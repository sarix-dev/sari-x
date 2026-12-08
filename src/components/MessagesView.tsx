import React, { useEffect, useRef, useState } from 'react';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { CAR_STICKERS, FULL_EMOJI_LIST } from '../data/stickersData.ts';
import { CallModal } from './CallModal.tsx';
import { audioService } from '../services/audioService.ts';
import { SARI_NEUTRAL_AVATAR } from '../utils/avatarUtils.ts';
import { VideoPost } from '../types.ts';
import { SARI_LIVE_NOTIFICATION_EVENT, SariPushPayload } from '../services/pushNotificationService.ts';

type InboxFilter = 'all' | 'requests' | 'unread' | 'starred';
type NotificationCategoryFilter = 'all' | 'like' | 'follow' | 'comment';

export interface NotificationProfileTarget {
  name: string;
  handle: string;
  avatar: string;
  bio?: string;
  badgeText?: string;
  verified?: boolean;
}

interface NotificationReply {
  id: string;
  text: string;
  time: string;
}

interface NotificationItem {
  id: string;
  type: 'like' | 'follow' | 'comment' | 'system';
  user: string;
  handle: string;
  avatar: string;
  userBadge: string;
  userBio: string;
  action: string;
  commentText?: string;
  targetType?: 'video' | 'profile';
  targetId?: string;
  targetTitle?: string;
  isFollowingBack?: boolean;
  replies?: NotificationReply[];
  time: string;
  icon: string;
  unread: boolean;
}

interface MessagesViewProps {
  videos?: VideoPost[];
  onOpenUserProfile?: (user: NotificationProfileTarget) => void;
  onOpenPost?: (videoId?: string) => void;
}

interface ChatReplyRef {
  id: string;
  sender: string;
  text: string;
}

interface ChatMessage {
  id: string;
  from: 'me' | 'them';
  text: string;
  isSticker?: boolean;
  time?: string;
  replyTo?: ChatReplyRef;
}

interface ChatThread {
  id: string;
  sender: string;
  avatar: string;
  lastMessage: string;
  time: string;
  unread: number;
  badge: string;
  isGroup?: boolean;
  membersCount?: number;
  isBlocked?: boolean;
  isRequest?: boolean;
  isStarred?: boolean;
  history: ChatMessage[];
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  videos = [],
  onOpenUserProfile,
  onOpenPost,
}) => {
  const [activeTab, setActiveTab] = useState<'chats' | 'notifications'>('chats');
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all');
  const [notifFilter, setNotifFilter] = useState<NotificationCategoryFilter>('all');
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [showStickersDrawer, setShowStickersDrawer] = useState<'none' | 'emojis' | 'stickers'>('none');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [replyingToMessage, setReplyingToMessage] = useState<ChatReplyRef | null>(null);
  const [activeNotifReplyId, setActiveNotifReplyId] = useState<string | null>(null);
  const [notifReplyInput, setNotifReplyInput] = useState('');
  const [selectedNotificationId, setSelectedNotificationId] = useState<string | null>(null);
  const [showInteractionPreview, setShowInteractionPreview] = useState(false);
  const [swipeState, setSwipeState] = useState<{ msgId: string; offsetX: number } | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const swipeGestureRef = useRef<{
    msgId: string;
    startX: number;
    startY: number;
    horizontalLocked: boolean;
  } | null>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);

  // Active Call Modal State
  const [activeCall, setActiveCall] = useState<{
    isOpen: boolean;
    callType: 'video' | 'voice';
    participantName: string;
    participantAvatar: string;
    participantBadge?: string;
    isGroup?: boolean;
    membersCount?: number;
  }>({
    isOpen: false,
    callType: 'video',
    participantName: '',
    participantAvatar: '',
  });

  const handleStartCall = (type: 'video' | 'voice', targetChat?: ChatThread) => {
    const chat = targetChat || messagesData.find((c) => c.id === activeChat);
    if (!chat) return;

    if (chat.isBlocked) {
      showToast('⚠️ لا يمكن إجراء مكالمة مع مستخدم محظور');
      return;
    }

    setActiveCall({
      isOpen: true,
      callType: type,
      participantName: chat.sender,
      participantAvatar: chat.avatar,
      participantBadge: chat.badge,
      isGroup: chat.isGroup,
      membersCount: chat.membersCount,
    });
  };

  // New Group Modal
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupBadge, setGroupBadge] = useState('AMG Club');
  const [selectedMembers, setSelectedMembers] = useState<string[]>(['ساري العتيبي', 'فهد الشمري']);

  // New Direct Message Modal
  const [isNewDmOpen, setIsNewDmOpen] = useState(false);
  const [dmSearchQuery, setDmSearchQuery] = useState('');

  const [messagesData, setMessagesData] = useState<ChatThread[]>([
    {
      id: 'm1',
      sender: 'غرفة تواصل ساري X',
      avatar: SARI_NEUTRAL_AVATAR,
      lastMessage: 'مرحباً بكم في غرفة تواصل ساري X — نقاشات وعروض مباشرة! ✨',
      time: '14:20',
      unread: 2,
      badge: 'غرفة تواصل',
      isGroup: true,
      membersCount: 48,
      isStarred: true,
      history: [
        { id: 'm1-1', from: 'them', time: '14:12', text: 'أهلاً بكم في غرفة تواصل ساري X، الغرفة جاهزة لاستقبال المداخلات والعروض المباشرة ✨' },
        { id: 'm1-2', from: 'me', time: '14:16', text: 'حياكم الله جميعاً، جاهزون للاتصال والنقاش المباشر 👍' },
        { id: 'm1-3', from: 'them', time: '14:20', text: 'مرحباً بكم في غرفة تواصل ساري X — نقاشات وعروض مباشرة! ✨' },
      ],
    },
    {
      id: 'm2',
      sender: 'وكالة الجفالي للسيارات',
      avatar: SARI_NEUTRAL_AVATAR,
      lastMessage: 'وصلت دفعة مايباخ S680 حصرية بألوان Night Edition 💎',
      time: 'أمس',
      unread: 0,
      badge: 'Dealer VIP',
      isStarred: true,
      history: [
        { id: 'm2-1', from: 'them', time: 'أمس 18:05', text: 'مرحباً ساري، بصفتك عميل VIP نود دعوتك لمعاينة خاصة.' },
        { id: 'm2-2', from: 'them', time: 'أمس 18:06', text: 'وصلت دفعة مايباخ S680 حصرية بألوان Night Edition 💎' },
      ],
    },
    {
      id: 'm3',
      sender: 'عاشق الوحوش (@Car_Lover_X)',
      avatar: SARI_NEUTRAL_AVATAR,
      lastMessage: 'تصويرك للجي كلاس فوق قمة الطعس خورافي يا وحش!',
      time: 'السبت',
      unread: 1,
      badge: 'Creator',
      isStarred: false,
      history: [
        { id: 'm3-1', from: 'them', time: 'السبت 21:40', text: 'تصويرك للجي كلاس فوق قمة الطعس خورافي يا وحش!' },
      ],
    },
    {
      id: 'm4',
      sender: 'توربو الرياض (@Riyadh_Turbo_99)',
      avatar: SARI_NEUTRAL_AVATAR,
      lastMessage: 'السلام عليكم كابتن ساري، نود التنسيق لتصوير GT3 RS في الحلبة! 🏁',
      time: 'منذ ساعة',
      unread: 1,
      badge: 'طلب مراسلة',
      isRequest: true,
      isStarred: false,
      history: [
        {
          id: 'm4-1',
          from: 'them',
          time: 'منذ ساعة',
          text: 'السلام عليكم كابتن ساري، نود التنسيق لتصوير مراجعة حصرية لسيارة Porsche GT3 RS في الحلبة! 🏁',
        },
      ],
    },
    {
      id: 'm5',
      sender: 'شركة بورش السعودية - VIP',
      avatar: SARI_NEUTRAL_AVATAR,
      lastMessage: 'دعوة حصرية لحضور إطلاق بورش باناميرا تيربو الجديدة في الرياض.',
      time: 'منذ 3 ساعات',
      unread: 1,
      badge: 'طلب مراسلة',
      isRequest: true,
      isStarred: false,
      history: [
        {
          id: 'm5-1',
          from: 'them',
          time: 'منذ 3 ساعات',
          text: 'دعوة حصرية لحضور إطلاق بورش باناميرا تيربو الجديدة في الرياض. يسعدنا تأكيد حضورك.',
        },
      ],
    },
  ]);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'n1',
      type: 'like',
      user: 'فهد الشمري',
      handle: 'Fahad_SariX',
      avatar: SARI_NEUTRAL_AVATAR,
      userBadge: 'صانع محتوى موثق',
      userBio: 'شغوف بالمحتوى الإبداعي وتغطيات الأداء والتسوق المباشر في ساري X.',
      action: 'أعجب بفيديو استعراض الأداء',
      targetType: 'video',
      targetId: 'sari-v1',
      targetTitle: 'فيديو استعراض الأداء — تغطية تفاعلية',
      time: 'منذ 15 دقيقة',
      icon: 'fa-heart text-red-500',
      unread: true,
    },
    {
      id: 'n2',
      type: 'follow',
      user: 'عاشق الوحوش',
      handle: 'Creator_X',
      avatar: SARI_NEUTRAL_AVATAR,
      userBadge: 'مبدع محتوى VIP',
      userBio: 'مشارك نشط في مجتمع ساري X ومحتوى التحديات والعروض.',
      action: 'بدأ بمتابعة حسابك',
      isFollowingBack: false,
      time: 'منذ ساعتين',
      icon: 'fa-user-plus text-cyan-400',
      unread: true,
    },
    {
      id: 'n3',
      type: 'comment',
      user: 'سلطان القحطاني',
      handle: 'Sultan_VIP',
      avatar: SARI_NEUTRAL_AVATAR,
      userBadge: 'عضو النخبة VIP',
      userBio: 'عضو ومستثمر في متاجر ومنشورات منصة ساري X.',
      action: 'علق: تصميم المنصة والمحتوى الاحترافي يفتح النفس ✨',
      commentText: 'تصميم المنصة والمحتوى الاحترافي يفتح النفس ✨',
      targetType: 'video',
      targetId: 'sari-v1',
      targetTitle: 'فيديو استعراض الأداء — تغطية تفاعلية',
      replies: [],
      time: 'منذ 3 ساعات',
      icon: 'fa-comment text-sky-400',
      unread: false,
    },
    {
      id: 'n4',
      type: 'like',
      user: 'نواف الدوسري',
      handle: 'Nawaf_Store',
      avatar: SARI_NEUTRAL_AVATAR,
      userBadge: 'متجر موثق',
      userBio: 'متجر مستقل للعروض الحصرية والمنتجات الذكية عبر ساري X.',
      action: 'أعجب بمنشورك في السوق المفتوح',
      targetType: 'video',
      targetId: 'sari-v2',
      targetTitle: 'منشور السوق المفتوح — عروض التميز',
      time: 'منذ 5 ساعات',
      icon: 'fa-heart text-red-500',
      unread: false,
    },
    {
      id: 'n5',
      type: 'follow',
      user: 'ريم الحربي',
      handle: 'Reem_SariX',
      avatar: SARI_NEUTRAL_AVATAR,
      userBadge: 'صانعة محتوى',
      userBio: 'مهتمة بالتجارة الإلكترونية والتصوير الإبداعي في ساري X.',
      action: 'بدأت بمتابعة حسابك',
      isFollowingBack: true,
      time: 'منذ 8 ساعات',
      icon: 'fa-user-plus text-cyan-400',
      unread: false,
    },
    {
      id: 'n6',
      type: 'system',
      user: 'إدارة ساري X',
      handle: 'Sari_Official',
      avatar: SARI_NEUTRAL_AVATAR,
      userBadge: 'الإدارة الرسمية',
      userBio: 'الحساب الرسمي لإدارة وإشعارات منصة ساري X الشاملة.',
      action: 'حصل مقطعك الأخير على تريند الإكسبلور #1 في السعودية 🏆',
      targetType: 'video',
      targetId: 'sari-v1',
      targetTitle: 'فيديو استعراض الأداء — تغطية تفاعلية',
      time: 'منذ يوم',
      icon: 'fa-trophy text-amber-400',
      unread: false,
    },
  ]);

  useEffect(() => {
    const handleLiveNotification = (event: Event) => {
      const payload = (event as CustomEvent<SariPushPayload>).detail;
      if (!payload) return;
      const notifId = payload.id || `live-${payload.createdAt || Date.now()}`;
      const matchedVideo = videos.find((v) => v.id === payload.videoId);
      const nextItem: NotificationItem = {
        id: notifId,
        type: payload.interactionType,
        user: payload.actorName || 'مستخدم ساري X',
        handle: payload.actorHandle || 'SariX_User',
        avatar: SARI_NEUTRAL_AVATAR,
        userBadge: 'تفاعل مباشر',
        userBio: 'عضو متفاعل في منصة ساري X.',
        action:
          payload.interactionType === 'like'
            ? `أعجب بفيديوك${matchedVideo ? ` «${matchedVideo.postTitle || matchedVideo.carSpecs.model}»` : ''}`
            : payload.commentText
            ? `علق: ${payload.commentText}`
            : `أضاف تعليقاً جديداً على فيديوك`,
        commentText: payload.commentText,
        targetType: 'video',
        targetId: payload.videoId,
        targetTitle: matchedVideo?.postTitle || matchedVideo?.carSpecs.model || 'مقطع على ساري X',
        replies: payload.interactionType === 'comment' ? [] : undefined,
        time: 'الآن',
        icon:
          payload.interactionType === 'like'
            ? 'fa-heart text-red-500'
            : 'fa-comment text-sky-400',
        unread: true,
      };
      setNotifications((prev) => {
        if (prev.some((n) => n.id === notifId)) return prev;
        return [nextItem, ...prev];
      });
    };

    window.addEventListener(SARI_LIVE_NOTIFICATION_EVENT, handleLiveNotification);
    return () => {
      window.removeEventListener(SARI_LIVE_NOTIFICATION_EVENT, handleLiveNotification);
    };
  }, [videos]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleMarkNotificationRead = (notifId: string) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === notifId ? { ...item, unread: false } : item))
    );
  };

  const handleOpenNotifUserProfile = (notif: NotificationItem) => {
    audioService.playClickSound();
    handleMarkNotificationRead(notif.id);
    if (onOpenUserProfile) {
      onOpenUserProfile({
        name: notif.user,
        handle: notif.handle,
        avatar: notif.avatar || SARI_NEUTRAL_AVATAR,
        bio: notif.userBio,
        badgeText: notif.userBadge,
        verified: true,
      });
    } else {
      showToast(`فتح الملف الشخصي لـ ${notif.user}`);
    }
  };

  const handleToggleFollowBack = (notifId: string) => {
    audioService.playClickSound();
    let targetName = '';
    let nextState = false;
    setNotifications((prev) =>
      prev.map((item) => {
        if (item.id !== notifId) return item;
        nextState = !item.isFollowingBack;
        targetName = item.user;
        return {
          ...item,
          unread: false,
          isFollowingBack: nextState,
        };
      })
    );
    showToast(
      nextState
        ? `✓ تم رد المتابعة إلى ${targetName}`
        : `تم إلغاء متابعة ${targetName}`
    );
  };

  const handleSubmitNotifReply = (notifId: string, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = notifReplyInput.trim();
    if (!trimmed) return;
    audioService.playClickSound();
    const reply: NotificationReply = {
      id: `nrep-${Date.now()}`,
      text: trimmed,
      time: 'الآن',
    };
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notifId
          ? {
              ...item,
              unread: false,
              replies: [...(item.replies || []), reply],
            }
          : item
      )
    );
    setNotifReplyInput('');
    setActiveNotifReplyId(null);
    showToast('✓ تم إرسال ردك على التعليق');
  };

  const handleOpenNotificationDetails = (notif: NotificationItem) => {
    audioService.playClickSound();
    handleMarkNotificationRead(notif.id);
    setShowInteractionPreview(false);
    setSelectedNotificationId(notif.id);
  };

  const handleMessageFromNotification = (notif: NotificationItem) => {
    audioService.playClickSound();
    const existing = messagesData.find(
      (m) => m.sender.includes(notif.user) || m.sender.includes(notif.handle)
    );
    setSelectedNotificationId(null);
    if (existing) {
      setActiveTab('chats');
      handleOpenChat(existing.id);
      return;
    }
    const newThread: ChatThread = {
      id: `dm-notif-${Date.now()}`,
      sender: `${notif.user} (@${notif.handle})`,
      avatar: notif.avatar || SARI_NEUTRAL_AVATAR,
      lastMessage: 'محادثة جديدة من الإشعارات...',
      time: 'الآن',
      unread: 0,
      badge: notif.userBadge,
      isGroup: false,
      history: [
        {
          id: `dm-init-${Date.now()}`,
          from: 'me',
          time: 'الآن',
          text: `مرحباً ${notif.user}، شكراً لتفاعلك في ساري X! ✨`,
        },
      ],
    };
    setMessagesData((prev) => [newThread, ...prev]);
    setActiveTab('chats');
    setActiveChat(newThread.id);
    showToast(`تم فتح محادثة مع ${notif.user}`);
  };

  const triggerReplyMode = (msg: ChatMessage, threadSender: string) => {
    audioService.playClickSound();
    setReplyingToMessage({
      id: msg.id,
      sender: msg.from === 'me' ? 'أنت' : threadSender,
      text: msg.text,
    });
    window.setTimeout(() => {
      chatInputRef.current?.focus();
    }, 20);
  };

  const handleOpenChat = (chatId: string) => {
    audioService.playClickSound();
    setActiveChat(chatId);
    setReplyingToMessage(null);
    setShowStickersDrawer('none');
    setMessagesData((prev) =>
      prev.map((c) => (c.id === chatId && !c.isRequest ? { ...c, unread: 0 } : c))
    );
  };

  const handleToggleStarThread = (chatId: string) => {
    audioService.playClickSound();
    setMessagesData((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        const nextStar = !c.isStarred;
        showToast(nextStar ? `تم تمييز "${c.sender}" بنجمة ⭐` : `تمت إزالة النجمة عن "${c.sender}"`);
        return { ...c, isStarred: nextStar };
      })
    );
  };

  const handleToggleUnreadThread = (chatId: string) => {
    audioService.playClickSound();
    setMessagesData((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        const nextUnread = c.unread > 0 ? 0 : 1;
        return { ...c, unread: nextUnread };
      })
    );
  };

  const handleAcceptRequest = (chatId: string) => {
    audioService.playClickSound();
    setMessagesData((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              isRequest: false,
              unread: 0,
              badge: c.badge === 'طلب مراسلة' ? 'Member' : c.badge,
            }
          : c
      )
    );
    showToast('تم قبول طلب المراسلة ونقله للمحادثات ✓');
  };

  const handleDeclineRequest = (chatId: string) => {
    audioService.playClickSound();
    setMessagesData((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChat === chatId) setActiveChat(null);
    showToast('تم تجاهل وحذف طلب المراسلة');
  };

  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || !activeChat) return;
    const trimmed = chatInput.trim();
    const nowTime = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });

    setMessagesData((prev) =>
      prev.map((chat) => {
        if (chat.id === activeChat) {
          return {
            ...chat,
            isRequest: false,
            unread: 0,
            lastMessage: trimmed,
            time: 'الآن',
            history: [
              ...chat.history,
              {
                id: `msg-${Date.now()}`,
                from: 'me',
                text: trimmed,
                time: nowTime,
                replyTo: replyingToMessage || undefined,
              },
            ],
          };
        }
        return chat;
      })
    );
    setChatInput('');
    setReplyingToMessage(null);
    setShowStickersDrawer('none');
  };

  const handleSendSticker = (stickerName: string) => {
    if (!activeChat) return;
    const stickerText = `[ملصق: ${stickerName}]`;
    const nowTime = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    setMessagesData((prev) =>
      prev.map((chat) => {
        if (chat.id === activeChat) {
          return {
            ...chat,
            isRequest: false,
            unread: 0,
            lastMessage: `أرسل ملصق: ${stickerName}`,
            time: 'الآن',
            history: [
              ...chat.history,
              {
                id: `stk-${Date.now()}`,
                from: 'me',
                text: stickerText,
                isSticker: true,
                time: nowTime,
                replyTo: replyingToMessage || undefined,
              },
            ],
          };
        }
        return chat;
      })
    );
    setReplyingToMessage(null);
    setShowStickersDrawer('none');
    showToast(`تم إرسال ملصق ${stickerName}`);
  };

  const handleAddEmojiToChat = (emoji: string) => {
    setChatInput((prev) => prev + emoji);
  };

  // Block User in Direct Message
  const handleToggleBlock = (chatId: string) => {
    setMessagesData((prev) =>
      prev.map((chat) => {
        if (chat.id === chatId) {
          const nextState = !chat.isBlocked;
          showToast(nextState ? `تم حظر ${chat.sender} بنجاح` : `تم إلغاء حظر ${chat.sender}`);
          return {
            ...chat,
            isBlocked: nextState,
          };
        }
        return chat;
      })
    );
  };

  // Create New Group
  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;

    const newGroup: ChatThread = {
      id: `group-${Date.now()}`,
      sender: groupName.trim(),
      avatar: '/src/assets/images/sari_g63_brabus_1794172520067.jpg',
      lastMessage: 'تم إنشاء المجموعة بنجاح. مرحباً بجميع الأعضاء! 🏎️',
      time: 'الآن',
      unread: 0,
      badge: groupBadge,
      isGroup: true,
      membersCount: selectedMembers.length + 1,
      history: [
        {
          id: `grp-init-${Date.now()}`,
          from: 'me',
          time: 'الآن',
          text: `أهلاً بالجميع في مجموعة ${groupName}! تم تدشين القروب لعشاق السيارات الفارهة. 🔥`,
        },
      ],
    };

    setMessagesData((prev) => [newGroup, ...prev]);
    setIsCreateGroupOpen(false);
    setGroupName('');
    setInboxFilter('all');
    setActiveChat(newGroup.id);
    showToast(`تم إنشاء مجموعة "${newGroup.sender}" بنجاح`);
  };

  // Start New DM
  const candidateUsers = [
    { name: 'فهد الشمري (AMG GT)', handle: 'Fahad_AMG', badge: 'VIP Racer' },
    { name: 'سلطان القحطاني', handle: 'Sultan_V8', badge: 'Tuning Specialist' },
    { name: 'نواف الدوسري', handle: 'Nawaf_Maybach', badge: 'VIP Member' },
    { name: 'كراج الرياض للتعديل', handle: 'Riyadh_Garage_Pro', badge: 'Verified Garage' },
  ];

  const handleStartDm = (candidate: typeof candidateUsers[0]) => {
    const existing = messagesData.find((m) => m.sender.includes(candidate.handle));
    if (existing) {
      handleOpenChat(existing.id);
      setIsNewDmOpen(false);
      return;
    }

    const newDm: ChatThread = {
      id: `dm-${Date.now()}`,
      sender: `${candidate.name} (@${candidate.handle})`,
      avatar: SARI_NEUTRAL_AVATAR,
      lastMessage: 'بدء محادثة خاصة جديدة...',
      time: 'الآن',
      unread: 0,
      badge: candidate.badge,
      isGroup: false,
      history: [
        {
          id: `dm-init-${Date.now()}`,
          from: 'me',
          time: 'الآن',
          text: `مرحباً ${candidate.name}، تشرفت بالتواصل معك عبر ساري X! 🏎️`,
        },
      ],
    };

    setMessagesData((prev) => [newDm, ...prev]);
    setIsNewDmOpen(false);
    setInboxFilter('all');
    setActiveChat(newDm.id);
    showToast(`تم بدء محادثة خاصة مع @${candidate.handle}`);
  };

  const filteredChats = messagesData.filter((chat) => {
    if (inboxFilter === 'requests') return Boolean(chat.isRequest);
    if (inboxFilter === 'unread') return chat.unread > 0;
    if (inboxFilter === 'starred') return Boolean(chat.isStarred);
    return true;
  });

  const filterCounts: Record<InboxFilter, number> = {
    all: messagesData.length,
    requests: messagesData.filter((c) => Boolean(c.isRequest)).length,
    unread: messagesData.filter((c) => c.unread > 0).length,
    starred: messagesData.filter((c) => Boolean(c.isStarred)).length,
  };

  const unreadNotifCount = notifications.filter((n) => n.unread).length;
  const notifCounts: Record<NotificationCategoryFilter, number> = {
    all: notifications.length,
    like: notifications.filter((n) => n.type === 'like').length,
    follow: notifications.filter((n) => n.type === 'follow').length,
    comment: notifications.filter((n) => n.type === 'comment').length,
  };
  const filteredNotifications =
    notifFilter === 'all'
      ? notifications
      : notifications.filter((n) => n.type === notifFilter);

  const selectedNotification =
    notifications.find((n) => n.id === selectedNotificationId) || null;
  const selectedNotifTargetVideo = selectedNotification?.targetId
    ? videos.find((v) => v.id === selectedNotification.targetId) || videos[0]
    : videos[0];

  const currentChatObj = messagesData.find((c) => c.id === activeChat);

  useEffect(() => {
    const onHardwareBack = (e: Event) => {
      if (e.defaultPrevented) return;
      if (activeCall.isOpen) {
        e.preventDefault();
        setActiveCall((prev) => ({ ...prev, isOpen: false }));
        return;
      }
      if (isCreateGroupOpen) {
        e.preventDefault();
        setIsCreateGroupOpen(false);
        return;
      }
      if (isNewDmOpen) {
        e.preventDefault();
        setIsNewDmOpen(false);
        return;
      }
      if (showInteractionPreview) {
        e.preventDefault();
        setShowInteractionPreview(false);
        return;
      }
      if (selectedNotificationId) {
        e.preventDefault();
        setSelectedNotificationId(null);
        return;
      }
      if (activeNotifReplyId) {
        e.preventDefault();
        setActiveNotifReplyId(null);
        return;
      }
      if (showStickersDrawer !== 'none') {
        e.preventDefault();
        setShowStickersDrawer('none');
        return;
      }
      if (activeChat) {
        e.preventDefault();
        setActiveChat(null);
        return;
      }
      if (activeTab !== 'chats') {
        e.preventDefault();
        setActiveTab('chats');
      }
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [
    activeCall.isOpen,
    isCreateGroupOpen,
    isNewDmOpen,
    showInteractionPreview,
    selectedNotificationId,
    activeNotifReplyId,
    showStickersDrawer,
    activeChat,
    activeTab,
  ]);

  return (
    <div className="w-full h-full bg-neutral-950 text-white overflow-hidden flex flex-col pb-20 relative">
      {/* Toast */}
      {toastMessage && (
        <div className="absolute top-14 left-4 right-4 z-50 p-2.5 bg-neutral-900/95 border border-cyan-500 rounded-xl text-center text-xs font-bold text-cyan-300 shadow-xl animate-in fade-in">
          {toastMessage}
        </div>
      )}

      {/* Header */}
      <div className="bg-neutral-950 border-b border-neutral-800 px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <SariXBrandEmblem size={22} />
          <div>
            <h2 className="text-sm font-black text-white">الرسائل والمجموعات</h2>
            <span className="text-[10px] text-cyan-400 font-medium">ساري X VIP Direct</span>
          </div>
        </div>

        {/* Action buttons: New Group & New DM */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setIsCreateGroupOpen(true)}
            title="إنشاء مجموعة VIP"
            className="px-2.5 py-1 rounded-xl bg-cyan-950/70 border border-cyan-800/80 hover:bg-cyan-900 text-cyan-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <i className="fa-solid fa-users-viewfinder text-[11px]" />
            <span>إنشاء مجموعة</span>
          </button>

          <button
            onClick={() => setIsNewDmOpen(true)}
            title="محادثة خاصة جديدة"
            className="w-8 h-8 rounded-xl bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center text-xs transition-colors cursor-pointer"
          >
            <i className="fa-solid fa-pen-to-square" />
          </button>
        </div>
      </div>

      {/* Tabs Switcher: Chats vs Notifications + Smart Inbox Filters */}
      {!activeChat && (
        <div className="border-b border-neutral-800/60 bg-neutral-900/30 shrink-0">
          <div className="px-4 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('chats')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'chats'
                    ? 'bg-cyan-500 text-black shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                المحادثات الخاصة ({messagesData.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'notifications'
                    ? 'bg-cyan-500 text-black shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>الإشعارات والتنبيهات</span>
                {unreadNotifCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                      activeTab === 'notifications'
                        ? 'bg-black text-cyan-400'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {unreadNotifCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {activeTab === 'chats' && (
            <div className="px-4 pb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'all' as InboxFilter, label: 'الكل', icon: 'fa-inbox' },
                { id: 'requests' as InboxFilter, label: 'طلبات المراسلة', icon: 'fa-envelope-open-text' },
                { id: 'unread' as InboxFilter, label: 'غير مقروءة', icon: 'fa-circle-dot' },
                { id: 'starred' as InboxFilter, label: 'المميزة بنجمة', icon: 'fa-star' },
              ].map((tab) => {
                const isActive = inboxFilter === tab.id;
                const count = filterCounts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-filter={tab.id}
                    onClick={() => {
                      audioService.playClickSound();
                      setInboxFilter(tab.id);
                    }}
                    className={`inbox-tab shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                      isActive
                        ? 'active bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.18)]'
                        : 'bg-neutral-900/70 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
                    }`}
                  >
                    <i
                      className={`fa-solid ${tab.icon} text-[10px] ${
                        isActive
                          ? tab.id === 'starred'
                            ? 'text-amber-400'
                            : 'text-cyan-300'
                          : 'text-neutral-500'
                      }`}
                    />
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 rounded-full text-[9px] font-mono tabular-nums ${
                        isActive
                          ? 'bg-cyan-400 text-black font-black'
                          : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="px-4 pb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'all' as NotificationCategoryFilter, label: 'الكل', icon: 'fa-bell' },
                  { id: 'like' as NotificationCategoryFilter, label: 'الإعجابات', icon: 'fa-heart' },
                  { id: 'follow' as NotificationCategoryFilter, label: 'المتابعات', icon: 'fa-user-plus' },
                  { id: 'comment' as NotificationCategoryFilter, label: 'التعليقات', icon: 'fa-comment' },
                ].map((f) => {
                  const isActive = notifFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setNotifFilter(f.id);
                      }}
                      className={`shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(34,211,238,0.18)]'
                          : 'bg-neutral-900/70 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
                      }`}
                    >
                      <i
                        className={`fa-solid ${f.icon} text-[10px] ${
                          isActive
                            ? f.id === 'like'
                              ? 'text-rose-400'
                              : f.id === 'comment'
                              ? 'text-sky-400'
                              : 'text-cyan-300'
                            : 'text-neutral-500'
                        }`}
                      />
                      <span>{f.label}</span>
                      <span
                        className={`px-1.5 rounded-full text-[9px] font-mono tabular-nums ${
                          isActive
                            ? 'bg-cyan-400 text-black font-black'
                            : 'bg-neutral-800 text-neutral-300'
                        }`}
                      >
                        {notifCounts[f.id]}
                      </span>
                    </button>
                  );
                })}
              </div>
              {unreadNotifCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
                    showToast('تم تحديد جميع الإشعارات كمقروءة ✓');
                  }}
                  className="shrink-0 text-[10px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  تحديد الكل كمقروء
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Body */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-3">
        {activeChat && currentChatObj ? (
          /* Active Chat Thread */
          <div className="h-full flex flex-col">
            {/* Chat header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-800 mb-2">
              <div className="flex items-center gap-2 text-right min-w-0">
                <img
                  src={currentChatObj.avatar}
                  alt={currentChatObj.sender}
                  className="w-9 h-9 rounded-full object-cover border border-neutral-700 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span className="truncate">{currentChatObj.sender}</span>
                    {currentChatObj.isGroup && (
                      <span className="text-[9px] bg-cyan-950 text-cyan-400 border border-cyan-800 px-1 rounded-xs shrink-0">
                        {currentChatObj.membersCount} عضو
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-cyan-400 font-medium">
                    {currentChatObj.badge}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Star Thread Button */}
                <button
                  type="button"
                  onClick={() => handleToggleStarThread(currentChatObj.id)}
                  title={currentChatObj.isStarred ? 'إزالة من المميزة بنجمة' : 'تمييز المحادثة بنجمة'}
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center text-xs transition-colors cursor-pointer ${
                    currentChatObj.isStarred
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-amber-300'
                  }`}
                >
                  <i className={`${currentChatObj.isStarred ? 'fa-solid' : 'fa-regular'} fa-star`} />
                </button>

                {/* 1. Video Call Button (اتصال فيديو HD) */}
                <button
                  type="button"
                  onClick={() => handleStartCall('video', currentChatObj)}
                  title="اتصال فيديو عالي الدقة (HD 1080p)"
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-cyan-600/30 transition-all cursor-pointer hover:scale-105 active:scale-95 border border-cyan-400/50"
                >
                  <i className="fa-solid fa-video text-xs" />
                  <span className="hidden sm:inline">اتصال فيديو</span>
                </button>

                {/* 2. Voice Call Button (اتصال صوتي) */}
                <button
                  type="button"
                  onClick={() => handleStartCall('voice', currentChatObj)}
                  title="اتصال صوتي عالي النقاء HD"
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/30 transition-all cursor-pointer hover:scale-105 active:scale-95 border border-emerald-400/50"
                >
                  <i className="fa-solid fa-phone-volume text-xs" />
                  <span className="hidden sm:inline">اتصال صوتي</span>
                </button>

                {/* Block/Unblock Button */}
                <button
                  type="button"
                  onClick={() => handleToggleBlock(currentChatObj.id)}
                  title={currentChatObj.isBlocked ? 'إلغاء حظر المستخدم' : 'حظر هذا المستخدم'}
                  className={`text-[10px] px-2 py-1.5 rounded-xl border flex items-center gap-1 transition-colors cursor-pointer ${
                    currentChatObj.isBlocked
                      ? 'bg-amber-950/80 border-amber-600 text-amber-300'
                      : 'bg-neutral-900 border-neutral-800 text-red-400 hover:bg-red-950/40'
                  }`}
                >
                  <i className="fa-solid fa-ban text-[9px]" />
                  <span className="hidden sm:inline">{currentChatObj.isBlocked ? 'محظور (فك)' : 'حظر'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveChat(null);
                    setReplyingToMessage(null);
                    setShowStickersDrawer('none');
                  }}
                  className="text-xs text-neutral-400 hover:text-white px-2.5 py-1.5 bg-neutral-900 rounded-xl border border-neutral-800 hover:border-neutral-700 cursor-pointer transition-colors"
                >
                  رجوع ←
                </button>
              </div>
            </div>

            {/* Message Request Accept / Decline Banner */}
            {currentChatObj.isRequest && !currentChatObj.isBlocked && (
              <div className="mb-2 p-2.5 bg-cyan-950/50 border border-cyan-500/40 rounded-2xl flex items-center justify-between gap-2 text-right">
                <div className="min-w-0">
                  <div className="text-[11px] font-black text-cyan-300">طلب مراسلة جديد</div>
                  <div className="text-[10px] text-neutral-300 truncate">
                    هل تريد قبول المحادثة ونقلها إلى صندوق المحادثات؟
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAcceptRequest(currentChatObj.id)}
                    className="px-2.5 py-1 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-black cursor-pointer"
                  >
                    قبول
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeclineRequest(currentChatObj.id)}
                    className="px-2.5 py-1 rounded-xl bg-neutral-900 border border-neutral-700 text-rose-400 hover:text-rose-300 text-[10px] font-bold cursor-pointer"
                  >
                    تجاهل
                  </button>
                </div>
              </div>
            )}

            {/* Blocked banner if blocked */}
            {currentChatObj.isBlocked && (
              <div className="mb-2 p-2 bg-red-950/70 border border-red-800/80 rounded-xl text-center text-xs text-red-200">
                <i className="fa-solid fa-circle-exclamation ml-1" />
                لقد قمت بحظر هذا المستخدم. لن تصلك رسائل جديدة منه.
              </div>
            )}

            {/* Swipe-to-Reply Tip */}
            <div className="text-[10px] text-neutral-500 text-center pb-1">
              اسحب أي رسالة لليمين للرد السريع عليها ↩
            </div>

            {/* Chat bubbles with Swipe-to-Reply */}
            <div className="flex-1 space-y-2.5 overflow-y-auto no-scrollbar py-2">
              {currentChatObj.history.map((h) => {
                const isSwiping = swipeState?.msgId === h.id;
                const swipeX = isSwiping ? swipeState.offsetX : 0;
                const readyToReply = swipeX > 50;
                const isHighlighted = highlightedMsgId === h.id;

                return (
                  <div
                    key={h.id}
                    className={`relative flex items-center ${h.from === 'me' ? 'justify-start' : 'justify-end'}`}
                  >
                    {/* Left Revealed Reply Indicator on Right Swipe */}
                    {swipeX > 8 && (
                      <div
                        className={`absolute left-1 flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-bold pointer-events-none transition-colors ${
                          readyToReply
                            ? 'bg-cyan-500 text-black border-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.65)] scale-105'
                            : 'bg-neutral-900/90 text-cyan-300 border-cyan-500/40'
                        }`}
                      >
                        <i className="fa-solid fa-reply text-[10px]" />
                        {readyToReply && <span>رد</span>}
                      </div>
                    )}

                    <div
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        swipeGestureRef.current = {
                          msgId: h.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          horizontalLocked: false,
                        };
                      }}
                      onPointerMove={(e) => {
                        const g = swipeGestureRef.current;
                        if (!g || g.msgId !== h.id) return;
                        const dx = e.clientX - g.startX;
                        const dy = e.clientY - g.startY;
                        if (!g.horizontalLocked) {
                          if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
                            swipeGestureRef.current = null;
                            setSwipeState(null);
                            return;
                          }
                          if (dx > 8 && Math.abs(dx) > Math.abs(dy)) {
                            g.horizontalLocked = true;
                            try {
                              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                            } catch {
                              // ignore
                            }
                          }
                        }
                        if (g.horizontalLocked && dx > 0) {
                          setSwipeState({ msgId: h.id, offsetX: Math.min(82, dx) });
                        }
                      }}
                      onPointerUp={(e) => {
                        const g = swipeGestureRef.current;
                        if (g && g.msgId === h.id) {
                          const dx = e.clientX - g.startX;
                          if (dx > 50) {
                            triggerReplyMode(h, currentChatObj.sender);
                          }
                        }
                        swipeGestureRef.current = null;
                        setSwipeState(null);
                      }}
                      onPointerCancel={() => {
                        swipeGestureRef.current = null;
                        setSwipeState(null);
                      }}
                      style={{
                        touchAction: 'pan-y',
                        transform: swipeX > 0 ? `translateX(${swipeX}px)` : 'translateX(0px)',
                        transition: isSwiping ? 'none' : 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                      className={`chat-bubble group relative max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed cursor-grab active:cursor-grabbing ${
                        h.from === 'me'
                          ? 'bg-cyan-500 text-black font-medium rounded-br-xs'
                          : 'bg-neutral-900 border border-neutral-800 text-white rounded-bl-xs'
                      } ${isHighlighted ? 'ring-2 ring-amber-400 scale-[1.02]' : ''}`}
                    >
                      {/* Quoted Replied Message inside Bubble */}
                      {h.replyTo && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setHighlightedMsgId(h.replyTo!.id);
                            window.setTimeout(() => setHighlightedMsgId(null), 1100);
                          }}
                          className={`w-full text-right mb-1.5 px-2 py-1 rounded-xl border-r-2 text-[10px] block cursor-pointer ${
                            h.from === 'me'
                              ? 'bg-black/15 border-black/60 text-neutral-950'
                              : 'bg-neutral-950/90 border-cyan-400 text-neutral-300'
                          }`}
                        >
                          <div className="font-black flex items-center gap-1">
                            <i className="fa-solid fa-reply text-[9px]" />
                            <span className="truncate">{h.replyTo.sender}</span>
                          </div>
                          <div className="truncate opacity-85">{h.replyTo.text}</div>
                        </button>
                      )}

                      <div className="break-words">{h.text}</div>

                      <div className="mt-1 flex items-center justify-between gap-2 text-[9px] opacity-70">
                        <span className="font-mono">{h.time || ''}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerReplyMode(h, currentChatObj.sender);
                          }}
                          className={`opacity-0 group-hover:opacity-100 transition-opacity font-bold flex items-center gap-0.5 cursor-pointer ${
                            h.from === 'me' ? 'text-black' : 'text-cyan-400'
                          }`}
                          title="رد على هذه الرسالة"
                        >
                          <i className="fa-solid fa-reply text-[8px]" />
                          <span>رد</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Reply Bar (#active-reply-bar) */}
            {replyingToMessage && (
              <div
                id="active-reply-bar"
                className="flex items-center justify-between gap-2 px-3 py-2 mb-1.5 rounded-2xl bg-cyan-950/85 border border-cyan-500/60 text-right animate-in fade-in"
              >
                <div className="min-w-0 flex-1 border-r-2 border-cyan-400 pr-2">
                  <div className="text-[10px] font-black text-cyan-300 flex items-center gap-1">
                    <i className="fa-solid fa-reply text-[9px]" />
                    <span>الرد على {replyingToMessage.sender}</span>
                  </div>
                  <div className="replied-text text-[11px] text-white/90 truncate">
                    {replyingToMessage.text}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingToMessage(null)}
                  className="w-6 h-6 rounded-full bg-black/40 hover:bg-black/70 text-neutral-300 hover:text-white text-xs flex items-center justify-center shrink-0 cursor-pointer"
                  title="إلغاء الرد"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Stickers / Emoji Drawer inside chat */}
            {showStickersDrawer === 'emojis' && (
              <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-2xl mb-2 max-h-36 overflow-y-auto no-scrollbar animate-in slide-in-from-bottom">
                <div className="grid grid-cols-8 gap-1.5">
                  {FULL_EMOJI_LIST.map((em, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleAddEmojiToChat(em)}
                      className="w-8 h-8 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-base flex items-center justify-center cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {showStickersDrawer === 'stickers' && (
              <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-2xl mb-2 max-h-44 overflow-y-auto no-scrollbar animate-in slide-in-from-bottom">
                <div className="text-[11px] font-bold text-cyan-400 mb-2 text-right">
                  ملصقات مرسيدس وساري X الحصرية:
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {CAR_STICKERS.map((stk) => (
                    <button
                      key={stk.id}
                      type="button"
                      onClick={() => handleSendSticker(stk.name)}
                      className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex items-center gap-2 text-right cursor-pointer"
                    >
                      <div className={`w-7 h-7 rounded-lg bg-neutral-950 flex items-center justify-center shrink-0 ${stk.color}`}>
                        <i className={`fa-solid ${stk.icon} text-xs`} />
                      </div>
                      <div className="truncate">
                        <div className="text-[10px] font-bold text-white truncate">{stk.name}</div>
                        <div className="text-[9px] text-neutral-400 font-mono truncate">{stk.badge}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Chat input controls */}
            {!currentChatObj.isBlocked ? (
              <form onSubmit={handleSendMessage} className="pt-2 flex items-center gap-1.5">
                {/* Emoji toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setShowStickersDrawer(showStickersDrawer === 'emojis' ? 'none' : 'emojis')
                  }
                  className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs transition-colors cursor-pointer ${
                    showStickersDrawer === 'emojis'
                      ? 'bg-cyan-500 text-black border-cyan-400'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <i className="fa-regular fa-face-smile" />
                </button>

                {/* Sticker toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setShowStickersDrawer(showStickersDrawer === 'stickers' ? 'none' : 'stickers')
                  }
                  className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs transition-colors cursor-pointer ${
                    showStickersDrawer === 'stickers'
                      ? 'bg-cyan-500 text-black border-cyan-400'
                      : 'bg-neutral-900 border-neutral-800 text-cyan-400 hover:text-cyan-300'
                  }`}
                >
                  <i className="fa-solid fa-shapes text-[11px]" />
                </button>

                <input
                  id="chat-input"
                  ref={chatInputRef}
                  type="text"
                  enterKeyHint="send"
                  autoComplete="off"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onFocus={(e) => {
                    const el = e.currentTarget;
                    window.setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 180);
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                  }}
                  placeholder={
                    replyingToMessage
                      ? `اكتب ردك على ${replyingToMessage.sender}...`
                      : 'اكتب رسالتك الخاصة أو اختر ملصقاً...'
                  }
                  className="flex-1 bg-neutral-900 text-white text-xs rounded-full px-4 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                />

                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="w-8 h-8 rounded-full bg-cyan-500 disabled:bg-neutral-800 text-black flex items-center justify-center text-xs font-bold shrink-0 cursor-pointer"
                >
                  <i className="fa-solid fa-paper-plane" />
                </button>
              </form>
            ) : (
              <div className="p-2 text-center text-xs text-neutral-500">
                لا يمكنك إرسال رسائل لمستخدم محظور
              </div>
            )}
          </div>
        ) : activeTab === 'chats' ? (
          /* Filtered List of Chats, Requests, Unread & Starred */
          <div className="space-y-2">
            {filteredChats.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-neutral-500 text-lg">
                  <i className="fa-solid fa-inbox" />
                </div>
                <div className="text-xs font-black text-neutral-300">
                  {inboxFilter === 'requests'
                    ? 'لا توجد طلبات مراسلة حالياً'
                    : inboxFilter === 'unread'
                    ? 'لا توجد رسائل غير مقروءة'
                    : inboxFilter === 'starred'
                    ? 'لم تميّز أي محادثة بنجمة بعد'
                    : 'لا توجد محادثات'}
                </div>
                {inboxFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setInboxFilter('all')}
                    className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-cyan-400 text-[11px] font-bold cursor-pointer"
                  >
                    عرض جميع الرسائل
                  </button>
                )}
              </div>
            ) : (
              filteredChats.map((chat) => (
                <div
                  key={chat.id}
                  onClick={() => handleOpenChat(chat.id)}
                  className={`flex items-center gap-3 p-3 rounded-2xl border transition-all cursor-pointer ${
                    chat.isBlocked
                      ? 'bg-neutral-950 border-red-950 opacity-60'
                      : chat.isRequest
                      ? 'bg-cyan-950/20 hover:bg-cyan-950/35 border-cyan-500/35'
                      : 'bg-neutral-900/60 hover:bg-neutral-900 border-neutral-800/80'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={chat.avatar}
                      alt={chat.sender}
                      className="w-11 h-11 rounded-full object-cover border border-neutral-700"
                    />
                    {chat.isGroup && (
                      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-cyan-500 text-black text-[9px] font-bold flex items-center justify-center">
                        <i className="fa-solid fa-users" />
                      </span>
                    )}
                    {chat.unread > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                        {chat.unread}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 text-right">
                    <div className="flex items-center justify-between mb-0.5 gap-2">
                      <span className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                        {chat.sender}
                        {chat.isBlocked && (
                          <span className="text-[9px] text-red-400 font-bold bg-red-950/60 px-1 rounded-xs">
                            محظور
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] text-neutral-500 font-mono shrink-0">
                        {chat.time}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.2 rounded-sm border shrink-0 ${
                          chat.isRequest
                            ? 'text-amber-300 bg-amber-950/60 border-amber-700/60'
                            : 'text-cyan-400 bg-cyan-950/60 border-cyan-800/50'
                        }`}
                      >
                        {chat.badge}
                      </span>
                      <p
                        className={`text-[11px] truncate ${
                          chat.unread > 0 ? 'text-white font-bold' : 'text-neutral-400'
                        }`}
                      >
                        {chat.lastMessage}
                      </p>
                    </div>
                  </div>

                  {/* Quick Thread Actions: Star, Unread/Accept, Video & Voice Calls */}
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleStarThread(chat.id)}
                      title={chat.isStarred ? 'إزالة النجمة' : 'تمييز بنجمة'}
                      className={`w-7 h-7 rounded-xl border flex items-center justify-center text-[11px] transition-colors cursor-pointer ${
                        chat.isStarred
                          ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                          : 'bg-neutral-900/90 border-neutral-800 text-neutral-500 hover:text-amber-300'
                      }`}
                    >
                      <i className={`${chat.isStarred ? 'fa-solid' : 'fa-regular'} fa-star`} />
                    </button>

                    {chat.isRequest ? (
                      <button
                        type="button"
                        onClick={() => handleAcceptRequest(chat.id)}
                        title="قبول طلب المراسلة"
                        className="px-2 h-7 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-black cursor-pointer"
                      >
                        قبول
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleUnreadThread(chat.id)}
                          title={chat.unread > 0 ? 'تحديد كمقروء' : 'تحديد كغير مقروء'}
                          className={`w-7 h-7 rounded-xl border flex items-center justify-center text-[10px] transition-colors cursor-pointer ${
                            chat.unread > 0
                              ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                              : 'bg-neutral-900/90 border-neutral-800 text-neutral-500 hover:text-white'
                          }`}
                        >
                          <i className="fa-solid fa-envelope" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartCall('video', chat)}
                          title="اتصال فيديو"
                          className="w-7 h-7 rounded-xl bg-neutral-900/90 hover:bg-cyan-600 text-cyan-400 hover:text-white border border-neutral-800 flex items-center justify-center text-[11px] transition-colors cursor-pointer"
                        >
                          <i className="fa-solid fa-video" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartCall('voice', chat)}
                          title="اتصال صوتي"
                          className="w-7 h-7 rounded-xl bg-neutral-900/90 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-neutral-800 flex items-center justify-center text-[11px] transition-colors cursor-pointer"
                        >
                          <i className="fa-solid fa-phone-volume" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* Smart Interactive Notifications List */
          <div className="space-y-2">
            {filteredNotifications.length === 0 ? (
              <div className="py-12 text-center text-xs text-neutral-400 space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-neutral-500 text-base">
                  <i className="fa-solid fa-bell-slash" />
                </div>
                <div>لا توجد إشعارات ضمن هذا التصنيف حالياً</div>
              </div>
            ) : (
              filteredNotifications.map((n) => {
                const isReplyingHere = activeNotifReplyId === n.id;
                return (
                  <div
                    key={n.id}
                    onClick={() => handleOpenNotificationDetails(n)}
                    className={`p-3 rounded-2xl border text-right cursor-pointer transition-all hover:border-cyan-500/60 ${
                      n.unread
                        ? 'bg-cyan-950/25 border-cyan-500/40'
                        : 'bg-neutral-900/60 border-neutral-800/80 hover:bg-neutral-900/90'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Clickable User Avatar / Icon -> Direct Profile Navigation */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenNotifUserProfile(n);
                        }}
                        title={`عرض الملف الشخصي لـ ${n.user}`}
                        className="relative w-11 h-11 rounded-full bg-neutral-950 border border-neutral-700 hover:border-cyan-400 transition-transform hover:scale-105 shrink-0 cursor-pointer"
                      >
                        <img
                          src={n.avatar || SARI_NEUTRAL_AVATAR}
                          alt={n.user}
                          className="w-full h-full rounded-full object-cover object-center"
                        />
                        <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-neutral-950 border border-neutral-700 flex items-center justify-center text-[10px] shadow-md">
                          <i className={`fa-solid ${n.icon}`} />
                        </span>
                        {n.unread && (
                          <span className="absolute top-0 left-0 w-2.5 h-2.5 rounded-full bg-cyan-400 ring-2 ring-neutral-950" />
                        )}
                      </button>

                      {/* Notification Body */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-black text-white truncate">
                              {n.user}
                            </span>
                            <span className="text-[9px] text-cyan-400 bg-cyan-950/60 border border-cyan-800/50 px-1.5 py-0.2 rounded-sm shrink-0">
                              {n.userBadge}
                            </span>
                          </div>
                          <span className="text-[10px] text-neutral-500 font-mono shrink-0">
                            {n.time}
                          </span>
                        </div>

                        <p className="text-[11px] text-neutral-200 mt-1 leading-relaxed">
                          {n.action}
                        </p>

                        {/* Submitted Quick Replies under Comment Notification */}
                        {n.replies && n.replies.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {n.replies.map((rep) => (
                              <div
                                key={rep.id}
                                className="px-2.5 py-1.5 rounded-xl bg-neutral-950/90 border border-cyan-500/30 text-[10px] text-cyan-200 flex items-center justify-between gap-2"
                              >
                                <span className="truncate">
                                  <span className="font-black text-cyan-400 ml-1">ردّك:</span>
                                  {rep.text}
                                </span>
                                <span className="text-[9px] text-neutral-500 font-mono shrink-0">
                                  {rep.time}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Quick Action Button inside Card */}
                      <div
                        className="shrink-0 flex items-center gap-1.5 self-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {n.type === 'follow' && (
                          <button
                            type="button"
                            onClick={() => handleToggleFollowBack(n.id)}
                            className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer border ${
                              n.isFollowingBack
                                ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-300 hover:bg-emerald-900/70'
                                : 'bg-cyan-500 hover:bg-cyan-400 border-cyan-400 text-black shadow-sm shadow-cyan-500/20'
                            }`}
                          >
                            {n.isFollowingBack ? 'متابَع ✓' : 'رد المتابعة'}
                          </button>
                        )}

                        {n.type === 'comment' && (
                          <button
                            type="button"
                            onClick={() => {
                              audioService.playClickSound();
                              setActiveNotifReplyId(isReplyingHere ? null : n.id);
                              setNotifReplyInput('');
                            }}
                            className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer border flex items-center gap-1 ${
                              isReplyingHere
                                ? 'bg-cyan-500 text-black border-cyan-400'
                                : 'bg-neutral-900 hover:bg-neutral-800 border-cyan-500/40 text-cyan-300'
                            }`}
                          >
                            <i className="fa-solid fa-reply text-[9px]" />
                            <span>رد</span>
                          </button>
                        )}

                        {n.type === 'like' && (
                          <button
                            type="button"
                            onClick={() => handleOpenNotificationDetails(n)}
                            className="px-2 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-cyan-300 text-[10px] font-bold cursor-pointer"
                            title="معاينة التفاعل"
                          >
                            معاينة
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Quick Reply Bar for Comment Notifications */}
                    {isReplyingHere && (
                      <form
                        onSubmit={(e) => handleSubmitNotifReply(n.id, e)}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2.5 pt-2.5 border-t border-neutral-800/80 flex items-center gap-2 animate-in fade-in"
                      >
                        <input
                          type="text"
                          enterKeyHint="send"
                          autoComplete="off"
                          value={notifReplyInput}
                          onChange={(e) => setNotifReplyInput(e.target.value)}
                          onFocus={(e) => {
                            const el = e.currentTarget;
                            window.setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 180);
                          }}
                          placeholder={`اكتب ردك السريع على ${n.user}...`}
                          autoFocus
                          className="flex-1 bg-neutral-950 text-white placeholder-neutral-500 text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                        />
                        <button
                          type="submit"
                          disabled={!notifReplyInput.trim()}
                          className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-neutral-800 disabled:text-neutral-500 text-black font-black text-[11px] cursor-pointer shrink-0"
                        >
                          إرسال
                        </button>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* CREATE GROUP MODAL (إنشاء مجموعة VIP) */}
      {isCreateGroupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-neutral-950 border border-neutral-800 rounded-3xl p-4 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-cyan-950 text-cyan-400 flex items-center justify-center text-xs">
                  <i className="fa-solid fa-users" />
                </div>
                <h3 className="text-sm font-black text-white">إنشاء مجموعة VIP جديدة</h3>
              </div>
              <button
                onClick={() => setIsCreateGroupOpen(false)}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateGroup} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">
                  اسم المجموعة:
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="مثال: نادي ملاك AMG الرياض"
                  className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">
                  تصنيف النادي / الشارة:
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {['AMG Club', 'Maybach VIP', 'Drift Kings', 'Brabus 800', 'Supercars SA'].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setGroupBadge(b)}
                      className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                        groupBadge === b
                          ? 'bg-cyan-500 text-black border-cyan-400'
                          : 'bg-neutral-900 text-neutral-300 border-neutral-800 hover:bg-neutral-800'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">
                  دعوة الأعضاء المؤسسين:
                </label>
                <div className="space-y-1.5 max-h-28 overflow-y-auto no-scrollbar">
                  {candidateUsers.map((u) => {
                    const isSelected = selectedMembers.includes(u.name);
                    return (
                      <div
                        key={u.handle}
                        onClick={() => {
                          if (isSelected) {
                            setSelectedMembers(selectedMembers.filter((m) => m !== u.name));
                          } else {
                            setSelectedMembers([...selectedMembers, u.name]);
                          }
                        }}
                        className={`p-2 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-cyan-950/40 border-cyan-500 text-white'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <span className="text-xs font-bold truncate">{u.name}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-cyan-400">{u.badge}</span>
                          <span className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] ${
                            isSelected ? 'bg-cyan-500 text-black' : 'border border-neutral-700'
                          }`}>
                            {isSelected ? '✓' : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={!groupName.trim()}
                  className="w-full py-2.5 rounded-xl bg-cyan-500 disabled:bg-neutral-800 text-black disabled:text-neutral-500 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  <SariXBrandEmblem size={16} glow={false} />
                  <span>تأكيد إنشاء المجموعة</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* START DIRECT MESSAGE MODAL (محادثة خاصة جديدة) */}
      {isNewDmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-neutral-950 border border-neutral-800 rounded-3xl p-4 shadow-2xl text-right">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-cyan-950 text-cyan-400 flex items-center justify-center text-xs">
                  <i className="fa-solid fa-message" />
                </div>
                <h3 className="text-sm font-black text-white">بدء محادثة خاصة جديدة</h3>
              </div>
              <button
                onClick={() => setIsNewDmOpen(false)}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            {/* Search user */}
            <div className="mb-3">
              <input
                type="text"
                value={dmSearchQuery}
                onChange={(e) => setDmSearchQuery(e.target.value)}
                placeholder="ابحث عن مالك سيارة أو حساب..."
                className="w-full bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
              />
            </div>

            {/* Candidates list */}
            <div className="space-y-2 max-h-56 overflow-y-auto no-scrollbar">
              {candidateUsers
                .filter((c) => c.name.includes(dmSearchQuery) || c.handle.includes(dmSearchQuery))
                .map((cand) => (
                  <div
                    key={cand.handle}
                    onClick={() => handleStartDm(cand)}
                    className="p-2.5 rounded-xl bg-neutral-900/70 hover:bg-neutral-900 border border-neutral-800 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{cand.name}</div>
                      <div className="text-[10px] text-neutral-400 font-mono">@{cand.handle}</div>
                    </div>
                    <button className="px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-400 hover:bg-cyan-500 hover:text-black text-xs font-bold transition-colors">
                      مراسلة
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATION DETAIL MODAL (التوجيه الذكي ومعاينة التفاعل / رد المتابعة / الرد السريع) */}
      {selectedNotification && (
        <div
          onClick={() => setSelectedNotificationId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-neutral-950 border border-neutral-800 rounded-3xl p-4 shadow-2xl text-right space-y-3"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-xs">
                  <i className={`fa-solid ${selectedNotification.icon}`} />
                </div>
                <h3 className="text-sm font-black text-white">
                  {selectedNotification.type === 'like'
                    ? 'تفاصيل الإعجاب والتفاعل'
                    : selectedNotification.type === 'follow'
                    ? 'متابع جديد في ساري X'
                    : selectedNotification.type === 'comment'
                    ? 'تفاصيل التعليق والرد'
                    : 'تنبيه المنصة'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotificationId(null)}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Clickable User Card -> Navigates straight to Profile */}
            <div
              onClick={() => {
                setSelectedNotificationId(null);
                handleOpenNotifUserProfile(selectedNotification);
              }}
              className="p-3 rounded-2xl bg-neutral-900/80 hover:bg-neutral-900 border border-neutral-800 hover:border-cyan-500/50 flex items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={selectedNotification.avatar || SARI_NEUTRAL_AVATAR}
                  alt={selectedNotification.user}
                  className="w-11 h-11 rounded-full object-cover border border-cyan-500/60 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate">
                    {selectedNotification.user}
                  </div>
                  <div className="text-[10px] text-cyan-400 font-mono truncate">
                    @{selectedNotification.handle} • {selectedNotification.userBadge}
                  </div>
                </div>
              </div>
              <span className="px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-700 text-[10px] font-bold text-cyan-300 shrink-0">
                الملف الشخصي ←
              </span>
            </div>

            {/* Type-Specific Dedicated Content */}
            {selectedNotification.type === 'like' && (
              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-rose-950/20 border border-rose-500/30 text-xs text-neutral-200 leading-relaxed">
                  أعجب <span className="font-black text-white">{selectedNotification.user}</span>{' '}
                  {selectedNotification.targetType === 'profile'
                    ? 'بملفك الشخصي'
                    : 'بفيديوك ومنشورك'}
                  <span className="text-[10px] text-neutral-400 block mt-1 font-mono">
                    {selectedNotification.time}
                  </span>
                </div>

                {selectedNotifTargetVideo && (
                  <div className="p-2.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex items-center gap-3">
                    <img
                      src={selectedNotifTargetVideo.mediaUrl}
                      alt={selectedNotification.targetTitle || 'منشور'}
                      className="w-14 h-16 rounded-xl object-cover border border-neutral-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold text-cyan-400">العنصر المتفاعل معه</div>
                      <div className="text-xs font-black text-white truncate mt-0.5">
                        {selectedNotification.targetTitle || selectedNotifTargetVideo.caption}
                      </div>
                      <div className="text-[10px] text-neutral-400 mt-1 flex items-center gap-3 font-mono">
                        <span>❤️ {selectedNotifTargetVideo.likes.toLocaleString()}</span>
                        <span>💬 {selectedNotifTargetVideo.commentsCount.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                )}

                {showInteractionPreview && (
                  <div className="p-2.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/40 text-[11px] text-cyan-200 space-y-1 animate-in fade-in">
                    <div className="font-black flex items-center gap-1.5">
                      <i className="fa-solid fa-sparkles text-amber-400" />
                      <span>معاينة التفاعل المباشر</span>
                    </div>
                    <p className="text-neutral-300 leading-relaxed">
                      سجّل {selectedNotification.user} إعجابه بهذا المنشور وأضافه لقائمة التفاعلات الإيجابية في ساري X.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      const targetId = selectedNotification.targetId;
                      setSelectedNotificationId(null);
                      if (onOpenPost) {
                        onOpenPost(targetId);
                      } else {
                        showToast('تم فتح المنشور المرتبط بالإشعار');
                      }
                    }}
                    className="py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <i className="fa-solid fa-arrow-up-right-from-square text-[11px]" />
                    <span>فتح المنشور</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setShowInteractionPreview((prev) => !prev);
                    }}
                    className="py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold text-xs cursor-pointer"
                  >
                    {showInteractionPreview ? 'إخفاء المعاينة' : 'معاينة التفاعل'}
                  </button>
                </div>
              </div>
            )}

            {selectedNotification.type === 'follow' && (
              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-cyan-950/25 border border-cyan-500/30 text-xs text-neutral-200 leading-relaxed">
                  <p className="font-bold text-white mb-1">{selectedNotification.action}</p>
                  <p className="text-[11px] text-neutral-400">{selectedNotification.userBio}</p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleToggleFollowBack(selectedNotification.id)}
                    className={`py-2.5 rounded-xl font-black text-xs cursor-pointer transition-all border ${
                      selectedNotification.isFollowingBack
                        ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
                        : 'bg-cyan-500 hover:bg-cyan-400 border-cyan-400 text-black'
                    }`}
                  >
                    {selectedNotification.isFollowingBack ? 'تتم المتابعة ✓' : 'رد المتابعة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMessageFromNotification(selectedNotification)}
                    className="py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <i className="fa-solid fa-paper-plane text-cyan-400 text-[11px]" />
                    <span>مراسلة</span>
                  </button>
                </div>
              </div>
            )}

            {selectedNotification.type === 'comment' && (
              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 text-xs text-white leading-relaxed">
                  <div className="text-[10px] text-sky-400 font-bold mb-1">نص التعليق:</div>
                  <p>{selectedNotification.commentText || selectedNotification.action}</p>
                </div>

                {selectedNotification.replies && selectedNotification.replies.length > 0 && (
                  <div className="space-y-1 max-h-28 overflow-y-auto no-scrollbar">
                    {selectedNotification.replies.map((rep) => (
                      <div
                        key={rep.id}
                        className="px-2.5 py-1.5 rounded-xl bg-cyan-950/35 border border-cyan-500/30 text-[11px] text-cyan-200"
                      >
                        <span className="font-black text-cyan-400 ml-1">ردّك:</span>
                        {rep.text}
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => handleSubmitNotifReply(selectedNotification.id, e)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={notifReplyInput}
                    onChange={(e) => setNotifReplyInput(e.target.value)}
                    placeholder={`اكتب ردك على ${selectedNotification.user}...`}
                    className="flex-1 bg-neutral-900 text-white placeholder-neutral-500 text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    disabled={!notifReplyInput.trim()}
                    className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-neutral-800 disabled:text-neutral-500 text-black font-black text-xs cursor-pointer"
                  >
                    رد
                  </button>
                </form>

                {onOpenPost && selectedNotification.targetId && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = selectedNotification.targetId;
                      setSelectedNotificationId(null);
                      onOpenPost(targetId);
                    }}
                    className="w-full py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-xs font-bold cursor-pointer"
                  >
                    فتح المنشور المرتبط ←
                  </button>
                )}
              </div>
            )}

            {selectedNotification.type === 'system' && (
              <div className="space-y-2.5">
                <div className="p-3 rounded-2xl bg-amber-950/20 border border-amber-500/30 text-xs text-neutral-200 leading-relaxed">
                  {selectedNotification.action}
                </div>
                {onOpenPost && selectedNotification.targetId && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = selectedNotification.targetId;
                      setSelectedNotificationId(null);
                      onOpenPost(targetId);
                    }}
                    className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer"
                  >
                    عرض المقطع المتصدر الآن
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CALL MODAL (اتصال فيديو وصوت عالي الدقة HD) */}
      <CallModal
        isOpen={activeCall.isOpen}
        onClose={() => setActiveCall((prev) => ({ ...prev, isOpen: false }))}
        callType={activeCall.callType}
        participantName={activeCall.participantName}
        participantAvatar={activeCall.participantAvatar}
        participantBadge={activeCall.participantBadge}
        isGroup={activeCall.isGroup}
        membersCount={activeCall.membersCount}
      />
    </div>
  );
};
