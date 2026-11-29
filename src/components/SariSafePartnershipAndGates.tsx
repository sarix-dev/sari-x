import React, { useEffect, useState } from 'react';
import { auditComplianceText, SubscriptionStatus } from './SariZeroBanEngine.tsx';

export interface PartnerApplication {
  id: string;
  businessName: string;
  specialtyCategory: string;
  packageTier: string;
  contactInfo: string;
  notes: string;
  status: 'قيد المراجعة' | 'معتمد ومفعّل';
  subscriptionStatus?: SubscriptionStatus;
  gateCode?: string;
  createdAt: string;
}

export interface SafeGateItem {
  id: string;
  gateNumber: number;
  gateTitle: string;
  categoryLabel: string;
  partnerName: string;
  badgeText: string;
  accessCode: string;
  isActive: boolean;
}

export interface SafeGatePost {
  id: string;
  gateId: string;
  partnerName: string;
  badgeText: string;
  title: string;
  details: string;
  createdAt: string;
}

export const SAFE_PARTNERS_STORAGE_KEY = 'sari_x_safe_partners_and_gates_v1';
export const SAFE_PARTNERS_UPDATED_EVENT = 'sari_x_safe_partners_updated';

// عبارات ممنوعة في العناوين والشارات لمنع ادعاء الصفة الرسمية للشركات المصنّعة
const BLOCKED_OFFICIAL_CLAIMS = [
  'الوكيل الرسمي',
  'الممثل الرسمي',
  'الشركة الأم',
  'فرع رسمي',
  'شريك رسمي',
  'official',
  'authorized dealer',
  'diamond sponsor',
];

const INDEPENDENT_DISCLAIMER =
  'إشعار استقلالية: منصة ساري X منصة عرض وتواصل مستقلة مفتوحة لجميع المجالات والأنشطة؛ كل مشترك مسؤول عن عروضه ونشاطه في مجاله ولا تتبع المنصة أو تمثل أي شركة مصنّعة.';

const STANDARD_INDEPENDENT_BADGE = 'معرض أو موزع مستقل معتمد لدى ساري X';

const INITIAL_SAFE_GATES: SafeGateItem[] = [
  {
    id: 'GATE-1',
    gateNumber: 1,
    gateTitle: 'بوابة السيارات والمركبات',
    categoryLabel: 'السيارات، المعارض، الدفع الرباعي وقطع التجهيز',
    partnerName: 'معرض القمة للسيارات الفاخرة',
    badgeText: STANDARD_INDEPENDENT_BADGE,
    accessCode: 'SARI-PRT-01',
    isActive: true,
  },
  {
    id: 'GATE-2',
    gateNumber: 2,
    gateTitle: 'بوابة الإلكترونيات والاتصالات',
    categoryLabel: 'الأجهزة الذكية، الحواسيب، والتقنيات الحديثة',
    partnerName: 'مركز التقنية الحديثة المستقل',
    badgeText: STANDARD_INDEPENDENT_BADGE,
    accessCode: 'SARI-PRT-02',
    isActive: true,
  },
  {
    id: 'GATE-3',
    gateNumber: 3,
    gateTitle: 'بوابة المتاجر والمنتجات المتنوعة',
    categoryLabel: 'العطور، الإكسسوارات، الساعات، والمستلزمات',
    partnerName: 'متجر النخبة التجاري المستقل',
    badgeText: STANDARD_INDEPENDENT_BADGE,
    accessCode: 'SARI-PRT-03',
    isActive: true,
  },
  {
    id: 'GATE-4',
    gateNumber: 4,
    gateTitle: 'بوابة الخدمات والمشاريع والأعمال',
    categoryLabel: 'الخدمات المهنية، الصيانة، العقارات، والاستشارات',
    partnerName: 'مؤسسة الحلول المتكاملة المستقلة',
    badgeText: STANDARD_INDEPENDENT_BADGE,
    accessCode: 'SARI-PRT-04',
    isActive: true,
  },
  {
    id: 'GATE-5',
    gateNumber: 5,
    gateTitle: 'بوابة التجهيزات والأنشطة المفتوحة',
    categoryLabel: 'إكسسوارات وتجهيزات وأنشطة مخصصة متعددة المجالات',
    partnerName: 'مركز التجهيزات والأنشطة المفتوحة',
    badgeText: STANDARD_INDEPENDENT_BADGE,
    accessCode: 'SARI-PRT-05',
    isActive: true,
  },
];

