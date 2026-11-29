import React, { useEffect, useState } from 'react';
import { auditComplianceText } from './SariZeroBanEngine.tsx';

export interface CompliantGateConfig {
  id: string;
  gateTitle: string;
  categoryLabel: string;
  dealerDisplayName: string;
  platformBadge: string;
  accessCode: string;
  isLockedToDealer: boolean;
  isActive: boolean;
}

export interface CompliantListing {
  id: string;
  gateId: string;
  dealerName: string;
  platformBadge: string;
  vehicleTitle: string;
  compatibilityNote: string;
  priceAndContact: string;
  createdAt: string;
}

export const SAFE_GATES_STORAGE_KEY = 'sari_x_compliant_auto_gates_v1';
export const SAFE_GATES_UPDATED_EVENT = 'sari_x_compliant_auto_gates_updated';

// قائمة كلمات محظورة في مسميات البوابات والشارات لتجنب ادعاء الصفة الرسمية للشركات المصنعة
const RESTRICTED_CLAIM_WORDS = [
  'الوكيل الرسمي',
  'الشركة الأم',
  'الممثل الرسمي',
  'فرع رسمي',
  'official',
  'authorized factory',
];

const MANDATORY_DISCLAIMER =
  'إشعار استقلالية: منصة ساري X منصة عرض وتواصل مستقلة مفتوحة لجميع المجالات والأنشطة؛ كل مشترك مسؤول عن عروضه ونشاطه في مجاله ولا تتبع المنصة أو تمثل أي شركة مصنّعة.';

const UNIFIED_BADGE = 'معرض أو موزع مستقل معتمد لدى ساري X';

const INITIAL_FIVE_GATES: CompliantGateConfig[] = [
  {
    id: 'GATE-01',
    gateTitle: 'قطاع السيارات والمركبات',
    categoryLabel: 'السيارات، المعارض المستقلة، والدفع الرباعي',
    dealerDisplayName: 'معرض القمة للسيارات الفاخرة',
    platformBadge: UNIFIED_BADGE,
    accessCode: 'SARI-DLR-01',
    isLockedToDealer: true,
    isActive: true,
  },
  {
    id: 'GATE-02',
    gateTitle: 'قطاع الإلكترونيات والاتصالات',
    categoryLabel: 'الأجهزة الذكية، الحواسيب، والتقنيات',
    dealerDisplayName: 'مركز التقنية المستقل',
    platformBadge: UNIFIED_BADGE,
    accessCode: 'SARI-DLR-02',
    isLockedToDealer: true,
    isActive: true,
  },
  {
    id: 'GATE-03',
    gateTitle: 'قطاع المتاجر والمنتجات المتنوعة',
    categoryLabel: 'العطور، الإكسسوارات، والأزياء',
    dealerDisplayName: 'متجر النخبة المستقل',
    platformBadge: UNIFIED_BADGE,
    accessCode: 'SARI-DLR-03',
    isLockedToDealer: true,
    isActive: true,
  },
  {
    id: 'GATE-04',
    gateTitle: 'قطاع الخدمات والأعمال والمشاريع',
    categoryLabel: 'الخدمات المهنية، الصيانة، والعقارات',
    dealerDisplayName: 'مؤسسة الحلول المستقلة',
    platformBadge: UNIFIED_BADGE,
    accessCode: 'SARI-DLR-04',
    isLockedToDealer: true,
    isActive: true,
  },
  {
    id: 'GATE-05',
    gateTitle: 'قطاع التجهيزات والقطع المتوافقة',
    categoryLabel: 'تجهيزات وقطع وأنشطة مخصصة متعددة المجالات',
    dealerDisplayName: 'مركز التجهيزات والأداء',
    platformBadge: UNIFIED_BADGE,
    accessCode: 'SARI-DLR-05',
    isLockedToDealer: true,
    isActive: true,
  },
];

function containsUnsafeOfficialClaim(text: string): boolean {
  const lower = text.toLowerCase();
  if (RESTRICTED_CLAIM_WORDS.some((word) => lower.includes(word.toLowerCase()))) {
    return true;
  }
  return !auditComplianceText(text, true).ok;
}

