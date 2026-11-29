import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProductCategory, ProductItem } from '../types.ts';
import { audioService } from '../services/audioService.ts';

interface SariMarketPerformanceDashboardProps {
  selectedCategory: ProductCategory;
  categoryLabel: string;
  products: ProductItem[];
  suppressed?: boolean;
}

type DashboardMetricMode = 'activity' | 'price';
type DashboardViewSize = 'minimized' | 'compact' | 'expanded';

interface PerformancePoint {
  timeLabel: string;
  offersVolume: number;
  demandIndex: number;
  avgPriceK: number;
  rawAvgPrice: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: PerformancePoint;
  }>;
  label?: string;
  metricMode: DashboardMetricMode;
}

const PerformanceTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
  metricMode,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;

  return (
    <div
      dir="rtl"
      className="rounded-xl bg-neutral-950/95 backdrop-blur-xl border border-cyan-500/45 px-2.5 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.85)] text-right"
    >
      <div className="text-[9px] font-black text-amber-300 mb-1 border-b border-neutral-800 pb-0.5">
        الفترة: {label}
      </div>
      {metricMode === 'activity' ? (
        <div className="space-y-0.5 text-[10px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-cyan-300 font-bold">مؤشر الطلبات:</span>
            <span className="font-mono font-black text-white">{point?.demandIndex ?? 0}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-amber-300 font-bold">حركة العروض:</span>
            <span className="font-mono font-black text-white">{point?.offersVolume ?? 0}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-0.5 text-[10px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-amber-300 font-bold">متوسط السعر:</span>
            <span className="font-mono font-black text-white">
              {(point?.rawAvgPrice ?? 0).toLocaleString()} ر.س
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-cyan-300 font-bold">حجم التفاعل:</span>
            <span className="font-mono font-black text-white">{point?.demandIndex ?? 0}</span>
          </div>
        </div>
      )}
    </div>
  );
};

const TIME_SLOTS = ['-6س', '-5س', '-4س', '-3س', '-2س', '-1س', 'الآن'];

export const SariMarketPerformanceDashboard: React.FC<
  SariMarketPerformanceDashboardProps