const PACKAGE_TIERS = [
  'باقة الاشتراك الأساسي للأنشطة والمتاجر',
  'باقة التوسع والترويج التجاري',
  'باقة الظهور المميز المفتوحة',
];

const CATEGORY_OPTIONS = [
  'السيارات والمركبات',
  'الإلكترونيات والاتصالات',
  'التجهيزات والقطع',
  'المتاجر والمنتجات المتنوعة',
  'الخدمات والمشاريع والأعمال',
  'المحتوى والإبداع والفعاليات',
  'مجال مخصص (اكتب نشاطك)',
];

function hasBlockedClaim(value: string): boolean {
  const normalized = value.toLowerCase();
  const hasOfficial = BLOCKED_OFFICIAL_CLAIMS.some((phrase) =>
    normalized.includes(phrase.toLowerCase())
  );
  if (hasOfficial) return true;
  return !auditComplianceText(value, true).ok;
}

function readStoredSafePartners(): {
  applications: PartnerApplication[];
  gates: SafeGateItem[];
  gatePosts: SafeGatePost[];
} {
  try {
    const raw = localStorage.getItem(SAFE_PARTNERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        applications: Array.isArray(parsed.applications) ? parsed.applications : [],
        gates:
          Array.isArray(parsed.gates) && parsed.gates.length > 0
            ? parsed.gates
            : INITIAL_SAFE_GATES,
        gatePosts: Array.isArray(parsed.gatePosts) ? parsed.gatePosts : [],
      };
    }
  } catch {
    // Ignore storage read error
  }
  return { applications: [], gates: INITIAL_SAFE_GATES, gatePosts: [] };
}

interface SariSafePartnershipAndGatesProps {
  initialTab?: 'apply' | 'gates';
  showOwnerReview?: boolean;
  onNotify?: (msg: string) => void;
}

