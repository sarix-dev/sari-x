import React, { useEffect, useMemo, useState } from 'react';
import { audioService } from '../services/audioService.ts';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';

export type ReferenceSectorId =
  | 'sport_coupe'
  | 'luxury_suv'
  | 'executive_sedan'
  | 'smart_tech'
  | 'luxury_collectibles';

export interface ReferenceBenchmarkItem {
  label: string;
  metricOneValue: string;
  metricTwoValue: string;
  estimatedPrice: string;
  numericPrice: number;
}

export interface ReferenceSectorConfig {
  id: ReferenceSectorId;
  shortLabel: string;
  title: string;
  sectorType: string;
  summary: string;
  originScope: string;
  modelYearLabel: string;
  independentSourceLabel: string;
  heroImage: string;
  iconClass: string;
  accentTextClass: string;
  metricOneLabel: string;
  metricTwoLabel: string;
  // Compare & Smart Value Pulse metrics
  comparePowerLabel: string;
  comparePowerScore: number; // 0-100
  compareResponseLabel: string;
  compareResponseScore: number; // 0-100
  estimatedAvgPrice: number;
  estimatedPriceRange: string;
  smartValuePulse: {
    overallScore: number; // 0-100
    performanceRating: string;
    priceAttractiveness: string;
    marketDemand: string;
    verdictTag: string;
  };
  benchmarks: ReferenceBenchmarkItem[];
}

