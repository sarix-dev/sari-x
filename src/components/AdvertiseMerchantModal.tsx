import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { audioService } from '../services/audioService.ts';
import { auditComplianceText } from './SariZeroBanEngine.tsx';
import {
  normalizeOwnerPin,
  readStoredOwnerPin,
  recordSecurityFailure,
  resetSecurityFailures,
} from '../utils/emergencySystem.ts';
import {
  AD_MERCHANT_PACKAGES,
  AdOrderStatus,
  AdPackageId,
  AdPaymentChannel,
  DEFAULT_AD_PAYMENT_CHANNELS,
  MerchantAdOrder,
  ORDER_STATUS_META,
  SARI_AD_ORDERS_UPDATED_EVENT,
  buildMerchantOrderWhatsAppMessage,
  buildMerchantOrderWhatsAppUrl,
  deleteAdOrderOnServer,
  fetchSyncedAdOrdersAndChannels,
  pushAdOrderToServer,
  readAdOrders,
  readAdPaymentChannels,
  readAdminWhatsAppPhone,
  saveAdChannelsOnServer,
  updateAdOrderStatusOnServer,
  writeAdOrders,
  writeAdPaymentChannels,
  writeAdminWhatsAppPhone,
} from '../data/merchantAdOrders.ts';

interface AdvertiseMerchantModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'order' | 'orders_admin';
  initialBusinessName?: string;
  initialMerchantName?: string;
  initialPhone?: string;
  onNotify?: (message: string) => void;
}