export const SariSafePartnershipAndGates: React.FC<SariSafePartnershipAndGatesProps> = ({
  initialTab = 'apply',
  showOwnerReview = false,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'apply' | 'gates'>(initialTab);

  const [applications, setApplications] = useState<PartnerApplication[]>(
    () => readStoredSafePartners().applications
  );
  const [gates, setGates] = useState<SafeGateItem[]>(() => readStoredSafePartners().gates);
  const [gatePosts, setGatePosts] = useState<SafeGatePost[]>(
    () => readStoredSafePartners().gatePosts
  );

  // نموذج اشتراك نشاط أو متجر أو معرض مستقل في السوق المفتوح
  const [businessName, setBusinessName] = useState<string>('');
  const [specialtyCategory, setSpecialtyCategory] = useState<string>(CATEGORY_OPTIONS[0]);
  const [customCategory, setCustomCategory] = useState<string>('');
  const [packageTier, setPackageTier] = useState<string>(PACKAGE_TIERS[0]);
  const [contactInfo, setContactInfo] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [agreedIndependence, setAgreedIndependence] = useState<boolean>(false);

  // النشر في بوابات المجالات المفتوحة
  const [selectedGateId, setSelectedGateId] = useState<string>(INITIAL_SAFE_GATES[0].id);
  const [codeInput, setCodeInput] = useState<string>('');
  const [listingTitle, setListingTitle] = useState<string>('');
  const [listingDetails, setListingDetails] = useState<string>('');
  const [agreedPostResponsibility, setAgreedPostResponsibility] = useState<boolean>(false);

  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    const handleSync = () => {
      const latest = readStoredSafePartners();
      setApplications(latest.applications);
      setGates(latest.gates);
      setGatePosts(latest.gatePosts);
    };
    window.addEventListener(SAFE_PARTNERS_UPDATED_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(SAFE_PARTNERS_UPDATED_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const persistAll = (
    nextApps: PartnerApplication[],
    nextGates: SafeGateItem[],
    nextPosts: SafeGatePost[]
  ) => {
    try {
      localStorage.setItem(
        SAFE_PARTNERS_STORAGE_KEY,
        JSON.stringify({
          applications: nextApps,
          gates: nextGates,
          gatePosts: nextPosts,
        })
      );
      window.dispatchEvent(new Event(SAFE_PARTNERS_UPDATED_EVENT));
    } catch {
      // Ignore storage write error
    }
  };

  const currentGate = gates.find((g) => g.id === selectedGateId) || gates[0];

  const handleSubmitApplication = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!businessName.trim()) {
      setFeedback({ text: 'يرجى إدخال اسم النشاط، المتجر، أو المعرض المستقل.', error: true });
      return;
    }

    const resolvedCategory =
      specialtyCategory === 'مجال مخصص (اكتب نشاطك)'
        ? customCategory.trim()
        : customCategory.trim() || specialtyCategory;

    if (specialtyCategory === 'مجال مخصص (اكتب نشاطك)' && !customCategory.trim()) {
      setFeedback({ text: 'يرجى كتابة اسم مجالك أو نشاطك المخصص.', error: true });
      return;
    }

    if (
      hasBlockedClaim(businessName) ||
      hasBlockedClaim(notes) ||
      hasBlockedClaim(resolvedCategory)
    ) {
      setFeedback({
        text: 'يرجى استخدام اسم نشاطك أو متجرك المستقل فقط وتجنّب أي عبارات توحي بالتمثيل الرسمي لأي جهة مصنّعة.',
        error: true,
      });
      return;
    }

    if (!agreedIndependence) {
      setFeedback({
        text: 'يجب تأكيد إقرار استقلالية النشاط وتحمّل مسؤولية العروض قبل إرسال الاشتراك.',
        error: true,
      });
      return;
    }

    const newApp: PartnerApplication = {
      id: `APP-${Date.now().toString().slice(-5)}`,
      businessName: businessName.trim(),
      specialtyCategory: resolvedCategory,
      packageTier,
      contactInfo: contactInfo.trim() || 'بيانات تواصل مسجلة',
      notes: notes.trim() || 'اشتراك مستقل في بوابة السوق المفتوحة — ساري X.',
      status: 'قيد المراجعة',
      subscriptionStatus: 'نشط',
      gateCode: `SX-${Date.now().toString().slice(-4)}`,
      createdAt: new Date().toLocaleTimeString('ar-YE', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextApps = [newApp, ...applications];
    setApplications(nextApps);
    persistAll(nextApps, gates, gatePosts);
    setBusinessName('');
    setCustomCategory('');
    setContactInfo('');
    setNotes('');
    setAgreedIndependence(false);
    const msg = 'تم تسجيل اشتراك نشاطك بنجاح وسيتم تفعيله ومراجعته فوراً.';
    setFeedback({ text: msg });
    onNotify?.(msg);
  };

  const handleToggleApproveApplication = (appId: string) => {
    const nextApps = applications.map((app) => {
      if (app.id !== appId) return app;
      const nextStatus: PartnerApplication['status'] =
        app.status === 'قيد المراجعة' ? 'معتمد ومفعّل' : 'قيد المراجعة';
      return { ...app, status: nextStatus };
    });
    setApplications(nextApps);
    persistAll(nextApps, gates, gatePosts);
    const msg = 'تم تحديث حالة الاشتراك بنجاح.';
    setFeedback({ text: msg });
    onNotify?.(msg);
  };

  const handleCycleSubscriptionStatus = (appId: string) => {
    const order: SubscriptionStatus[] = ['نشط', 'قارب على الانتهاء', 'معلّق'];
    const nextApps = applications.map((app) => {
      if (app.id !== appId) return app;
      const curr = app.subscriptionStatus || 'نشط';
      const nextSub = order[(order.indexOf(curr) + 1) % order.length];
      return { ...app, subscriptionStatus: nextSub };
    });
    setApplications(nextApps);
    persistAll(nextApps, gates, gatePosts);
    const msg = 'تم تحديث حالة سريان الاشتراك بنجاح.';
    setFeedback({ text: msg });
    onNotify?.(msg);
  };

  const handleToggleGateActive = () => {
    if (!currentGate) return;
    const nextGates = gates.map((g) =>
      g.id === currentGate.id ? { ...g, isActive: !g.isActive } : g
    );
    setGates(nextGates);
    persistAll(applications, nextGates, gatePosts);
    const msg = currentGate.isActive ? 'تم إيقاف البوابة مؤقتاً.' : 'تم تفعيل البوابة بنجاح.';
    setFeedback({ text: msg });
    onNotify?.(msg);
  };

  const handlePublishInGate = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!currentGate || !currentGate.isActive) {
      setFeedback({ text: 'هذه البوابة متوقفة حالياً.', error: true });
      return;
    }

    if (codeInput.trim() !== currentGate.accessCode) {
      setFeedback({
        text: 'الرمز غير مطابق. النشر مخصص للجهة المعتمدة صاحبة رمز البوابة.',
        error: true,
      });
      return;
    }

    if (!listingTitle.trim()) {
      setFeedback({ text: 'أدخل عنوان العرض أو الخدمة أو المنتج.', error: true });
      return;
    }

    if (hasBlockedClaim(listingTitle) || hasBlockedClaim(listingDetails)) {
      setFeedback({
        text: 'يرجى صياغة العرض باسم نشاطك المستقل دون عبارات توحي بالصفة الرسمية لأي جهة مصنّعة.',
        error: true,
      });
      return;
    }

    if (!agreedPostResponsibility) {
      setFeedback({
        text: 'يجب تأكيد إقرار مسؤولية الناشر عن المحتوى قبل النشر.',
        error: true,
      });
      return;
    }

    const createdPost: SafeGatePost = {
      id: `GP-${Date.now().toString().slice(-5)}`,
      gateId: currentGate.id,
      partnerName: currentGate.partnerName,
      badgeText: STANDARD_INDEPENDENT_BADGE,
      title: listingTitle.trim(),
      details: listingDetails.trim() || 'عرض وإعلان منشور عبر معرض أو موزع مستقل معتمد لدى ساري X.',
      createdAt: new Date().toLocaleTimeString('ar-YE', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextPosts = [createdPost, ...gatePosts];
    setGatePosts(nextPosts);
    persistAll(applications, gates, nextPosts);
    setListingTitle('');
    setListingDetails('');
    setAgreedPostResponsibility(false);
    const msg = 'تم نشر العرض داخل البوابة بصفتك معرضاً أو موزعاً مستقلاً معتمداً لدى ساري X ✓';
    setFeedback({ text: msg });
    onNotify?.(msg);
  };

  const activeGatePosts = gatePosts.filter((p) => p.gateId === currentGate?.id);

  return (
    <div
      dir="rtl"
      className="bg-zinc-950 text-white p-4 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-4 text-xs"
    >
      {/* إشعار الاستقلالية */}
      <div className="bg-amber-950/35 border border-amber-500/40 rounded-xl p-3 space-y-1">
        <p className="font-bold text-amber-300">بوابة اشتراكات السوق المفتوحة — ساري X</p>
        <p className="text-[11px] text-zinc-300 leading-relaxed">{INDEPENDENT_DISCLAIMER}</p>
      </div>

      {/* تبديل التبويبات */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveTab('apply');
            setFeedback(null);
          }}
          className={`py-2.5 rounded-xl font-bold border cursor-pointer ${
            activeTab === 'apply'
              ? 'bg-amber-500 text-black border-amber-500'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          اشتراك الأنشطة والمتاجر
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('gates');
            setFeedback(null);
          }}
          className={`py-2.5 rounded-xl font-bold border cursor-pointer ${
            activeTab === 'gates'
              ? 'bg-amber-500 text-black border-amber-500'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          بوابات المجالات المفتوحة
        </button>
      </div>

      {feedback && (
        <p className={feedback.error ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
          {feedback.text}
        </p>
      )}

      {/* التبويب الأول: اشتراك أي نشاط أو متجر أو معرض مستقل */}
      {activeTab === 'apply' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSubmitApplication}
            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5"
          >
            <h4 className="font-bold text-sm text-amber-300">
              اشتراك نشاط تجاري، متجر، أو معرض مستقل
            </h4>

            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="اسم المتجر، المعرض، الخدمة، أو النشاط المستقل..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white"
            />

            <div>
              <label className="block text-zinc-400 mb-1">المجال أو القطاع العام:</label>
              <select
                value={specialtyCategory}
                onChange={(e) => setSpecialtyCategory(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-zinc-400 mb-1">
                {specialtyCategory === 'مجال مخصص (اكتب نشاطك)'
                  ? 'اكتب اسم مجالك المخصص (مطلوب):'
                  : 'أو اكتب تخصّصاً/مجالاً مخصصاً بحرية (اختياري):'}
              </label>
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="مثال: عقارات، عطور، أجهزة ألعاب، صيانة، برمجيات..."
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1">الباقة المناسبة:</label>
              <select
                value={packageTier}
                onChange={(e) => setPackageTier(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white"
              >
                {PACKAGE_TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="رقم التواصل أو البريد..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white"
            />

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="وصف مختصر لعروضك أو خدماتك..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white"
            />

            <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={agreedIndependence}
                onChange={(e) => setAgreedIndependence(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                أقرّ بأن نشاطي مستقل وأتحمل كامل المسؤولية عن عروضي ومحتواي في مجالي، وأن منصة ساري X منصة عرض وتواصل مستقلة.
              </span>
            </label>

            <button
              type="submit"
              className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2.5 rounded-xl cursor-pointer"
            >
              إرسال طلب الاشتراك والترويج
            </button>
          </form>

          {applications.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold text-zinc-300">
                الاشتراكات المسجلة ({applications.length}):
              </p>
              {applications.map((app) => (
                <div
                  key={app.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{app.businessName}</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          (app.subscriptionStatus || 'نشط') === 'نشط'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : (app.subscriptionStatus || 'نشط') === 'قارب على الانتهاء'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {app.subscriptionStatus || 'نشط'}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          app.status === 'معتمد ومفعّل'
                            ? 'bg-cyan-500/15 text-cyan-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {app.status}
                      </span>
                      {showOwnerReview && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleApproveApplication(app.id)}
                            className="text-[10px] bg-zinc-800 hover:bg-zinc-700 text-cyan-300 px-2 py-0.5 rounded-md border border-zinc-700 cursor-pointer"
                          >
                            {app.status === 'معتمد ومفعّل' ? 'إرجاع للمراجعة' : 'اعتماد ✓'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCycleSubscriptionStatus(app.id)}
                            className="text-[10px] bg-zinc-800 hover:bg-zinc-700 text-amber-300 px-2 py-0.5 rounded-md border border-zinc-700 cursor-pointer"
                          >
                            تبديل الحالة
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="text-zinc-400 text-[11px]">
                    {app.specialtyCategory} • {app.packageTier}
                    {app.gateCode ? ` • رمز البوابة: ${app.gateCode}` : ''}
                  </p>
                  <p className="text-zinc-300 text-[11px]">{app.notes}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* التبويب الثاني: بوابات المجالات المفتوحة */}
      {activeTab === 'gates' && currentGate && (
        <div className="space-y-3">
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {gates.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setSelectedGateId(g.id);
                  setFeedback(null);
                }}
                className={`px-3 py-2 rounded-xl font-bold border shrink-0 cursor-pointer ${
                  currentGate.id === g.id
                    ? 'bg-amber-500 text-black border-amber-500'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                }`}
              >
                قطاع {g.gateNumber}
              </button>
            ))}
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-amber-300">{currentGate.gateTitle}</h4>
              <span className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[10px] shrink-0">
                {STANDARD_INDEPENDENT_BADGE}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">{currentGate.categoryLabel}</p>
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-zinc-300">
                النشاط المعتمد: <strong>{currentGate.partnerName}</strong>
              </p>
              {showOwnerReview && (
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
              )}
            </div>
          </div>

          <form
            onSubmit={handlePublishInGate}
            className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2"
          >
            <p className="font-bold text-cyan-300">النشر الموثّق في بوابة القطاع:</p>

            <input
              type="password"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder={`رمز البوابة (الافتراضي: ${currentGate.accessCode})`}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={listingTitle}
              onChange={(e) => setListingTitle(e.target.value)}
              placeholder="عنوان العرض، المنتج، أو الخدمة..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={listingDetails}
              onChange={(e) => setListingDetails(e.target.value)}
              placeholder="التفاصيل، السعر، أو وسيلة التواصل..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={agreedPostResponsibility}
                onChange={(e) => setAgreedPostResponsibility(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                أقرّ بمسؤوليتي الكاملة عن صحة وصلاحية المحتوى المنشور وأن النشر يتم بصفتي معرضاً أو موزعاً مستقلاً معتمداً لدى ساري X.
              </span>
            </label>

            <button
              type="submit"
              className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2 rounded-xl cursor-pointer"
            >
              نشر في البوابة المفتوحة
            </button>
          </form>

          {activeGatePosts.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold text-zinc-300">
                منشورات القطاع ({activeGatePosts.length}):
              </p>
              {activeGatePosts.map((post) => (
                <div
                  key={post.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{post.partnerName}</span>
                    <span className="text-[10px] text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                      {post.badgeText}
                    </span>
                  </div>
                  <p className="font-semibold text-amber-300">{post.title}</p>
                  <p className="text-zinc-300">{post.details}</p>
                  <p className="text-[10px] text-zinc-500">{post.createdAt}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SariSafePartnershipAndGates;