export const SARI_REFERENCE_SECTORS: Record<ReferenceSectorId, ReferenceSectorConfig> = {
  sport_coupe: {
    id: 'sport_coupe',
    shortLabel: 'كوبيه رياضية',
    title: 'فئة الكوبيه الرياضية عالية الأداء',
    sectorType: 'المركبات والأداء الرياضي',
    summary: 'مؤشر مرجعي استرشادي لفئات الكوبيه ثنائية التيربو عالية الاستجابة في السوق المستقل.',
    originScope: 'مواصفات السوق المستقل',
    modelYearLabel: 'فئة 2024 – 2026',
    independentSourceLabel: 'معارض وموزعون مستقلون — ساري X',
    heroImage: '/src/assets/images/modern_neutral_coupe_1797015457954.jpg',
    iconClass: 'fa-solid fa-gauge-high text-cyan-400',
    accentTextClass: 'text-cyan-300',
    metricOneLabel: 'القوة التقديرية',
    metricTwoLabel: 'التسارع 0-100',
    comparePowerLabel: '720 – 730 حصان (V8)',
    comparePowerScore: 95,
    compareResponseLabel: '3.1 – 3.2 ثانية',
    compareResponseScore: 96,
    estimatedAvgPrice: 1450000,
    estimatedPriceRange: '1,250,000 – 1,650,000 ر.س',
    smartValuePulse: {
      overallScore: 94,
      performanceRating: 'فائق (9.6 / 10)',
      priceAttractiveness: 'استثمار نادر عالي الطلب',
      marketDemand: 'مرتفع في الفئة الرياضية',
      verdictTag: 'أداء استثنائي مقابل الندرة',
    },
    benchmarks: [
      {
        label: 'كوبيه رياضية أداء عالٍ — موديل 2026',
        metricOneValue: '730 حصان V8',
        metricTwoValue: '3.2 ث',
        estimatedPrice: '1,650,000 ر.س',
        numericPrice: 1650000,
      },
      {
        label: 'كوبيه رياضية تيربو مزدوج — فئة 2025',
        metricOneValue: '720 حصان V8',
        metricTwoValue: '3.1 ث',
        estimatedPrice: '1,450,000 ر.س',
        numericPrice: 1450000,
      },
      {
        label: 'كوبيه أداء متوازن — فئة قياسية',
        metricOneValue: '585 حصان V8',
        metricTwoValue: '3.6 ث',
        estimatedPrice: '1,180,000 ر.س',
        numericPrice: 1180000,
      },
    ],
  },
  luxury_suv: {
    id: 'luxury_suv',
    shortLabel: 'دفع رباعي فاخرة',
    title: 'فئة الدفع الرباعي الفاخرة — موديل 2026',
    sectorType: 'المركبات متعددة الاستخدامات',
    summary: 'مرجع تقديري لمركبات الدفع الرباعي ذات الهيكل العريض والقدرات العالية للطرق والمدن.',
    originScope: 'مواصفات السوق المستقل',
    modelYearLabel: 'فئة 2025 – 2026',
    independentSourceLabel: 'معارض النخبة المستقلة — ساري X',
    heroImage: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
    iconClass: 'fa-solid fa-mountain-sun text-amber-400',
    accentTextClass: 'text-amber-300',
    metricOneLabel: 'القوة التقديرية',
    metricTwoLabel: 'التسارع 0-100',
    comparePowerLabel: '585 – 800 حصان (V8)',
    comparePowerScore: 98,
    compareResponseLabel: '4.1 – 4.3 ثانية',
    compareResponseScore: 86,
    estimatedAvgPrice: 1480000,
    estimatedPriceRange: '980,000 – 1,980,000 ر.س',
    smartValuePulse: {
      overallScore: 92,
      performanceRating: 'عزم خارق (9.4 / 10)',
      priceAttractiveness: 'احتفاظ قوي بالقيمة السوقية',
      marketDemand: 'طلب مستمر طوال العام',
      verdictTag: 'توازن مثالي بين الفخامة والقدرة',
    },
    benchmarks: [
      {
        label: 'فئة الدفع الرباعي الفاخرة — باقة الهيكل العريض',
        metricOneValue: '800 حصان V8',
        metricTwoValue: '4.1 ث',
        estimatedPrice: '1,980,000 ر.س',
        numericPrice: 1980000,
      },
      {
        label: 'فئة الدفع الرباعي الفاخرة — موديل 2026',
        metricOneValue: '585 حصان + هجين',
        metricTwoValue: '4.3 ث',
        estimatedPrice: '980,000 ر.س',
        numericPrice: 980000,
      },
      {
        label: 'دفع رباعي تجهيز صحراوي متكامل',
        metricOneValue: '409 حصان V6',
        metricTwoValue: '6.7 ث',
        estimatedPrice: '420,000 ر.س',
        numericPrice: 420000,
      },
    ],
  },
  executive_sedan: {
    id: 'executive_sedan',
    shortLabel: 'سيدان تنفيذية',
    title: 'فئة السيدان التنفيذية الفاخرة',
    sectorType: 'المركبات الرئاسية والتنفيذية',
    summary: 'مؤشر مرجعي استرشادي لفئات السيدان التنفيذية ذات المقصورة الفاخرة والعزل الصوتي الفائق.',
    originScope: 'مواصفات السوق المستقل',
    modelYearLabel: 'فئة 2025 – 2026',
    independentSourceLabel: 'صالات العرض المستقلة — ساري X',
    heroImage: '/src/assets/images/modern_neutral_sedan_1797015458445.jpg',
    iconClass: 'fa-solid fa-crown text-amber-300',
    accentTextClass: 'text-amber-300',
    metricOneLabel: 'القوة التقديرية',
    metricTwoLabel: 'التسارع 0-100',
    comparePowerLabel: '621 حصان (V12)',
    comparePowerScore: 90,
    compareResponseLabel: '4.4 – 4.5 ثانية',
    compareResponseScore: 84,
    estimatedAvgPrice: 1270000,
    estimatedPriceRange: '1,150,000 – 1,350,000 ر.س',
    smartValuePulse: {
      overallScore: 95,
      performanceRating: 'رفاهية قيادية (9.8 / 10)',
      priceAttractiveness: 'قيمة متوازنة لفئة كبار الشخصيات',
      marketDemand: 'مرتفع في قطاع الأعمال',
      verdictTag: 'أعلى درجة راحة وعزل في السوق',
    },
    benchmarks: [
      {
        label: 'سيدان تنفيذية فاخرة — فئة V12 موديل 2026',
        metricOneValue: '621 حصان V12',
        metricTwoValue: '4.4 ث',
        estimatedPrice: '1,290,000 ر.س',
        numericPrice: 1290000,
      },
      {
        label: 'سيدان تنفيذية فاخرة — طلاء مزدوج',
        metricOneValue: '621 حصان V12',
        metricTwoValue: '4.5 ث',
        estimatedPrice: '1,250,000 ر.س',
        numericPrice: 1250000,
      },
      {
        label: 'سيدان أعمال هجينة متطورة — فئة 2026',
        metricOneValue: '510 حصان هجين',
        metricTwoValue: '4.7 ث',
        estimatedPrice: '790,000 ر.س',
        numericPrice: 790000,
      },
    ],
  },
  smart_tech: {
    id: 'smart_tech',
    shortLabel: 'تقنية وإلكترونيات',
    title: 'فئة الأجهزة الذكية والتقنية الرائدة',
    sectorType: 'قطاع الإلكترونيات والتقنية',
    summary: 'قالب مؤشرات مرجعي قابل للتوسع للأجهزة الاحترافية والشاشات ومعدات التصوير في السوق المفتوح.',
    originScope: 'مواصفات السوق المستقل',
    modelYearLabel: 'إصدارات 2026',
    independentSourceLabel: 'متاجر التقنية المستقلة — ساري X',
    heroImage: '/src/assets/images/clean_tech_smartphone_1795292280893.jpg',
    iconClass: 'fa-solid fa-microchip text-cyan-400',
    accentTextClass: 'text-cyan-300',
    metricOneLabel: 'المعالج / السعة',
    metricTwoLabel: 'زمن الاستجابة',
    comparePowerLabel: '1 تيرابايت · معمارية 3nm',
    comparePowerScore: 93,
    compareResponseLabel: '120Hz – 240Hz',
    compareResponseScore: 95,
    estimatedAvgPrice: 6200,
    estimatedPriceRange: '3,800 – 9,500 ر.س',
    smartValuePulse: {
      overallScore: 96,
      performanceRating: 'كفاءة تقنية عالية (9.7 / 10)',
      priceAttractiveness: 'أفضل قيمة مقابل المواصفات',
      marketDemand: 'الأعلى مبيعاً في السوق المفتوح',
      verdictTag: 'مؤشر قيمة مثالي للمقتنيات التقنية',
    },
    benchmarks: [
      {
        label: 'هاتف ذكي احترافي — هيكل تيتانيوم 1 تيرابايت',
        metricOneValue: '1TB · 4K 120fps',
        metricTwoValue: 'شحن 30 دقيقة',
        estimatedPrice: '6,899 ر.س',
        numericPrice: 6899,
      },
      {
        label: 'محطة تصوير ومونتاج محمولة 8K',
        metricOneValue: 'دعم RAW متكامل',
        metricTwoValue: 'استجابة فورية',
        estimatedPrice: '8,450 ر.س',
        numericPrice: 8450,
      },
    ],
  },
  luxury_collectibles: {
    id: 'luxury_collectibles',
    shortLabel: 'ساعات ومقتنيات',
    title: 'فئة الساعات والمقتنيات الحرفية الفاخرة',
    sectorType: 'قطاع الساعات والمجوهرات',
    summary: 'مؤشر استرشادي لمتوسط أسعار الساعات الميكانيكية والمقتنيات الحرفية النادرة لدى المتاجر المستقلة.',
    originScope: 'مواصفات السوق المستقل',
    modelYearLabel: 'مختارات 2026',
    independentSourceLabel: 'دور الساعات المستقلة — ساري X',
    heroImage: '/src/assets/images/clean_luxury_watch_1795292281139.jpg',
    iconClass: 'fa-solid fa-gem text-amber-400',
    accentTextClass: 'text-amber-300',
    metricOneLabel: 'الحركة والخامة',
    metricTwoLabel: 'احتياطي الطاقة',
    comparePowerLabel: 'تيتانيوم وذهب عيار 18',
    comparePowerScore: 91,
    compareResponseLabel: '72 ساعة احتياطي',
    compareResponseScore: 90,
    estimatedAvgPrice: 95000,
    estimatedPriceRange: '28,000 – 148,000 ر.س',
    smartValuePulse: {
      overallScore: 93,
      performanceRating: 'دقة حرفية عالية (9.5 / 10)',
      priceAttractiveness: 'حفظ طويل الأمد للقيمة',
      marketDemand: 'نخبة المقتنين والهواة',
      verdictTag: 'أصل فاخر بارتفاع قيمة مستقر',
    },
    benchmarks: [
      {
        label: 'ساعة كرونوغراف تيتانيوم وذهب — إصدار مستقل',
        metricOneValue: 'ميكانيكية أوتوماتيك',
        metricTwoValue: '72 ساعة',
        estimatedPrice: '148,000 ر.س',
        numericPrice: 148000,
      },
      {
        label: 'ساعة كلاسيكية فولاذ مصقول — فئة الأعمال',
        metricOneValue: 'ياقوت مقاوم للخدش',
        metricTwoValue: '60 ساعة',
        estimatedPrice: '42,000 ر.س',
        numericPrice: 42000,
      },
    ],
  },
};