function readStoredSafeGates(): {
  gates: CompliantGateConfig[];
  listings: CompliantListing[];
} {
  try {
    const saved = localStorage.getItem(SAFE_GATES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        gates:
          Array.isArray(parsed.gates) && parsed.gates.length > 0
            ? parsed.gates
            : INITIAL_FIVE_GATES,
        listings: Array.isArray(parsed.listings) ? parsed.listings : [],
      };
    }
  } catch {
    // Ignore storage read error
  }
  return { gates: INITIAL_FIVE_GATES, listings: [] };
}

interface SariCompliantAutoGatesProps {
  showOwnerControls?: boolean;
  onNotify?: (msg: string) => void;
}

export const SariCompliantAutoGates: React.FC<SariCompliantAutoGatesProps> = ({
  showOwnerControls = true,
  onNotify,
}) => {
  const [gates, setGates] = useState<CompliantGateConfig[]>(
    () => readStoredSafeGates().gates
  );
  const [listings, setListings] = useState<CompliantListing[]>(
    () => readStoredSafeGates().listings
  );

  const [selectedGateId, setSelectedGateId] = useState<string>(INITIAL_FIVE_GATES[0].id);

  // حقول المالك لتخصيص البوابة مع فلتر الحماية القانونية
  const [ownerEditTitle, setOwnerEditTitle] = useState<string>('');
  const [ownerEditDealer, setOwnerEditDealer] = useState<string>('');
  const [ownerEditCode, setOwnerEditCode] = useState<string>('');

  // حقول النشر للمعرض/الموزع المعتمد
  const [dealerCodeInput, setDealerCodeInput] = useState<string>('');
  const [vehicleTitle, setVehicleTitle] = useState<string>('');
  const [compatibilityNote, setCompatibilityNote] = useState<string>('');
  const [priceAndContact, setPriceAndContact] = useState<string>('');
  const [acceptedLegalTerms, setAcceptedLegalTerms] = useState<boolean>(false);

  const [alertMessage, setAlertMessage] = useState<{ text: string; isError?: boolean } | null>(
    null
  );

  useEffect(() => {
    const handleSync = () => {
      const latest = readStoredSafeGates();
      setGates(latest.gates);
      setListings(latest.listings);
    };
    window.addEventListener(SAFE_GATES_UPDATED_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(SAFE_GATES_UPDATED_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const persistSafeState = (
    nextGates: CompliantGateConfig[],
    nextListings: CompliantListing[]
  ) => {
    try {
      localStorage.setItem(
        SAFE_GATES_STORAGE_KEY,
        JSON.stringify({ gates: nextGates, listings: nextListings })
      );
      window.dispatchEvent(new Event(SAFE_GATES_UPDATED_EVENT));
    } catch {
      // Ignore storage write error
    }
  };

  const currentGate = gates.find((g) => g.id === selectedGateId) || gates[0];

  const handleOwnerUpdateGate = () => {
    setAlertMessage(null);
    if (!currentGate) return;

    const proposedTitle = ownerEditTitle.trim() || currentGate.gateTitle;
    const proposedDealer = ownerEditDealer.trim() || currentGate.dealerDisplayName;

    // فحص الحماية القانونية لمنع عبارات الانتحال أو الوكالة الرسمية للشركة المصنعة
    if (
      containsUnsafeOfficialClaim(proposedTitle) ||
      containsUnsafeOfficialClaim(proposedDealer)
    ) {
      setAlertMessage({
        text: 'تنبيه حماية المتجر: يُمنع استخدام عبارة (الوكيل الرسمي / الممثل الرسمي) لتجنب بلاغات العلامات التجارية. استخدم اسم المعرض أو الفئة فقط.',
        isError: true,
      });
      return;
    }

    const nextGates = gates.map((g) =>
      g.id === currentGate.id
        ? {
            ...g,
            gateTitle: proposedTitle,
            dealerDisplayName: proposedDealer,
            accessCode: ownerEditCode.trim() || g.accessCode,
          }
        : g
    );

    setGates(nextGates);
    persistSafeState(nextGates, listings);
    setOwnerEditTitle('');
    setOwnerEditDealer('');
    setOwnerEditCode('');
    const msg = 'تم حفظ إعدادات البوابة بنجاح وفق معايير حماية المتاجر.';
    setAlertMessage({ text: msg });
    onNotify?.(msg);
  };

  const handleToggleGateActive = () => {
    if (!currentGate) return;
    const nextGates = gates.map((g) =>
      g.id === currentGate.id ? { ...g, isActive: !g.isActive } : g
    );
    setGates(nextGates);
    persistSafeState(nextGates, listings);
    const msg = currentGate.isActive
      ? 'تم إيقاف البوابة مؤقتاً.'
      : 'تم تفعيل البوابة للعرض والنشر.';
    setAlertMessage({ text: msg });
    onNotify?.(msg);
  };

  const handlePublishListing = (e: React.FormEvent) => {
    e.preventDefault();
    setAlertMessage(null);

    if (!currentGate || !currentGate.isActive) {
      setAlertMessage({ text: 'هذه البوابة موقوفة حالياً من الإدارة.', isError: true });
      return;
    }

    if (
      currentGate.isLockedToDealer &&
      dealerCodeInput.trim() !== currentGate.accessCode
    ) {
      setAlertMessage({
        text: 'غير مصرح بالنشر: الرمز المدخل لا يطابق رمز المعرض/الموزع المعتمد لهذه البوابة.',
        isError: true,
      });
      return;
    }

    if (!acceptedLegalTerms) {
      setAlertMessage({
        text: 'يجب الموافقة على إقرار الملكية والمسؤولية القانونية للصور والبيانات قبل النشر.',
        isError: true,
      });
      return;
    }

    if (!vehicleTitle.trim()) {
      setAlertMessage({ text: 'أدخل اسم المركبة أو القطعة المعروضة.', isError: true });
      return;
    }

    if (containsUnsafeOfficialClaim(vehicleTitle)) {
      setAlertMessage({
        text: 'يرجى صياغة العنوان بوصف المركبة أو التوافق دون ادعاء تمثيل الشركة المصنّعة رسمياً.',
        isError: true,
      });
      return;
    }

    const item: CompliantListing = {
      id: `LST-${Date.now().toString().slice(-5)}`,
      gateId: currentGate.id,
      dealerName: currentGate.dealerDisplayName,
      platformBadge: currentGate.platformBadge,
      vehicleTitle: vehicleTitle.trim(),
      compatibilityNote:
        compatibilityNote.trim() || 'عرض خاص عبر المعرض المعتمد لدى منصة ساري X',
      priceAndContact: priceAndContact.trim() || 'التواصل المباشر مع المعرض',
      createdAt: new Date().toLocaleTimeString('ar-YE', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextListings = [item, ...listings];
    setListings(nextListings);
    persistSafeState(gates, nextListings);
    setVehicleTitle('');
    setCompatibilityNote('');
    setPriceAndContact('');
    const msg = 'تم نشر العرض وتوثيق مسؤولية الناشر بنجاح ✓';
    setAlertMessage({ text: msg });
    onNotify?.(msg);
  };

  const gateListings = listings.filter((l) => l.gateId === currentGate?.id);

  return (
    <div
      dir="rtl"
      className="bg-zinc-950 text-white p-4 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-4 text-xs"
    >
      {/* إخلاء المسؤولية الإلزامي لحماية التطبيق في Google Play و App Store */}
      <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-3 space-y-1">
        <p className="font-bold text-amber-300">حماية العلامات التجارية وإخلاء المسؤولية</p>
        <p className="text-[11px] text-zinc-300 leading-relaxed">{MANDATORY_DISCLAIMER}</p>
      </div>

      {/* شريط بوابات القطاعات المفتوحة */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {gates.map((g, idx) => (
          <button
            key={g.id}
            type="button"
            onClick={() => {
              setSelectedGateId(g.id);
              setAlertMessage(null);
            }}
            className={`px-3 py-2 rounded-xl font-bold border shrink-0 cursor-pointer ${
              currentGate?.id === g.id
                ? 'bg-amber-500 text-black border-amber-500'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800'
            }`}
          >
            قطاع {idx + 1}
          </button>
        ))}
      </div>

      {currentGate && (
        <>
          {/* بطاقة تعريف البوابة الحالية */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-amber-300">{currentGate.gateTitle}</h4>
              <span className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[10px] shrink-0">
                {UNIFIED_BADGE}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">{currentGate.categoryLabel}</p>
            <p className="text-[11px] text-zinc-300">
              الجهة المعتمدة للنشر: <strong>{currentGate.dealerDisplayName}</strong>
            </p>
            {!currentGate.isActive && (
              <p className="text-[11px] text-rose-400 font-bold">
                تنبيه: هذه البوابة موقوفة حالياً.
              </p>
            )}
          </div>

          {/* إعدادات المالك مع فلتر منع المخالفات */}
          {showOwnerControls && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-bold text-zinc-200">ضبط البوابة (مع فلتر الحماية القانونية):</p>
                <button
                  type="button"
                  onClick={handleToggleGateActive}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                    currentGate.isActive
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                  }`}
                >
                  {currentGate.isActive ? 'نشطة ✓' : 'موقوفة ⏸'}
                </button>
              </div>
              <input
                type="text"
                value={ownerEditTitle}
                onChange={(e) => setOwnerEditTitle(e.target.value)}
                placeholder="عنوان البوابة (حسب الفئة أو المعرض)..."
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={ownerEditDealer}
                  onChange={(e) => setOwnerEditDealer(e.target.value)}
                  placeholder="اسم المعرض / الموزع..."
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
                />
                <input
                  type="text"
                  value={ownerEditCode}
                  onChange={(e) => setOwnerEditCode(e.target.value)}
                  placeholder="رمز النشر الخاص..."
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>
              <button
                type="button"
                onClick={handleOwnerUpdateGate}
                className="bg-zinc-800 hover:bg-zinc-700 text-amber-300 font-bold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                حفظ الإعدادات الآمنة
              </button>
            </div>
          )}

          {/* نموذج النشر المقيد بالرمز والإقرار القانوني */}
          <form
            onSubmit={handlePublishListing}
            className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 space-y-2.5"
          >
            <p className="font-bold text-cyan-300">نشر عرض في البوابة (للمعرض المعتمد فقط):</p>

            <input
              type="password"
              value={dealerCodeInput}
              onChange={(e) => setDealerCodeInput(e.target.value)}
              placeholder={`أدخل رمز البوابة (الافتراضي: ${currentGate.accessCode})`}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={vehicleTitle}
              onChange={(e) => setVehicleTitle(e.target.value)}
              placeholder="اسم السيارة / الفئة / القطعة المتوافقة..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={compatibilityNote}
              onChange={(e) => setCompatibilityNote(e.target.value)}
              placeholder="المواصفات أو ملاحظة التوافق..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={priceAndContact}
              onChange={(e) => setPriceAndContact(e.target.value)}
              placeholder="السعر / وسيلة التواصل..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedLegalTerms}
                onChange={(e) => setAcceptedLegalTerms(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                أقرّ بصفتي الناشر المعتمد بملكيتي لحقوق الصور والبيانات المنشورة، وأن هذا العرض
                يمثل معرضي المستقل ولا ينتحل الصفة الرسمية للشركة المصنّعة.
              </span>
            </label>

            <button
              type="submit"
              className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2 rounded-xl cursor-pointer"
            >
              نشر العرض الموثّق
            </button>
          </form>

          {alertMessage && (
            <p
              className={
                alertMessage.isError
                  ? 'text-rose-400 font-semibold'
                  : 'text-emerald-400 font-semibold'
              }
            >
              {alertMessage.text}
            </p>
          )}

          {/* العروض المنشورة */}
          {gateListings.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold text-zinc-300">العروض الموثّقة ({gateListings.length}):</p>
              {gateListings.map((lst) => (
                <div
                  key={lst.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{lst.dealerName}</span>
                    <span className="text-[10px] text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                      {lst.platformBadge}
                    </span>
                  </div>
                  <p className="font-semibold text-amber-300">{lst.vehicleTitle}</p>
                  <p className="text-zinc-300">{lst.compatibilityNote}</p>
                  <div className="flex justify-between text-[10px] text-zinc-500 pt-1">
                    <span>{lst.priceAndContact}</span>
                    <span>{lst.createdAt}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SariCompliantAutoGates;
