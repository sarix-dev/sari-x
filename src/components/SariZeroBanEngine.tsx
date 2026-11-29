import React, { useEffect, useMemo, useState } from 'react';

export type SubscriptionStatus = 'نشط' | 'قارب على الانتهاء' | 'معلّق';

export interface PartnerGate {
  id: string;
  slotNumber: number;
  gateLabel: string;
  categoryName: string;
  partnerEntity: string;
  trustBadge: string;
  accessKey: string;
  subscriptionStatus?: SubscriptionStatus;
  isOpen: boolean;
}

export interface PartnerOffer {
  id: string;
  gateId: string;
  partnerEntity: string;
  trustBadge: string;
  title: string;
  specSummary: string;
  contactLine: string;
  publishedAt: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  detail: string;
  timestamp: string;
}

export const ZERO_BAN_STORAGE_KEY = 'sari_x_zero_ban_vault_v1';
export const ZERO_BAN_UPDATED_EVENT = 'sari_x_zero_ban_updated';

// قائمة العلامات المصنّعة والعبارات التي ترفع خطر البلاغات والحظر في المتاجر
export const PROTECTED_OEM_TERMS = [
  'mercedes',
  'mercedes-benz',
  'مرسيدس',
  'amg',
  'إيه إم جي',
  'maybach',
  'مايباخ',
  'brabus',
  'برابوس',
  'akrapovic',
  'أكرابوفيك',
  'bmw',
  'بي إم دبليو',
  'porsche',
  'بورش',
  'toyota',
  'تويوتا',
  'volkswagen',
  'فولكس',
  'vw',
  'audi',
  'أودي',
  'golf r',
  'gt3',
  'g63',
  's680',
  'شاص',
  'لاندكروزر',
  'land cruiser',
  'rolex',
  'رولكس',
  'iwc',
  'tom ford',
  'توم فورد',
  'iphone',
  'آيفون',
  'apple',
  'أبل',
  'dji',
  'mbux',
  'pirelli',
  'بيريللي',
  'petronas',
  'فورمولا',
  'formula',
  'f1',
  'بطولة',
  'بطولات',
];

const FORBIDDEN_AFFILIATION_TERMS = [
  'الوكيل الرسمي',
  'الممثل الرسمي',
  'شريك رسمي',
  'الشركة الأم',
  'الراعي الماسي',
  'diamond sponsor',
  'official partner',
  'authorized factory',
  'شركات مدمجة',
  'الرسمي',
  'الرسمية',
  'وكالة',
  'الوكالة',
];

const PLATFORM_DISCLAIMER =
  'إخلاء مسؤولية واستقلالية: منصة ساري X منصة عرض وتواصل مستقلة مفتوحة لجميع المجالات والأنشطة؛ كل مشترك مسؤول عن عروضه ونشاطه في مجاله ولا تتبع المنصة أو تمثل أي شركة مصنّعة.';

const UNIFIED_INDEPENDENT_BADGE = 'معرض أو موزع مستقل معتمد لدى ساري X';