export type BrandSiteConfig = ReferenceSectorConfig;

interface InAppBrowserModalProps {
  sectorId?: ReferenceSectorId | null;
  onClose: () => void;
}

export const InAppBrowserModal: React.FC<InAppBrowserModalProps> = ({
  sectorId,
  onClose,
}) => {
  const sectorList = useMemo(() => Object.values(SARI_REFERENCE_SECTORS), []);
  const [activeSectorId, setActiveSectorId] = useState<ReferenceSectorId>(
    sectorId || 'sport_coupe'
  );
  const [isCompareMode, setIsCompareMode] = useState(false);
  const [compareSectorId, setCompareSectorId] = useState<ReferenceSectorId>('luxury_suv');

  useEffect(() => {
    if (sectorId) {
      setActiveSectorId(sectorId);
      setIsCompareMode(false);
      const fallbackCompare =
        sectorId === 'luxury_suv' ? 'sport_coupe' : 'luxury_suv';
      setCompareSectorId(fallbackCompare);
    }
  }, [sectorId]);

  if (!sectorId) return null;

  const activeSector = SARI_REFERENCE_SECTORS[activeSectorId];
  const compareSector = SARI_REFERENCE_SECTORS[compareSectorId];

  const handleToggleCompare = () => {
    audioService.playClickSound();
    if (!isCompareMode && compareSectorId === activeSectorId) {
      const next = sectorList.find((s) => s.id !== activeSectorId);
      if (next) setCompareSectorId(next.id);
    }
    setIsCompareMode((prev) => !prev);
  };

  const priceDifference = activeSector.estimatedAvgPrice - compareSector.estimatedAvgPrice;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/95 backdrop-blur-md p-0 sm:p-4 select-none animate-in fade-in"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl h-full sm:h-[90vh] bg-neutral-950 sm:rounded-3xl border border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-right"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Reference Header — 100% Independent Sari X Identity */}
        <div className="bg-neutral-900/95 border-b border-neutral-800 p-3 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              onClose();
            }}
            className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-cyan-500/60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shrink-0"
          >
            <i className="fa-solid fa-arrow-right text-cyan-400" />
            <span>رجوع للتطبيق</span>
          </button>

          <div className="flex-1 flex items-center justify-center gap-2 min-w-0 px-2">
            <SariXBrandEmblem size={20} glow={true} glowColor="amber" />
            <div className="min-w-0 text-center">
              <h2 className="text-xs sm:text-sm font-black text-white truncate">
                مرجع الفئات والمؤشرات التقديرية — ساري X
              </h2>
              <span className="text-[9px] text-amber-300 font-bold block truncate">
                قالب مرجعي مستقل لجميع قطاعات السوق المفتوح
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center text-xs cursor-pointer shrink-0"
            title="إغلاق المرجع"
            aria-label="إغلاق المرجع"
          >
            ✕
          </button>
        </div>

        {/* Independent Market Disclaimer Banner */}
        <div className="bg-amber-950/35 border-b border-amber-500/30 px-3.5 py-2 flex items-center justify-between gap-2 text-[10px] text-amber-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <i className="fa-solid fa-shield-halved text-amber-400 shrink-0" />
            <span className="leading-snug">
              جميع الأرقام والمواصفات والأسعار استرشادية تقديرية للسوق المستقل في «ساري X» ولا تتبع لأي شركة مصنّعة.
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-neutral-900 border border-amber-500/40 text-amber-300 font-black text-[9px] shrink-0">
            مرجع مستقل
          </span>
        </div>

        {/* Scalable Open-Market Sector Switcher Strip (Zero OEM Brands) */}
        <div className="bg-neutral-950 border-b border-neutral-800/80 px-3 py-2 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0">
          <div className="flex items-center gap-1.5">
            {sectorList.map((sec) => {
              const isActive = activeSectorId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setActiveSectorId(sec.id);
                    if (sec.id === compareSectorId) {
                      const fallback = sectorList.find((s) => s.id !== sec.id);
                      if (fallback) setCompareSectorId(fallback.id);
                    }
                    audioService.playClickSound();
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border flex items-center gap-1.5 text-[11px] font-bold transition-all cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-cyan-950/70 border-cyan-400 text-white shadow-sm'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <i className={`${sec.iconClass} text-[11px]`} />
                  <span>{sec.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleToggleCompare}
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-black flex items-center gap-1.5 cursor-pointer transition-all shrink-0 active:scale-95 ${
              isCompareMode
                ? 'bg-amber-400 text-black border-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.35)]'
                : 'bg-neutral-900 hover:bg-neutral-800 border-amber-500/50 text-amber-300'
            }`}
          >
            <i className="fa-solid fa-code-compare text-[10px]" />
            <span>مقارنة سريعة بين الفئات</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar bg-neutral-950 p-4 space-y-4">
          {/* Category Hero Card */}
          <div className="relative rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900 shadow-xl">
            <div className="relative h-44 sm:h-52">
              <img
                src={activeSector.heroImage}
                alt={activeSector.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-black/45 to-transparent" />
              <div className="absolute top-3 right-3 flex items-center gap-2 bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-xl border border-amber-400/35">
                <i className={`${activeSector.iconClass} text-sm`} />
                <span className="text-[11px] font-black text-white">
                  {activeSector.sectorType}
                </span>
              </div>
              <div className="absolute bottom-3 right-4 left-4">
                <h3 className="text-base sm:text-lg font-black text-white mb-1">
                  {activeSector.title}
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  {activeSector.summary}
                </p>
              </div>
            </div>

            <div className="p-3.5 grid grid-cols-3 gap-2 border-t border-neutral-800 text-center bg-neutral-950/75">
              <div>
                <span className="text-[10px] text-neutral-400 block">نطاق المرجع</span>
                <span className="text-xs font-bold text-white">{activeSector.originScope}</span>
              </div>
              <div className="border-x border-neutral-800">
                <span className="text-[10px] text-neutral-400 block">الإصدار المرجعي</span>
                <span className="text-xs font-mono font-bold text-cyan-400">
                  {activeSector.modelYearLabel}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-neutral-400 block">مصدر التقدير</span>
                <span className="text-[11px] font-bold text-amber-300 truncate block px-1">
                  {activeSector.independentSourceLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Smart Value Pulse (مؤشر القيمة مقابل السعر) */}
          <div className="p-4 rounded-2xl bg-linear-to-l from-amber-950/30 via-neutral-900/90 to-cyan-950/30 border border-amber-500/40 shadow-lg space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center text-sm shrink-0">
                  <i className="fa-solid fa-chart-simple" />
                </span>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-white">
                    مؤشر القيمة مقابل السعر (Smart Value Pulse)
                  </h4>
                  <span className="text-[10px] text-amber-300 font-bold">
                    {activeSector.smartValuePulse.verdictTag}
                  </span>
                </div>
              </div>
              <div className="px-2.5 py-1 rounded-xl bg-neutral-950 border border-cyan-400/50 text-center shrink-0">
                <span className="text-[9px] text-neutral-400 block">تقييم القيمة</span>
                <span className="text-sm font-black font-mono text-cyan-300">
                  {activeSector.smartValuePulse.overallScore}%
                </span>
              </div>
            </div>

            {/* Luxury Gradient Progress Bar */}
            <div className="w-full h-2 rounded-full bg-neutral-950 border border-neutral-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-linear-to-r from-cyan-400 via-emerald-400 to-amber-400 transition-all duration-500"
                style={{ width: `${activeSector.smartValuePulse.overallScore}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-neutral-800">
                <span className="text-[9px] text-neutral-400 block">مستوى الأداء</span>
                <span className="font-bold text-cyan-300">
                  {activeSector.smartValuePulse.performanceRating}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-neutral-800">
                <span className="text-[9px] text-neutral-400 block">الجاذبية السعرية</span>
                <span className="font-bold text-emerald-300">
                  {activeSector.smartValuePulse.priceAttractiveness}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-neutral-800">
                <span className="text-[9px] text-neutral-400 block">حركة الطلب المستقل</span>
                <span className="font-bold text-amber-300">
                  {activeSector.smartValuePulse.marketDemand}
                </span>
              </div>
            </div>
          </div>

          {/* Interactive In-App Category Compare (مُقارن الفئات الذكي) */}
          {isCompareMode && (
            <div className="p-4 rounded-2xl bg-neutral-900/90 border border-cyan-500/50 shadow-2xl space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-800">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-code-compare text-cyan-400 text-sm" />
                  <h4 className="text-xs sm:text-sm font-black text-white">
                    مُقارن الفئات الذكي داخل «ساري X»
                  </h4>
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-neutral-400">قارن مع:</span>
                  <select
                    value={compareSectorId}
                    onChange={(e) => {
                      audioService.playClickSound();
                      setCompareSectorId(e.target.value as ReferenceSectorId);
                    }}
                    className="bg-neutral-950 border border-cyan-500/40 rounded-xl px-2.5 py-1 text-xs font-bold text-cyan-300 focus:outline-hidden cursor-pointer"
                  >
                    {sectorList
                      .filter((s) => s.id !== activeSectorId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.shortLabel}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Side-by-Side Comparison Matrix */}
              <div className="grid grid-cols-2 gap-2.5">
                {[activeSector, compareSector].map((sec, idx) => (
                  <div
                    key={`${idx}-${sec.id}`}
                    className={`p-3 rounded-xl border space-y-2 ${
                      idx === 0
                        ? 'bg-cyan-950/25 border-cyan-500/45'
                        : 'bg-amber-950/20 border-amber-500/40'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <i className={`${sec.iconClass} text-xs`} />
                      <span className="text-xs font-black text-white truncate">
                        {sec.shortLabel}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-[11px]">
                      <div className="p-2 rounded-lg bg-neutral-950/80 border border-neutral-800">
                        <span className="text-[9px] text-neutral-400 block">
                          {sec.metricOneLabel}
                        </span>
                        <span className="font-bold text-cyan-300 font-mono">
                          {sec.comparePowerLabel}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-950/80 border border-neutral-800">
                        <span className="text-[9px] text-neutral-400 block">
                          {sec.metricTwoLabel}
                        </span>
                        <span className="font-bold text-amber-300 font-mono">
                          {sec.compareResponseLabel}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-950/80 border border-neutral-800">
                        <span className="text-[9px] text-neutral-400 block">
                          متوسط السعر التقديري
                        </span>
                        <span className="font-black text-emerald-300 font-mono">
                          {sec.estimatedAvgPrice.toLocaleString()} ر.س
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between text-[11px]">
                <span className="text-neutral-300 font-bold">
                  الفارق السعري التقديري بين الفئتين:
                </span>
                <span className="font-mono font-black text-amber-300">
                  {Math.abs(priceDifference).toLocaleString()} ر.س{' '}
                  <span className="text-[10px] text-neutral-400">
                    ({priceDifference === 0 ? 'متساوي' : priceDifference > 0 ? `${activeSector.shortLabel} أعلى` : `${compareSector.shortLabel} أعلى`})
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* Indicative Benchmarks List (Neutral Category Terms) */}
          <div className="p-4 rounded-2xl bg-neutral-900/70 border border-neutral-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                <i className="fa-solid fa-sliders text-cyan-400" />
                <span>المؤشرات التقديرية للفئة ({activeSector.modelYearLabel})</span>
              </h3>
              <span className="text-[10px] font-mono text-amber-300">
                {activeSector.estimatedPriceRange}
              </span>
            </div>

            <div className="space-y-2">
              {activeSector.benchmarks.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-black text-white">{item.label}</div>
                    <div className="text-[11px] text-neutral-400 font-mono mt-0.5">
                      {activeSector.metricOneLabel}:{' '}
                      <span className="text-cyan-400">{item.metricOneValue}</span> ·{' '}
                      {activeSector.metricTwoLabel}:{' '}
                      <span className="text-amber-300">{item.metricTwoValue}</span>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <span className="text-xs font-black text-emerald-400 font-mono block">
                      {item.estimatedPrice}
                    </span>
                    <span className="text-[9px] text-neutral-500">تقدير استرشادي</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom In-App Actions (No External Manufacturer Links) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleToggleCompare}
              className="py-3 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-95 cursor-pointer"
            >
              <i className="fa-solid fa-code-compare" />
              <span>
                {isCompareMode ? 'إخفاء المقارنة السريعة' : 'مقارنة سريعة بين الفئات'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                onClose();
              }}
              className="py-3 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <i className="fa-solid fa-arrow-right text-amber-400" />
              <span>العودة إلى صفحة الملف الشخصي</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