export const AdvertiseMerchantModal: React.FC<AdvertiseMerchantModalProps> = ({
  isOpen,
  onClose,
  defaultTab = 'order',
  initialBusinessName = '',
  initialMerchantName = '',
  initialPhone = '',
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'order' | 'orders_admin'>(defaultTab);
  const [selectedPackageId, setSelectedPackageId] = useState<AdPackageId>('merchant_featured');
  const [paymentChannels, setPaymentChannels] = useState<AdPaymentChannel[]>(() =>
    readAdPaymentChannels()
  );
  const [selectedChannelId, setSelectedChannelId] = useState<string>(() => {
    const ch = readAdPaymentChannels();
    return ch[0]?.id || 'kuraimi_bank';
  });
  const [adminWhatsAppPhone, setAdminWhatsAppPhone] = useState<string>(() =>
    readAdminWhatsAppPhone()
  );
  const [orders, setOrders] = useState<MerchantAdOrder[]>(() => readAdOrders());

  // Order form inputs (mobile-friendly, never auto-focused, never reset mid-typing)
  const [merchantName, setMerchantName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [targetItemNote, setTargetItemNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<MerchantAdOrder | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  // Admin management state
  const [statusFilter, setStatusFilter] = useState<'all' | AdOrderStatus>('all');
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [showAdminPin, setShowAdminPin] = useState(false);
  const [adminPinError, setAdminPinError] = useState<string | null>(null);
  const [editingOrderNoteId, setEditingOrderNoteId] = useState<string | null>(null);
  const [orderNoteDraft, setOrderNoteDraft] = useState('');
  const [isEditingChannels, setIsEditingChannels] = useState(false);
  const [channelsDraft, setChannelsDraft] = useState<AdPaymentChannel[]>(() =>
    readAdPaymentChannels()
  );
  const [whatsappDraft, setWhatsappDraft] = useState<string>(() => readAdminWhatsAppPhone());

  const wasOpenRef = useRef(false);

  const showToast = (msg: string) => {
    setToastText(msg);
    onNotify?.(msg);
    window.setTimeout(() => {
      setToastText((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Initialize defaults only on open transition so external keyboard typing is never disturbed
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setActiveTab(defaultTab);
      setFormError(null);
      setAdminPinError(null);
      setMerchantName((prev) => prev || initialMerchantName);
      setBusinessName((prev) => prev || initialBusinessName);
      setContactPhone((prev) => prev || initialPhone);

      const localOrders = readAdOrders();
      setOrders(localOrders);
      const localChannels = readAdPaymentChannels();
      setPaymentChannels(localChannels);
      setChannelsDraft(localChannels);
      const localWa = readAdminWhatsAppPhone();
      setAdminWhatsAppPhone(localWa);
      setWhatsappDraft(localWa);

      fetchSyncedAdOrdersAndChannels().then((remote) => {
        if (remote.orders && remote.orders.length > 0) {
          const mergedMap = new Map<string, MerchantAdOrder>();
          for (const o of remote.orders) mergedMap.set(o.id, o);
          for (const o of localOrders) {
            if (!mergedMap.has(o.id)) mergedMap.set(o.id, o);
          }
          const merged = Array.from(mergedMap.values()).sort(
            (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
          );
          setOrders(merged);
          writeAdOrders(merged);
        }
        if (remote.channels && remote.channels.length > 0) {
          setPaymentChannels(remote.channels);
          setChannelsDraft(remote.channels);
          writeAdPaymentChannels(remote.channels);
        }
        if (remote.adminWhatsApp) {
          setAdminWhatsAppPhone(remote.adminWhatsApp);
          setWhatsappDraft(remote.adminWhatsApp);
          writeAdminWhatsAppPhone(remote.adminWhatsApp);
        }
      });
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, defaultTab, initialMerchantName, initialBusinessName, initialPhone]);

  // Listen to storage / custom event updates
  useEffect(() => {
    const syncLocal = () => {
      setOrders(readAdOrders());
      setPaymentChannels(readAdPaymentChannels());
      setAdminWhatsAppPhone(readAdminWhatsAppPhone());
    };
    window.addEventListener(SARI_AD_ORDERS_UPDATED_EVENT, syncLocal);
    window.addEventListener('storage', syncLocal);
    return () => {
      window.removeEventListener(SARI_AD_ORDERS_UPDATED_EVENT, syncLocal);
      window.removeEventListener('storage', syncLocal);
    };
  }, []);

  // Android hardware back handling
  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [isOpen, onClose]);

  const selectedPackage = useMemo(
    () => AD_MERCHANT_PACKAGES.find((p) => p.id === selectedPackageId) || AD_MERCHANT_PACKAGES[0],
    [selectedPackageId]
  );

  const selectedChannel = useMemo(
    () => paymentChannels.find((c) => c.id === selectedChannelId) || paymentChannels[0],
    [paymentChannels, selectedChannelId]
  );

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  if (!isOpen) return null;

  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    audioService.playClickSound();
    showToast(`تم نسخ ${label}`);
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = merchantName.trim();
    const cleanBusiness = businessName.trim();
    const cleanPhone = contactPhone.trim();

    if (!cleanName || !cleanBusiness || !cleanPhone) {
      setFormError('يرجى إدخال الاسم، اسم النشاط أو المتجر، ورقم التواصل.');
      return;
    }

    for (const val of [cleanName, cleanBusiness, targetItemNote]) {
      if (val.trim()) {
        const audit = auditComplianceText(val, true);
        if (!audit.ok) {
          setFormError(audit.reason || 'النص يحتوي على عبارة غير متوافقة مع سياسات المنصة.');
          return;
        }
      }
    }

    const order: MerchantAdOrder = {
      id: `AD-${Date.now().toString().slice(-6)}`,
      packageId: selectedPackage.id,
      packageTitle: selectedPackage.title,
      durationLabel: selectedPackage.durationLabel,
      priceLabel: selectedPackage.priceLabel,
      merchantName: cleanName,
      businessName: cleanBusiness,
      contactPhone: cleanPhone,
      paymentChannelId: selectedChannel?.id || 'kuraimi_bank',
      paymentChannelTitle: selectedChannel?.title || 'تحويل بنكي / محفظة',
      transferReference: transferReference.trim(),
      targetItemNote: targetItemNote.trim(),
      status: 'pending',
      adminNote: '',
      createdAt: Date.now(),
    };

    const nextOrders = [order, ...orders];
    setOrders(nextOrders);
    writeAdOrders(nextOrders);
    pushAdOrderToServer(order);
    setSubmittedOrder(order);
    audioService.playCelebrationSound();
    showToast(`تم حفظ الطلب ${order.id} — أرسل الإيصال عبر واتساب للتفعيل`);
  };

  const handleUnlockAdmin = () => {
    setAdminPinError(null);
    const enteredPin = normalizeOwnerPin(adminPinInput);
    const configuredPin = normalizeOwnerPin(readStoredOwnerPin() || '2026');
    if (enteredPin === '2026' || (configuredPin.length > 0 && enteredPin === configuredPin)) {
      setIsAdminUnlocked(true);
      setAdminPinInput('');
      resetSecurityFailures('تم فتح إدارة طلبات التجار');
      audioService.playClickSound();
      showToast('تم تفعيل وضع إدارة الطلبات ✓');
    } else {
      const sec = recordSecurityFailure('إدارة طلبات التجار', 'إدخال رمز إدارة غير صحيح');
      setAdminPinError(
        sec.autoLocked
          ? 'تم تفعيل الإيقاف الوقائي التلقائي بسبب تكرار المحاولات الخاطئة.'
          : 'رمز الإدارة غير صحيح (الافتراضي: 2026).'
      );
    }
  };

  const handleUpdateOrderStatus = (
    orderId: string,
    nextStatus: AdOrderStatus,
    noteOverride?: string
  ) => {
    const nextOrders = orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            status: nextStatus,
            adminNote: noteOverride !== undefined ? noteOverride : o.adminNote,
            activatedAt: nextStatus === 'active' ? Date.now() : o.activatedAt,
          }
        : o
    );
    const updatedTarget = nextOrders.find((o) => o.id === orderId);
    setOrders(nextOrders);
    writeAdOrders(nextOrders);
    updateAdOrderStatusOnServer(orderId, nextStatus, updatedTarget?.adminNote || '');
    setEditingOrderNoteId(null);
    audioService.playClickSound();
    showToast(`تم تحديث حالة الطلب ${orderId} إلى: ${ORDER_STATUS_META[nextStatus].label}`);
  };

  const handleDeleteOrder = (orderId: string) => {
    const nextOrders = orders.filter((o) => o.id !== orderId);
    setOrders(nextOrders);
    writeAdOrders(nextOrders);
    deleteAdOrderOnServer(orderId);
    showToast(`تم حذف الطلب ${orderId}`);
  };

  const handleSavePaymentChannels = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedChannels =
      channelsDraft.length > 0 ? channelsDraft : DEFAULT_AD_PAYMENT_CHANNELS;
    const cleanedWa = whatsappDraft.trim() || '730344734';
    setPaymentChannels(cleanedChannels);
    setAdminWhatsAppPhone(cleanedWa);
    writeAdPaymentChannels(cleanedChannels);
    writeAdminWhatsAppPhone(cleanedWa);
    saveAdChannelsOnServer(cleanedChannels, cleanedWa);
    setIsEditingChannels(false);
    showToast('تم حفظ بيانات التحويل البنكي والمحافظ بنجاح');
  };

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const activeCount = orders.filter((o) => o.status === 'active').length;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/90 backdrop-blur-md p-2 sm:p-4 animate-in fade-in pointer-events-auto"
      onClick={onClose}
    >
      {toastText && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[90] bg-cyan-500 text-black px-4 py-2 rounded-xl shadow-2xl font-black text-xs border border-white/40 max-w-[90vw] text-center">
          {toastText}
        </div>
      )}

      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-3xl h-[92vh] max-h-[820px] bg-neutral-950 border border-neutral-800 rounded-3xl flex flex-col overflow-hidden shadow-2xl text-right"
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-1.5 rounded-xl bg-neutral-900 border border-neutral-800 shrink-0">
              <SariXBrandEmblem size={28} glow={true} glowColor="amber" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white truncate">
                أعلن معنا / اشترك كتاجر — ساري X
              </h2>
              <p className="text-[11px] text-neutral-400 truncate">
                باقات التجار والمعارض، ترويج المنتجات والفيديو، والرعاية الرسمية
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-neutral-200 flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            aria-label="إغلاق"
          >
            <span>رجوع</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="p-2 bg-neutral-950 border-b border-neutral-800 grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('order')}
            className={`min-h-[42px] py-2 px-3 rounded-xl text-xs font-black transition-colors cursor-pointer ${
              activeTab === 'order'
                ? 'bg-amber-400 text-black'
                : 'bg-neutral-900 text-neutral-300 hover:text-white border border-neutral-800'
            }`}
          >
            الباقات وتقديم الطلب
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('orders_admin')}
            className={`min-h-[42px] py-2 px-3 rounded-xl text-xs font-black transition-colors cursor-pointer ${
              activeTab === 'orders_admin'
                ? 'bg-cyan-500 text-black'
                : 'bg-neutral-900 text-neutral-300 hover:text-white border border-neutral-800'
            }`}
          >
            متابعة وتفعيل الطلبات ({orders.length})
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 sm:p-5 space-y-6">
          {activeTab === 'order' && (
            <>
              {/* Confirmation Card after Order Creation */}
              {submittedOrder && (
                <div className="p-4 rounded-2xl bg-emerald-950/35 border border-emerald-500/60 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-black text-emerald-300">
                        تم تسجيل الطلب بنجاح · رقم الطلب {submittedOrder.id}
                      </p>
                      <p className="text-[11px] text-neutral-300 mt-1 leading-relaxed">
                        {submittedOrder.packageTitle} ({submittedOrder.durationLabel} ·{' '}
                        {submittedOrder.priceLabel}) — اضغط زر واتساب أدناه لإرسال تفاصيل الطلب
                        مع صورة إيصال التحويل لتفعيل اشتراكك فوراً.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubmittedOrder(null)}
                      className="text-xs text-neutral-400 hover:text-white px-2 py-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <a
                      href={buildMerchantOrderWhatsAppUrl(submittedOrder, adminWhatsAppPhone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 transition-colors"
                    >
                      <i className="fa-brands fa-whatsapp text-base" />
                      <span>إرسال الطلب والإيصال عبر واتساب الآن</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          buildMerchantOrderWhatsAppMessage(submittedOrder),
                          'نص الطلب'
                        )
                      }
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-neutral-200 cursor-pointer"
                    >
                      نسخ رسالة الطلب
                    </button>
                  </div>
                </div>
              )}

              {/* Section 1: Packages */}
              <section className="space-y-3">
                <div>
                  <h3 className="text-sm font-black text-white">
                    01. اختر باقة الإعلان أو الاشتراك المناسبة
                  </h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    باقات واضحة للمحلات، التجار، الشركات، وترويج المنتجات أو الفيديوهات.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {AD_MERCHANT_PACKAGES.map((pkg) => {
                    const isSelected = pkg.id === selectedPackageId;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => {
                          setSelectedPackageId(pkg.id);
                          audioService.playClickSound();
                        }}
                        className={`p-3.5 rounded-2xl border text-right transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-amber-950/35 border-amber-400 shadow-lg shadow-amber-500/10'
                            : 'bg-neutral-900/70 border-neutral-800 hover:border-neutral-600'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs sm:text-sm font-black text-white">
                              {pkg.title}
                            </span>
                            <span className="text-xs font-black text-amber-300 font-mono shrink-0">
                              {pkg.priceLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-cyan-300 font-bold">
                            المدة: {pkg.durationLabel} · {pkg.subtitle}
                          </div>
                          <ul className="space-y-1 pt-1 border-t border-neutral-800/80 text-[11px] text-neutral-300">
                            {pkg.benefits.map((b) => (
                              <li key={b} className="leading-snug">
                                • {b}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="pt-1 text-[11px] font-black text-left">
                          <span className={isSelected ? 'text-amber-300' : 'text-neutral-400'}>
                            {isSelected ? 'الباقة المختارة ✓' : 'اختيار هذه الباقة ←'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Section 2: Payment & Transfer Channels */}
              <section className="space-y-3 pt-2 border-t border-neutral-800/80">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-white">
                      02. وسائل الدفع والتحويل المتاحة
                    </h3>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      اختر الوسيلة المناسبة وانسخ رقم الحساب أو المحفظة بضغطة واحدة.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {paymentChannels.map((ch) => {
                    const isPicked = selectedChannel?.id === ch.id;
                    return (
                      <div
                        key={ch.id}
                        onClick={() => setSelectedChannelId(ch.id)}
                        className={`p-3.5 rounded-2xl border transition-colors cursor-pointer space-y-2 ${
                          isPicked
                            ? 'bg-cyan-950/25 border-cyan-500/70'
                            : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white">{ch.title}</div>
                            <div className="text-[11px] text-neutral-400 mt-0.5">
                              المستفيد: {ch.accountHolder}
                              {ch.ibanOrCode ? ` · ${ch.ibanOrCode}` : ''}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-bold shrink-0 ${
                              isPicked ? 'text-cyan-300' : 'text-neutral-500'
                            }`}
                          >
                            {isPicked ? 'محددة ✓' : 'تحديد'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-neutral-800/70">
                          <span
                            dir="ltr"
                            className="text-xs sm:text-sm font-mono font-black text-emerald-300 select-all"
                          >
                            {ch.accountNumber}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyText(ch.accountNumber, ch.title);
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
                          >
                            <i className="fa-solid fa-copy text-cyan-400 text-[11px]" />
                            <span>نسخ الرقم</span>
                          </button>
                        </div>

                        {ch.note && (
                          <p className="text-[10px] text-neutral-400 leading-relaxed">{ch.note}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Section 3: Order Form & WhatsApp Receipt */}
              <section className="space-y-3 pt-2 border-t border-neutral-800/80">
                <div>
                  <h3 className="text-sm font-black text-white">
                    03. تأكيد الطلب وإرسال الإيصال عبر واتساب
                  </h3>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    الباقة المختارة:{' '}
                    <span className="text-amber-300 font-bold">
                      {selectedPackage.title} ({selectedPackage.durationLabel} ·{' '}
                      {selectedPackage.priceLabel})
                    </span>
                  </p>
                </div>

                <form onSubmit={handleCreateOrder} className="space-y-3">
                  {formError && (
                    <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/60 text-xs font-bold text-rose-200">
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1">
                        الاسم الكامل / المسؤول *
                      </label>
                      <input
                        type="text"
                        required
                        value={merchantName}
                        onChange={(e) => setMerchantName(e.target.value)}
                        placeholder="مثال: أحمد علي / مسؤول المبيعات"
                        className="w-full min-h-[44px] bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-amber-400 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1">
                        اسم المحل، النشاط، أو الشركة *
                      </label>
                      <input
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="مثال: متجر النخبة / معرض القمة"
                        className="w-full min-h-[44px] bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-amber-400 focus:outline-hidden"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1">
                        رقم التواصل / الواتساب *
                      </label>
                      <input
                        type="tel"
                        inputMode="tel"
                        dir="ltr"
                        required
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="730344734"
                        className="w-full min-h-[44px] bg-neutral-900 text-white text-xs font-mono rounded-xl px-3 py-2 border border-neutral-800 focus:border-amber-400 focus:outline-hidden text-left"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1">
                        رقم الحوالة / المرجع (اختياري)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={transferReference}
                        onChange={(e) => setTransferReference(e.target.value)}
                        placeholder="رقم العملية أو الإشعار البنكي"
                        className="w-full min-h-[44px] bg-neutral-900 text-white text-xs font-mono rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-400 focus:outline-hidden text-left"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-300 mb-1">
                      تفاصيل المنتج أو الفيديو المراد ترويجه (اختياري)
                    </label>
                    <input
                      type="text"
                      value={targetItemNote}
                      onChange={(e) => setTargetItemNote(e.target.value)}
                      placeholder="مثال: تثبيت إعلان أجهزة طبية / ترويج مقطع عرض المتجر"
                      className="w-full min-h-[44px] bg-neutral-900 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-cyan-400 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <a
                      href="https://sarix-dev.github.io/sari-x/privacy.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300 underline py-1"
                    >
                      <span>الاطلاع على ضوابط الإعلانات وسياسة الخصوصية</span>
                      <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" />
                    </a>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs sm:text-sm cursor-pointer transition-colors"
                  >
                    حفظ الطلب وتجهيز رسالة واتساب والإيصال
                  </button>
                </form>
              </section>
            </>
          )}

          {activeTab === 'orders_admin' && (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-800">
                <div className="text-xs text-neutral-300">
                  إجمالي الطلبات: <strong className="text-white">{orders.length}</strong> · قيد
                  المراجعة: <strong className="text-amber-300">{pendingCount}</strong> · مفعّل:{' '}
                  <strong className="text-emerald-300">{activeCount}</strong>
                </div>

                <div className="flex items-center gap-1.5">
                  {(['all', 'pending', 'active', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                        statusFilter === st
                          ? 'bg-cyan-500 text-black'
                          : 'bg-neutral-900 text-neutral-300 border border-neutral-800'
                      }`}
                    >
                      {st === 'all' ? 'الكل' : ORDER_STATUS_META[st].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Admin Unlock / Controls */}
              <div className="p-3.5 rounded-2xl bg-neutral-900/70 border border-neutral-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-white">
                      إدارة وتفعيل طلبات التجار والمعلنين
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      {isAdminUnlocked
                        ? 'وضع الإدارة مفتوح: يمكنك تفعيل الطلبات وتحديث بيانات الدفع.'
                        : 'أدخل رمز الإدارة لتفعيل الطلبات أو تعديل الحسابات البنكية.'}
                    </div>
                  </div>
                  {isAdminUnlocked && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingChannels((prev) => !prev)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-bold text-cyan-300 cursor-pointer"
                      >
                        {isEditingChannels ? 'إغلاق تعديل الحسابات' : 'تعديل الحسابات والواتساب'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAdminUnlocked(false)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-neutral-300 cursor-pointer"
                      >
                        قفل الإدارة
                      </button>
                    </div>
                  )}
                </div>

                {!isAdminUnlocked && (
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        id="sari_merchant_admin_pin_field"
                        name="sari_merchant_admin_pin_field"
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-form-type="other"
                        value={adminPinInput}
                        onChange={(e) => {
                          setAdminPinInput(e.target.value);
                          if (adminPinError) setAdminPinError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleUnlockAdmin();
                          }
                        }}
                        placeholder="أدخل الرمز (2026)"
                        className={`w-full min-h-[44px] bg-neutral-950 text-white text-sm sm:text-xs font-mono rounded-xl pl-14 pr-3 py-2 border border-neutral-800 focus:border-cyan-500 focus:outline-hidden text-left ${
                          showAdminPin ? '' : 'sari-pin-masked'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPin((prev) => !prev)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 px-2 py-1 rounded-md text-[10px] font-bold text-neutral-400 hover:text-white cursor-pointer"
                        aria-label={showAdminPin ? 'إخفاء الرمز' : 'إظهار الرمز'}
                      >
                        {showAdminPin ? 'إخفاء' : 'إظهار'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleUnlockAdmin}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer shrink-0"
                    >
                      فتح الإدارة
                    </button>
                  </div>
                )}

                {adminPinError && (
                  <p className="text-[11px] font-bold text-rose-400">{adminPinError}</p>
                )}

                {/* Admin Payment Channels Editor */}
                {isAdminUnlocked && isEditingChannels && (
                  <form
                    onSubmit={handleSavePaymentChannels}
                    className="pt-3 border-t border-neutral-800 space-y-3"
                  >
                    <div>
                      <label className="block text-[11px] font-bold text-neutral-300 mb-1">
                        رقم واتساب الإدارة لاستقبال الطلبات والإيصالات
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={whatsappDraft}
                        onChange={(e) => setWhatsappDraft(e.target.value)}
                        className="w-full min-h-[40px] bg-neutral-950 text-white text-xs font-mono rounded-xl px-3 py-1.5 border border-neutral-700 text-left"
                      />
                    </div>

                    {channelsDraft.map((ch, idx) => (
                      <div
                        key={ch.id}
                        className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2"
                      >
                        <div className="text-[11px] font-bold text-cyan-300">{ch.title}</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={ch.accountHolder}
                            onChange={(e) => {
                              const next = [...channelsDraft];
                              next[idx] = { ...ch, accountHolder: e.target.value };
                              setChannelsDraft(next);
                            }}
                            placeholder="اسم المستفيد"
                            className="min-h-[38px] bg-neutral-900 text-white text-xs rounded-lg px-2.5 border border-neutral-700"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={ch.accountNumber}
                            onChange={(e) => {
                              const next = [...channelsDraft];
                              next[idx] = { ...ch, accountNumber: e.target.value };
                              setChannelsDraft(next);
                            }}
                            placeholder="رقم الحساب أو المحفظة"
                            className="min-h-[38px] bg-neutral-900 text-emerald-300 text-xs font-mono rounded-lg px-2.5 border border-neutral-700 text-left"
                          />
                        </div>
                      </div>
                    ))}

                    <button
                      type="submit"
                      className="w-full min-h-[42px] py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
                    >
                      حفظ وتحديث وسائل الدفع
                    </button>
                  </form>
                )}
              </div>

              {/* Orders List */}
              {filteredOrders.length === 0 ? (
                <div className="p-8 rounded-2xl bg-neutral-900/50 border border-neutral-800 text-center space-y-2">
                  <p className="text-xs font-bold text-neutral-300">
                    لا توجد طلبات مسجّلة في هذه الفئة بعد.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('order')}
                    className="px-4 py-2 rounded-xl bg-amber-400 text-black font-black text-xs cursor-pointer"
                  >
                    إنشاء طلب إعلان جديد
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((order) => {
                    const meta = ORDER_STATUS_META[order.status];
                    const waUrl = buildMerchantOrderWhatsAppUrl(order, adminWhatsAppPhone);
                    return (
                      <div
                        key={order.id}
                        className="p-3.5 rounded-2xl bg-neutral-900/75 border border-neutral-800 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black text-white">
                              {order.businessName} ·{' '}
                              <span className="text-neutral-400 font-bold">
                                {order.merchantName}
                              </span>
                            </div>
                            <div className="text-[11px] text-neutral-400 mt-0.5">
                              {order.id} · {order.packageTitle} · {order.durationLabel} ·{' '}
                              {order.priceLabel}
                            </div>
                          </div>
                          <span className={`text-xs font-black shrink-0 ${meta.textColor}`}>
                            {meta.label}
                          </span>
                        </div>

                        <div className="text-[11px] text-neutral-300 space-y-0.5">
                          <div>
                            التواصل:{' '}
                            <span dir="ltr" className="font-mono text-cyan-300">
                              {order.contactPhone}
                            </span>{' '}
                            · الدفع: {order.paymentChannelTitle}
                            {order.transferReference ? ` · مرجع: ${order.transferReference}` : ''}
                          </div>
                          {order.targetItemNote && (
                            <div className="text-neutral-400">
                              التفاصيل: {order.targetItemNote}
                            </div>
                          )}
                          {order.adminNote && (
                            <div className="text-emerald-300 font-bold">
                              ملاحظة الإدارة: {order.adminNote}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-800/80">
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5"
                          >
                            <i className="fa-brands fa-whatsapp" />
                            <span>إرسال / متابعة واتساب</span>
                          </a>

                          {isAdminUnlocked && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUpdateOrderStatus(order.id, 'active')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer"
                              >
                                تفعيل الطلب ✓
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateOrderStatus(order.id, 'pending')}
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-300 text-[11px] font-bold cursor-pointer"
                              >
                                مراجعة
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateOrderStatus(order.id, 'rejected')}
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-rose-300 text-[11px] font-bold cursor-pointer"
                              >
                                رفض
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOrderNoteId(
                                    editingOrderNoteId === order.id ? null : order.id
                                  );
                                  setOrderNoteDraft(order.adminNote || '');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-800 text-cyan-300 text-[11px] font-bold cursor-pointer"
                              >
                                ملاحظة
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteOrder(order.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-rose-400 text-[11px] cursor-pointer"
                              >
                                حذف
                              </button>
                            </>
                          )}
                        </div>

                        {isAdminUnlocked && editingOrderNoteId === order.id && (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={orderNoteDraft}
                              onChange={(e) => setOrderNoteDraft(e.target.value)}
                              placeholder="اكتب ملاحظة للتاجر (مثال: تم التفعيل لمدة 30 يوماً)"
                              className="flex-1 min-h-[38px] bg-neutral-950 text-white text-xs rounded-lg px-2.5 border border-neutral-700"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateOrderStatus(order.id, order.status, orderNoteDraft)
                              }
                              className="min-h-[38px] px-3 rounded-lg bg-cyan-500 text-black text-xs font-black cursor-pointer"
                            >
                              حفظ
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