const DEFAULT_GATES: PartnerGate[] = [
  {
    id: 'PG-1',
    slotNumber: 1,
    gateLabel: 'بوابة السيارات والمركبات',
    categoryName: 'السيارات، المعارض المستقلة، والدفع الرباعي',
    partnerEntity: 'معرض القمة المستقل',
    trustBadge: UNIFIED_INDEPENDENT_BADGE,
    accessKey: 'SX-G1-2026',
    subscriptionStatus: 'نشط',
    isOpen: true,
  },
  {
    id: 'PG-2',
    slotNumber: 2,
    gateLabel: 'بوابة الإلكترونيات والاتصالات',
    categoryName: 'الأجهزة الذكية، الحواسيب، والتقنيات',
    partnerEntity: 'مركز التقنية المستقل',
    trustBadge: UNIFIED_INDEPENDENT_BADGE,
    accessKey: 'SX-G2-2026',
    subscriptionStatus: 'نشط',
    isOpen: true,
  },
  {
    id: 'PG-3',
    slotNumber: 3,
    gateLabel: 'بوابة المتاجر والمنتجات المتنوعة',
    categoryName: 'العطور، الإكسسوارات، الأزياء، والمنتجات العامة',
    partnerEntity: 'متجر النخبة التجاري المستقل',
    trustBadge: UNIFIED_INDEPENDENT_BADGE,
    accessKey: 'SX-G3-2026',
    subscriptionStatus: 'نشط',
    isOpen: true,
  },
  {
    id: 'PG-4',
    slotNumber: 4,
    gateLabel: 'بوابة الخدمات والأعمال والمشاريع',
    categoryName: 'الخدمات المهنية، الصيانة، العقارات، والاستشارات',
    partnerEntity: 'مؤسسة الحلول المستقلة',
    trustBadge: UNIFIED_INDEPENDENT_BADGE,
    accessKey: 'SX-G4-2026',
    subscriptionStatus: 'نشط',
    isOpen: true,
  },
  {
    id: 'PG-5',
    slotNumber: 5,
    gateLabel: 'بوابة التجهيزات والأنشطة المفتوحة',
    categoryName: 'تجهيزات، قطع، وأنشطة مخصصة متعددة المجالات',
    partnerEntity: 'مركز التجهيزات والأنشطة المفتوحة',
    trustBadge: UNIFIED_INDEPENDENT_BADGE,
    accessKey: 'SX-G5-2026',
    subscriptionStatus: 'نشط',
    isOpen: true,
  },
];

const INITIAL_AUDIT_LOGS: AuditEntry[] = [
  {
    id: 'AUD-INIT',
    action: 'تفعيل درع الحماية',
    detail: 'تمت تهيئة بوابات السوق المفتوحة وإشعار الاستقلالية القانوني.',
    timestamp: 'الآن',
  },
];

// فحص النص ومنع أي ادعاء رسمي أو أسماء مصنّعين في الهوية والعناوين الإدارية
export function auditComplianceText(
  input: string,
  strictOemCheck: boolean
): {
  ok: boolean;
  reason?: string;
} {
  const lower = input.toLowerCase();

  for (const term of FORBIDDEN_AFFILIATION_TERMS) {
    if (lower.includes(term.toLowerCase())) {
      return {
        ok: false,
        reason: `تم حظر العبارة المقيّدة (${term}) حمايةً لاستقلالية النشاط وتوافقاً مع سياسات المنصة والمتاجر.`,
      };
    }
  }

  if (strictOemCheck) {
    for (const oem of PROTECTED_OEM_TERMS) {
      if (lower.includes(oem.toLowerCase())) {
        return {
          ok: false,
          reason: `تم منع إدراج اسم العلامة المصنّعة (${oem}) في العنوان أو الهوية لحماية التطبيق من مخالفات العلامات التجارية.`,
        };
      }
    }
  }

  return { ok: true };
}

function readStoredZeroBanState(): {
  gates: PartnerGate[];
  offers: PartnerOffer[];
  auditLogs: AuditEntry[];
} {
  try {
    const raw = localStorage.getItem(ZERO_BAN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        gates:
          Array.isArray(parsed.gates) && parsed.gates.length > 0
            ? parsed.gates
            : DEFAULT_GATES,
        offers: Array.isArray(parsed.offers) ? parsed.offers : [],
        auditLogs:
          Array.isArray(parsed.auditLogs) && parsed.auditLogs.length > 0
            ? parsed.auditLogs
            : INITIAL_AUDIT_LOGS,
      };
    }
  } catch {
    // Ignore storage read error
  }
  return { gates: DEFAULT_GATES, offers: [], auditLogs: INITIAL_AUDIT_LOGS };
}

interface SariZeroBanEngineProps {
  initialMode?: 'publish' | 'owner_control' | 'audit';
  onNotify?: (msg: string) => void;
}