> = ({ selectedCategory, categoryLabel, products, suppressed = false }) => {
  const [viewSize, setViewSize] = useState<DashboardViewSize>('compact');
  const [metricMode, setMetricMode] = useState<DashboardMetricMode>('activity');
  const [liveTick, setLiveTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTick((prev) => (prev + 1) % 120);
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  const stats = useMemo(() => {
    const safeProducts = products.length > 0 ? products : [];
    const count = safeProducts.length;
    const avgPrice =
      count > 0
        ? Math.round(safeProducts.reduce((sum, p) => sum + p.price, 0) / count)
        : 0;
    const availableCount = safeProducts.filter(
      (p) => p.availabilityStatus === 'متوفر الآن'
    ).length;
    const avgRating =
      count > 0
        ? Number(
            (safeProducts.reduce((sum, p) => sum + p.seller.rating, 0) / count).toFixed(2)
          )
        : 4.9;

    // Seed category phase deterministically so each category exhibits its own rhythm
    const catSeed = selectedCategory
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

    const chartData: PerformancePoint[] = TIME_SLOTS.map((slot, idx) => {
      const phase = (idx + liveTick * 0.45 + catSeed * 0.17) * 0.85;
      const waveA = Math.sin(phase);
      const waveB = Math.cos(phase * 0.72 + 0.6);

      const baseOffers = Math.max(8, count * 6 + availableCount * 3);
      const offersVolume = Math.max(
        5,
        Math.round(baseOffers + waveA * Math.max(3, count * 1.4) + idx * 1.6)
      );

      const baseDemand = Math.max(24, Math.round(avgRating * 12) + count * 4);
      const demandIndex = Math.max(
        14,
        Math.round(baseDemand + waveB * 9 + idx * 2.4 + (liveTick % 3))
      );

      const priceVariation = 1 + waveA * 0.045 + (idx - 3) * 0.008;
      const rawAvgPrice = Math.max(0, Math.round(avgPrice * priceVariation));
      const avgPriceK = Number((rawAvgPrice / 1000).toFixed(1));

      return {
        timeLabel: slot,
        offersVolume,
        demandIndex,
        avgPriceK,
        rawAvgPrice,
      };
    });

    const latest = chartData[chartData.length - 1];
    const previous = chartData[chartData.length - 2];

    const activityDelta =
      previous && previous.demandIndex > 0
        ? Number(
            (
              ((latest.demandIndex - previous.demandIndex) / previous.demandIndex) *
              100
            ).toFixed(1)
          )
        : 4.2;

    const priceDelta =
      previous && previous.rawAvgPrice > 0
        ? Number(
            (
              ((latest.rawAvgPrice - previous.rawAvgPrice) / previous.rawAvgPrice) *
              100
            ).toFixed(1)
          )
        : 1.4;

    return {
      count,
      avgPrice,
      availableCount,
      chartData,
      latestDemand: latest?.demandIndex ?? 0,
      latestPrice: latest?.rawAvgPrice ?? avgPrice,
      activeDelta: metricMode === 'activity' ? activityDelta : priceDelta,
    };
  }, [products, selectedCategory, liveTick, metricMode]);

  if (suppressed || products.length === 0) return null;

  const isPositive = stats.activeDelta >= 0;

  // Minimized pill directly above the corner Bell icon
  if (viewSize === 'minimized') {
    return (
      <button
        type="button"
        onClick={() => {
          audioService.playClickSound();
          setViewSize('compact');
        }}
        title="فتح لوحة بيانات الأداء الحية"
        aria-label="فتح لوحة بيانات الأداء الحية"
        className="group absolute bottom-15 left-3 z-35 w-10 h-10 rounded-2xl bg-neutral-950/90 backdrop-blur-xl border border-cyan-500/45 hover:border-amber-400/75 text-cyan-300 flex items-center justify-center shadow-[0_4px_18px_rgba(0,0,0,0.75)] transition-all duration-300 active:scale-90 cursor-pointer"
      >
        <i className="fa-solid fa-chart-line text-sm group-hover:scale-110 transition-transform" />
        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-neutral-950 animate-pulse" />
      </button>
    );
  }

  // Expanded Performance Dashboard Card
  if (viewSize === 'expanded') {
    return (
      <div
        role="region"
        aria-label="لوحة بيانات الأداء الحية"
        className="absolute bottom-15 left-3 z-35 w-80 max-w-[calc(100%-1.5rem)] rounded-2xl bg-neutral-950/95 backdrop-blur-xl border border-cyan-500/45 shadow-[0_14px_38px_rgba(0,0,0,0.88)] overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200 text-right"
      >
        {/* Header */}
        <div className="px-3 py-2 border-b border-neutral-800/90 bg-linear-to-l from-cyan-950/40 via-neutral-950 to-amber-950/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-black text-white leading-tight truncate">
                لوحة بيانات الأداء الحية
              </div>
              <div className="text-[9px] font-bold text-amber-300 truncate">
                {categoryLabel} · تحديث مباشر
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setViewSize('compact');
              }}
              title="تصغير إلى عرض مصغر"
              aria-label="تصغير لوحة الأداء"
              className="w-6 h-6 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-cyan-300 flex items-center justify-center text-[10px] cursor-pointer"
            >
              <i className="fa-solid fa-down-left-and-up-right-to-center" />
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setViewSize('minimized');
              }}
              title="إخفاء مؤقتاً"
              aria-label="طي لوحة الأداء"
              className="w-6 h-6 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center text-[10px] cursor-pointer"
            >
              <i className="fa-solid fa-minus" />
            </button>
          </div>
        </div>

        {/* Metric Mode Tabs */}
        <div className="px-3 pt-2 flex items-center justify-between gap-2">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-neutral-900 border border-neutral-800 flex-1 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setMetricMode('activity');
              }}
              className={`py-1 rounded-lg transition-all cursor-pointer ${
                metricMode === 'activity'
                  ? 'bg-cyan-500 text-black font-black shadow-xs'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              حجم النشاط والطلبات
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setMetricMode('price');
              }}
              className={`py-1 rounded-lg transition-all cursor-pointer ${
                metricMode === 'price'
                  ? 'bg-amber-400 text-black font-black shadow-xs'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              تغير الأسعار
            </button>
          </div>

          <span
            className={`px-2 py-1 rounded-lg border text-[9px] font-black font-mono shrink-0 ${
              isPositive
                ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/70 border-amber-500/40 text-amber-300'
            }`}
          >
            {isPositive ? `+${stats.activeDelta}%` : `${stats.activeDelta}%`}
          </span>
        </div>

        {/* Recharts Area Chart */}
        <div className="px-2 pt-2 pb-1" dir="ltr">
          <ResponsiveContainer width="100%" height={124} minWidth={200} minHeight={110}>
            <AreaChart
              data={stats.chartData}
              margin={{ top: 6, right: 8, left: 4, bottom: 0 }}
            >
              <defs>
                <linearGradient id="perfDemandGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.48} />
                  <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="perfOffersGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.38} />
                  <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="perfPriceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="timeLabel"
                tick={{ fill: '#9ca3af', fontSize: 9 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis hide domain={['auto', 'auto']} />
              <Tooltip content={<PerformanceTooltip metricMode={metricMode} />} />

              {metricMode === 'activity' ? (
                <>
                  <Area
                    type="monotone"
                    dataKey="demandIndex"
                    name="مؤشر الطلبات"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#perfDemandGrad)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="offersVolume"
                    name="حركة العروض"
                    stroke="#fbbf24"
                    strokeWidth={1.75}
                    fillOpacity={1}
                    fill="url(#perfOffersGrad)"
                    isAnimationActive={false}
                  />
                </>
              ) : (
                <Area
                  type="monotone"
                  dataKey="rawAvgPrice"
                  name="متوسط السعر"
                  stroke="#fbbf24"
                  strokeWidth={2.2}
                  fillOpacity={1}
                  fill="url(#perfPriceGrad)"
                  isAnimationActive={false}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Summary KPI Footer */}
        <div className="px-3 pb-2.5 pt-1 grid grid-cols-3 gap-1.5 text-center">
          <div className="p-1.5 rounded-xl bg-neutral-900/90 border border-neutral-800">
            <span className="text-[8px] text-neutral-400 block">العروض النشطة</span>
            <span className="text-[11px] font-black text-cyan-300 font-mono">
              {stats.count}
            </span>
          </div>
          <div className="p-1.5 rounded-xl bg-neutral-900/90 border border-neutral-800">
            <span className="text-[8px] text-neutral-400 block">مؤشر الطلب</span>
            <span className="text-[11px] font-black text-emerald-300 font-mono">
              {stats.latestDemand}
            </span>
          </div>
          <div className="p-1.5 rounded-xl bg-neutral-900/90 border border-neutral-800">
            <span className="text-[8px] text-neutral-400 block">متوسط السعر</span>
            <span className="text-[10px] font-black text-amber-300 font-mono truncate">
              {stats.latestPrice.toLocaleString()}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Default Compact Floating Performance Sparkline Card right above the corner Bell
  return (
    <div
      role="region"
      aria-label="لوحة بيانات الأداء الحية"
      className="absolute bottom-15 left-3 z-35 w-52 rounded-2xl bg-neutral-950/90 backdrop-blur-xl border border-cyan-500/40 shadow-[0_8px_28px_rgba(0,0,0,0.8)] overflow-hidden transition-all duration-300 text-right"
    >
      {/* Compact Header */}
      <div className="px-2.5 pt-2 pb-1 flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => {
            audioService.playClickSound();
            setViewSize('expanded');
          }}
          className="flex items-center gap-1.5 min-w-0 cursor-pointer group"
          title="توسيع لوحة الأداء الحية"
        >
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
          </span>
          <span className="text-[10px] font-black text-white group-hover:text-cyan-300 transition-colors truncate">
            الأداء الحي · {categoryLabel}
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setMetricMode((m) => (m === 'activity' ? 'price' : 'activity'));
            }}
            title={metricMode === 'activity' ? 'التبديل لمؤشر الأسعار' : 'التبديل لحجم النشاط'}
            className={`px-1.5 py-0.5 rounded-md text-[8px] font-black border cursor-pointer transition-colors ${
              metricMode === 'activity'
                ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-300'
                : 'bg-amber-500/15 border-amber-400/50 text-amber-300'
            }`}
          >
            {metricMode === 'activity' ? 'النشاط' : 'الأسعار'}
          </button>
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setViewSize('expanded');
            }}
            title="توسيع الرسم البياني"
            aria-label="توسيع الرسم البياني"
            className="w-5 h-5 rounded-md bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-cyan-300 flex items-center justify-center text-[9px] cursor-pointer"
          >
            <i className="fa-solid fa-up-right-and-down-left-from-center" />
          </button>
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setViewSize('minimized');
            }}
            title="تصغير اللوحة"
            aria-label="تصغير اللوحة"
            className="w-5 h-5 rounded-md bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-[9px] cursor-pointer"
          >
            <i className="fa-solid fa-minus" />
          </button>
        </div>
      </div>

      {/* Smooth Compact Recharts Sparkline */}
      <div
        onClick={() => {
          audioService.playClickSound();
          setViewSize('expanded');
        }}
        className="px-1.5 cursor-pointer"
        dir="ltr"
        title="اضغط لعرض التفاصيل الكاملة"
      >
        <ResponsiveContainer width="100%" height={46} minWidth={140} minHeight={44}>
          <AreaChart data={stats.chartData} margin={{ top: 4, right: 4, left: 4, bottom: 2 }}>
            <defs>
              <linearGradient id="perfCompactGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor={metricMode === 'activity' ? '#22d3ee' : '#fbbf24'}
                  stopOpacity={0.5}
                />
                <stop
                  offset="95%"
                  stopColor={metricMode === 'activity' ? '#22d3ee' : '#fbbf24'}
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <Area
              type="monotone"
              dataKey={metricMode === 'activity' ? 'demandIndex' : 'rawAvgPrice'}
              stroke={metricMode === 'activity' ? '#22d3ee' : '#fbbf24'}
              strokeWidth={1.85}
              fillOpacity={1}
              fill="url(#perfCompactGrad)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Micro Live Metrics Footer */}
      <div className="px-2.5 pb-1.5 flex items-center justify-between text-[9px] border-t border-neutral-800/70 pt-1">
        <span className="text-neutral-300 font-bold truncate">
          {metricMode === 'activity'
            ? `${stats.latestDemand} طلب · ${stats.count} عرض`
            : `متوسط: ${stats.latestPrice.toLocaleString()} ر.س`}
        </span>
        <span
          className={`font-mono font-black shrink-0 ${
            isPositive ? 'text-emerald-300' : 'text-amber-300'
          }`}
        >
          {isPositive ? `+${stats.activeDelta}%` : `${stats.activeDelta}%`}
        </span>
      </div>
    </div>
  );
};