export const SariZeroBanEngine: React.FC<SariZeroBanEngineProps> = ({
  initialMode = 'publish',
  onNotify,
}) => {
  const [gates, setGates] = useState<PartnerGate[]>(() => readStoredZeroBanState().gates);
  const [offers, setOffers] = useState<PartnerOffer[]>(() => readStoredZeroBanState().offers);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>(
    () => readStoredZeroBanState().auditLogs
  );

  const [selectedGateId, setSelectedGateId] = useState<string>(DEFAULT_GATES[0].id);
  const [mode, setMode] = useState<'publish' | 'owner_control' | 'audit'>(initialMode);

  // حقول النشر للمعرض أو الموزع أو المشترك المستقل
  const [keyInput, setKeyInput] = useState<string>('');
  const [customSectorInput, setCustomSectorInput] = useState<string>('');
  const [offerTitle, setOfferTitle] = useState<string>('');
  const [specSummary, setSpecSummary] = useState<string>('');
  const [contactLine, setContactLine] = useState<string>('');
  const [confirmedIndependentLiability, setConfirmedIndependentLiability] =
    useState<boolean>(false);

  // حقول تحكم المالك
  const [editGateLabel, setEditGateLabel] = useState<string>('');
  const [editPartnerName, setEditPartnerName] = useState<string>('');
  const [editAccessKey, setEditAccessKey] = useState<string>('');
  const [editSubStatus, setEditSubStatus] = useState<SubscriptionStatus>('نشط');

  const [statusMsg, setStatusMsg] = useState<{ text: string; isErr?: boolean } | null>(null);

  useEffect(() => {
    const handleSync = () => {
      const latest = readStoredZeroBanState();
      setGates(latest.gates);
      setOffers(latest.offers);
      setAuditLogs(latest.auditLogs);
    };
    window.addEventListener(ZERO_BAN_UPDATED_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(ZERO_BAN_UPDATED_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const persistZeroBan = (
    nextGates: PartnerGate[],
    nextOffers: PartnerOffer[],
    nextAudit: AuditEntry[]
  ) => {
    try {
      localStorage.setItem(
        ZERO_BAN_STORAGE_KEY,
        JSON.stringify({ gates: nextGates, offers: nextOffers, auditLogs: nextAudit })
      );
      window.dispatchEvent(new Event(ZERO_BAN_UPDATED_EVENT));
    } catch {
      // Ignore storage write error
    }
  };

  const activeGate = useMemo(
    () => gates.find((g) => g.id === selectedGateId) || gates[0],
    [gates, selectedGateId]
  );

  const buildAuditEntry = (action: string, detail: string): AuditEntry => ({
    id: `AUD-${Date.now().toString().slice(-5)}`,
    action,
    detail,
    timestamp: new Date().toLocaleTimeString('ar-YE', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  });

  const handleSaveOwnerGateConfig = () => {
    setStatusMsg(null);
    if (!activeGate) return;

    const nextLabel = editGateLabel.trim() || activeGate.gateLabel;
    const nextPartner = editPartnerName.trim() || activeGate.partnerEntity;
    const nextKey = editAccessKey.trim() || activeGate.accessKey;

    const labelCheck = auditComplianceText(nextLabel, true);
    if (!labelCheck.ok) {
      setStatusMsg({ text: labelCheck.reason || 'مخالفة في عنوان البوابة.', isErr: true });
      return;
    }

    const partnerCheck = auditComplianceText(nextPartner, true);
    if (!partnerCheck.ok) {
      setStatusMsg({ text: partnerCheck.reason || 'مخالفة في اسم النشاط المستقل.', isErr: true });
      return;
    }

    const nextGates = gates.map((g) =>
      g.id === activeGate.id
        ? {
            ...g,
            gateLabel: nextLabel,
            partnerEntity: nextPartner,
            accessKey: nextKey,
            subscriptionStatus: editSubStatus,
          }
        : g
    );

    const nextAudit = [
      buildAuditEntry(
        'تحديث إعدادات بوابة',
        `تم تحديث ${nextLabel} للمنشأة المستقلة (${nextPartner}).`
      ),
      ...auditLogs.slice(0, 24),
    ];

    setGates(nextGates);
    setAuditLogs(nextAudit);
    persistZeroBan(nextGates, offers, nextAudit);

    setEditGateLabel('');
    setEditPartnerName('');
    setEditAccessKey('');
    const msg = 'تم حفظ إعدادات البوابة بأمان واجتياز فحص الحماية ✓';
    setStatusMsg({ text: msg });
    onNotify?.(msg);
  };

  const handleToggleGateOpen = () => {
    if (!activeGate) return;
    const nextState = !activeGate.isOpen;
    const nextGates = gates.map((g) =>
      g.id === activeGate.id ? { ...g, isOpen: nextState } : g
    );
    const nextAudit = [
      buildAuditEntry(
        nextState ? 'فتح بوابة' : 'إغلاق بوابة',
        `${activeGate.gateLabel} أصبحت ${nextState ? 'نشطة' : 'مغلقة'}.`
      ),
      ...auditLogs.slice(0, 24),
    ];

    setGates(nextGates);
    setAuditLogs(nextAudit);
    persistZeroBan(nextGates, offers, nextAudit);
    const msg = nextState ? 'تم تفعيل البوابة للنشر المقيّد.' : 'تم إغلاق البوابة مؤقتاً.';
    setStatusMsg({ text: msg });
    onNotify?.(msg);
  };

  const handlePublishOffer = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!activeGate || !activeGate.isOpen) {
      setStatusMsg({ text: 'البوابة مغلقة حالياً ولا تقبل النشر.', isErr: true });
      return;
    }

    if (keyInput.trim() !== activeGate.accessKey) {
      const nextAudit = [
        buildAuditEntry('محاولة نشر مرفوضة', `رمز غير صحيح على ${activeGate.gateLabel}.`),
        ...auditLogs.slice(0, 24),
      ];
      setAuditLogs(nextAudit);
      persistZeroBan(gates, offers, nextAudit);
      setStatusMsg({
        text: 'مرفوض: رمز الصلاحية لا يطابق المشترك المستقل المعتمد لهذه البوابة.',
        isErr: true,
      });
      return;
    }

    if (!offerTitle.trim()) {
      setStatusMsg({ text: 'يرجى إدخال عنوان العرض أو الخدمة أو المنتج.', isErr: true });
      return;
    }

    const titleAudit = auditComplianceText(offerTitle, true);
    if (!titleAudit.ok) {
      setStatusMsg({ text: titleAudit.reason || 'صياغة غير مسموحة.', isErr: true });
      return;
    }

    const sectorAudit = auditComplianceText(customSectorInput, true);
    if (!sectorAudit.ok) {
      setStatusMsg({ text: sectorAudit.reason || 'صياغة غير مسموحة في المجال.', isErr: true });
      return;
    }

    if (!confirmedIndependentLiability) {
      setStatusMsg({
        text: 'يجب الموافقة على إقرار الاستقلالية والمسؤولية القانونية للناشر.',
        isErr: true,
      });
      return;
    }

    const sectorPrefix = customSectorInput.trim() ? `[${customSectorInput.trim()}] ` : '';

    const created: PartnerOffer = {
      id: `OFR-${Date.now().toString().slice(-5)}`,
      gateId: activeGate.id,
      partnerEntity: activeGate.partnerEntity,
      trustBadge: UNIFIED_INDEPENDENT_BADGE,
      title: `${sectorPrefix}${offerTitle.trim()}`,
      specSummary: specSummary.trim() || 'عرض منشور عبر معرض أو موزع مستقل معتمد لدى ساري X.',
      contactLine: contactLine.trim() || 'تواصل مباشر مع المشترك المستقل',
      publishedAt: new Date().toLocaleTimeString('ar-YE', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextOffers = [created, ...offers];
    const nextAudit = [
      buildAuditEntry(
        'نشر عرض موثّق',
        `نشر (${created.title}) بواسطة ${activeGate.partnerEntity} في ${activeGate.gateLabel}.`
      ),
      ...auditLogs.slice(0, 24),
    ];

    setOffers(nextOffers);
    setAuditLogs(nextAudit);
    persistZeroBan(gates, nextOffers, nextAudit);

    setCustomSectorInput('');
    setOfferTitle('');
    setSpecSummary('');
    setContactLine('');
    setConfirmedIndependentLiability(false);
    const msg = 'تم النشر وتوثيق العملية في سجل الرقابة بنجاح ✓';
    setStatusMsg({ text: msg });
    onNotify?.(msg);
  };

  const currentGateOffers = offers.filter((o) => o.gateId === activeGate?.id);

  return (
    <div
      dir="rtl"
      className="bg-zinc-950 text-white p-4 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-4 text-xs"
    >
      {/* هوية المنصة وإخلاء المسؤولية القانوني */}
      <div className="bg-zinc-900 border border-amber-500/40 rounded-xl p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-sm text-amber-300">
            بوابة اشتراكات السوق المفتوحة — ساري X
          </span>
          <span className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[10px] shrink-0">
            وضع الحماية نشط
          </span>
        </div>
        <p className="text-[11px] text-zinc-300 leading-relaxed">{PLATFORM_DISCLAIMER}</p>
      </div>

      {/* أزرار التنقل بين النشر، تحكم المالك، وسجل الرقابة */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setMode('publish');
            setStatusMsg(null);
          }}
          className={`py-2 rounded-xl font-bold border cursor-pointer ${
            mode === 'publish'
              ? 'bg-amber-500 text-black border-amber-500'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          النشر المقيّد
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('owner_control');
            setStatusMsg(null);
          }}
          className={`py-2 rounded-xl font-bold border cursor-pointer ${
            mode === 'owner_control'
              ? 'bg-amber-500 text-black border-amber-500'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          تحكم المالك
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('audit');
            setStatusMsg(null);
          }}
          className={`py-2 rounded-xl font-bold border cursor-pointer ${
            mode === 'audit'
              ? 'bg-amber-500 text-black border-amber-500'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          سجل الرقابة
        </button>
      </div>

      {/* اختيار قطاع البوابة المفتوحة */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {gates.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => {
              setSelectedGateId(g.id);
              setStatusMsg(null);
            }}
            className={`px-3 py-2 rounded-xl font-bold border shrink-0 cursor-pointer ${
              activeGate?.id === g.id
                ? 'bg-amber-500 text-black border-amber-500'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800'
            }`}
          >
            قطاع {g.slotNumber}
          </button>
        ))}
      </div>

      {statusMsg && (
        <p
          className={
            statusMsg.isErr
              ? 'text-rose-400 font-semibold'
              : 'text-emerald-400 font-semibold'
          }
        >
          {statusMsg.text}
        </p>
      )}

      {/* بطاقة البوابة الحالية */}
      {activeGate && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-amber-300">{activeGate.gateLabel}</h4>
            <span className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[10px] shrink-0">
              {UNIFIED_INDEPENDENT_BADGE}
            </span>
          </div>
          <p className="text-[11px] text-zinc-400">{activeGate.categoryName}</p>
          <p className="text-[11px] text-zinc-300">
            النشاط المستقل المعتمد: <strong>{activeGate.partnerEntity}</strong> | الاشتراك:{' '}
            <span
              className={
                (activeGate.subscriptionStatus || 'نشط') === 'نشط'
                  ? 'text-emerald-400 font-bold'
                  : (activeGate.subscriptionStatus || 'نشط') === 'قارب على الانتهاء'
                  ? 'text-amber-300 font-bold'
                  : 'text-rose-400 font-bold'
              }
            >
              {activeGate.subscriptionStatus || 'نشط'}
            </span>{' '}
            | الحالة:{' '}
            <span className={activeGate.isOpen ? 'text-emerald-400' : 'text-rose-400'}>
              {activeGate.isOpen ? 'نشطة' : 'مغلقة'}
            </span>
          </p>
        </div>
      )}

      {/* وضع النشر الموثّق للنشاط المستقل */}
      {mode === 'publish' && activeGate && (
        <div className="space-y-3">
          <form
            onSubmit={handlePublishOffer}
            className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2.5"
          >
            <p className="font-bold text-cyan-300">نشر عرض في البوابة (برمز المشترك المستقل المعتمد):</p>

            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={`أدخل رمز البوابة (الافتراضي: ${activeGate.accessKey})`}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={customSectorInput}
              onChange={(e) => setCustomSectorInput(e.target.value)}
              placeholder="المجال أو النشاط المخصص (اختياري: عقارات، تقنية، متجر...)"
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={offerTitle}
              onChange={(e) => setOfferTitle(e.target.value)}
              placeholder="عنوان العرض، المنتج، أو الخدمة..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={specSummary}
              onChange={(e) => setSpecSummary(e.target.value)}
              placeholder="المواصفات أو تفاصيل العرض..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={contactLine}
              onChange={(e) => setContactLine(e.target.value)}
              placeholder="بيانات التواصل المباشر للنشاط..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedIndependentLiability}
                onChange={(e) => setConfirmedIndependentLiability(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                أقرّ بصفتي معرضاً أو موزعاً أو مشتركاً مستقلاً معتمداً لدى ساري X بمسؤوليتي الكاملة عن العرض والمحتوى، وأن المنصة جهة عرض وتواصل مستقلة.
              </span>
            </label>

            <button
              type="submit"
              className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2 rounded-xl cursor-pointer"
            >
              نشر العرض الموثّق
            </button>
          </form>

          {currentGateOffers.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold text-zinc-300">
                العروض المنشورة ({currentGateOffers.length}):
              </p>
              {currentGateOffers.map((ofr) => (
                <div
                  key={ofr.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{ofr.partnerEntity}</span>
                    <span className="text-[10px] text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                      {ofr.trustBadge}
                    </span>
                  </div>
                  <p className="font-semibold text-amber-300">{ofr.title}</p>
                  <p className="text-zinc-300">{ofr.specSummary}</p>
                  <div className="flex justify-between text-[10px] text-zinc-500 pt-1">
                    <span>{ofr.contactLine}</span>
                    <span>{ofr.publishedAt}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* وضع تحكم المالك */}
      {mode === 'owner_control' && activeGate && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="font-bold text-amber-300">إعدادات المالك للبوابة</p>
            <button
              type="button"
              onClick={handleToggleGateOpen}
              className="bg-zinc-800 hover:bg-zinc-700 text-white px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
            >
              {activeGate.isOpen ? 'إغلاق البوابة' : 'فتح البوابة'}
            </button>
          </div>

          <input
            type="text"
            value={editGateLabel}
            onChange={(e) => setEditGateLabel(e.target.value)}
            placeholder="تعديل اسم البوابة (حسب المجال فقط)..."
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={editPartnerName}
              onChange={(e) => setEditPartnerName(e.target.value)}
              placeholder="اسم المعرض أو النشاط المستقل..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />
            <input
              type="text"
              value={editAccessKey}
              onChange={(e) => setEditAccessKey(e.target.value)}
              placeholder="رمز الدخول الجديد..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-400 shrink-0">حالة الاشتراك:</span>
            <select
              value={editSubStatus}
              onChange={(e) => setEditSubStatus(e.target.value as SubscriptionStatus)}
              className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            >
              <option value="نشط">نشط</option>
              <option value="قارب على الانتهاء">قارب على الانتهاء</option>
              <option value="معلّق">معلّق</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleSaveOwnerGateConfig}
            className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2 rounded-xl cursor-pointer"
          >
            حفظ وتطبيق فحص الحماية
          </button>
        </div>
      )}

      {/* وضع سجل الرقابة والحماية */}
      {mode === 'audit' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2 max-h-60 overflow-y-auto no-scrollbar">
          <p className="font-bold text-amber-300">سجل الرقابة والحركات:</p>
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="bg-zinc-950 border border-zinc-800 rounded-lg p-2 space-y-0.5"
            >
              <div className="flex justify-between text-[11px]">
                <span className="font-bold text-cyan-300">{log.action}</span>
                <span className="text-zinc-500">{log.timestamp}</span>
              </div>
              <p className="text-[11px] text-zinc-300">{log.detail}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SariZeroBanEngine;
