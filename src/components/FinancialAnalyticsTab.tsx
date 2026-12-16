import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { audioService } from '../services/audioService.ts';

type TimeRangeKey = '7d' | '30d' | '6m';
type SeriesViewKey = 'combined' | 'revenue' | 'engagement';

interface FinancialAnalyticsTabProps {
  totalSar: number;
  monthSar: number;
  diamonds: number;
  rpmSar: number;
}

interface TimelineDataPoint {
  period: string;
  revenueSar: number;
  engagementK: number;
  viewsK: number;
  growthPct: number;
}

interface SourceBreakdownPoint {
  source: string;
  currentSar: number;
  previousSar: number;
}

interface TimelineTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    payload?: TimelineDataPoint;
  }>;
}

const TimelineChartTooltip: React.FC<TimelineTooltipProps> = ({ active, label, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div
      dir="rtl"
      className="rounded-xl bg-neutral-950/95 backdrop-blur-xl border border-neutral-700 px-3 py-2.5 shadow-2xl text-right min-w-[170px]"
    >
      <div className="text-[11px] font-black text-white border-b border-neutral-800 pb-1 mb-1.5">
        {label}
      </div>
      <div className="space-y-1 text-[11px]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-cyan-300 font-bold">الأرباح:</span>
          <span className="font-mono font-black text-white tabular-nums">
            {point.revenueSar.toLocaleString()} ر.س
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-300 font-bold">تفاعل الجمهور:</span>
          <span className="font-mono font-black text-white tabular-nums">
            {point.engagementK.toLocaleString()} ألف
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-neutral-400">المشاهدات:</span>
          <span className="font-mono font-bold text-neutral-200 tabular-nums">
            {point.viewsK.toLocaleString()} ألف
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-neutral-800/80">
          <span className="text-neutral-400">معدل النمو:</span>
          <span
            className={`font-mono font-black tabular-nums ${
              point.growthPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {point.growthPct >= 0 ? `+${point.growthPct}%` : `${point.growthPct}%`}
          </span>
        </div>
      </div>
    </div>
  );
};

interface BreakdownTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    payload?: SourceBreakdownPoint;
  }>;
}

const BreakdownChartTooltip: React.FC<BreakdownTooltipProps> = ({ active, label, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div
      dir="rtl"
      className="rounded-xl bg-neutral-950/95 backdrop-blur-xl border border-neutral-700 px-3 py-2 shadow-2xl text-right"
    >
      <div className="text-[11px] font-black text-white border-b border-neutral-800 pb-1 mb-1">
        {label}
      </div>
      <div className="space-y-0.5 text-[11px]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-cyan-300 font-bold">الفترة الحالية:</span>
          <span className="font-mono font-black text-white tabular-nums">
            {point.currentSar.toLocaleString()} ر.س
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-neutral-400">الفترة السابقة:</span>
          <span className="font-mono font-bold text-neutral-300 tabular-nums">
            {point.previousSar.toLocaleString()} ر.س
          </span>
        </div>
      </div>
    </div>
  );
};

export const FinancialAnalyticsTab: React.FC<FinancialAnalyticsTabProps> = ({
  totalSar,
  monthSar,
  diamonds,
  rpmSar,
}) => {
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('30d');
  const [seriesView, setSeriesView] = useState<SeriesViewKey>('combined');

  const analyticsData = useMemo(() => {
    const hasActivity = totalSar > 0 || monthSar > 0;
    const scaleFactor = hasActivity ? Math.max(0.1, monthSar / 26400) : 0;

    if (!hasActivity) {
      const emptyLabels =
        timeRange === '7d'
          ? ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']
          : timeRange === '30d'
          ? ['الأسبوع 1', 'الأسبوع 2', 'الأسبوع 3', 'الأسبوع 4']
          : ['يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر'];
      const series: TimelineDataPoint[] = emptyLabels.map((period) => ({
        period,
        revenueSar: 0,
        engagementK: 0,
        viewsK: 0,
        growthPct: 0,
      }));
      const sources: SourceBreakdownPoint[] = [
        { source: 'هدايا البث', currentSar: 0, previousSar: 0 },
        { source: 'المشاهدات', currentSar: 0, previousSar: 0 },
        { source: 'الرعايات', currentSar: 0, previousSar: 0 },
      ];
      return {
        series,
        totalPeriodRevenue: 0,
        totalEngagementK: 0,
        avgRevenue: 0,
        growthHeadline: '0%',
        sources,
      };
    }

    if (timeRange === '7d') {
      const series: TimelineDataPoint[] = [
        { period: 'السبت', revenueSar: Math.round(780 * scaleFactor), engagementK: 42, viewsK: 310, growthPct: 6.4 },
        { period: 'الأحد', revenueSar: Math.round(920 * scaleFactor), engagementK: 51, viewsK: 365, growthPct: 11.2 },
        { period: 'الإثنين', revenueSar: Math.round(860 * scaleFactor), engagementK: 48, viewsK: 340, growthPct: 8.5 },
        { period: 'الثلاثاء', revenueSar: Math.round(1180 * scaleFactor), engagementK: 67, viewsK: 455, growthPct: 18.9 },
        { period: 'الأربعاء', revenueSar: Math.round(1340 * scaleFactor), engagementK: 76, viewsK: 520, growthPct: 22.4 },
        { period: 'الخميس', revenueSar: Math.round(1690 * scaleFactor), engagementK: 94, viewsK: 640, growthPct: 29.1 },
        { period: 'الجمعة', revenueSar: Math.round(1950 * scaleFactor), engagementK: 112, viewsK: 760, growthPct: 34.6 },
      ];
      const totalPeriodRevenue = series.reduce((s, d) => s + d.revenueSar, 0);
      const totalEngagementK = series.reduce((s, d) => s + d.engagementK, 0);
      const avgRevenue = Math.round(totalPeriodRevenue / series.length);
      const sources: SourceBreakdownPoint[] = [
        { source: 'هدايا البث', currentSar: Math.round(totalPeriodRevenue * 0.44), previousSar: Math.round(totalPeriodRevenue * 0.34) },
        { source: 'المشاهدات', currentSar: Math.round(totalPeriodRevenue * 0.34), previousSar: Math.round(totalPeriodRevenue * 0.28) },
        { source: 'الرعايات', currentSar: Math.round(totalPeriodRevenue * 0.22), previousSar: Math.round(totalPeriodRevenue * 0.16) },
      ];
      return { series, totalPeriodRevenue, totalEngagementK, avgRevenue, growthHeadline: '+26.4%', sources };
    }

    if (timeRange === '30d') {
      const series: TimelineDataPoint[] = [
        { period: 'الأسبوع 1', revenueSar: Math.round(4900 * scaleFactor), engagementK: 245, viewsK: 1620, growthPct: 9.2 },
        { period: 'الأسبوع 2', revenueSar: Math.round(5850 * scaleFactor), engagementK: 298, viewsK: 1940, growthPct: 14.8 },
        { period: 'الأسبوع 3', revenueSar: Math.round(7120 * scaleFactor), engagementK: 374, viewsK: 2410, growthPct: 21.7 },
        { period: 'الأسبوع 4', revenueSar: Math.round(8530 * scaleFactor), engagementK: 452, viewsK: 2980, growthPct: 28.5 },
      ];
      const totalPeriodRevenue = series.reduce((s, d) => s + d.revenueSar, 0);
      const totalEngagementK = series.reduce((s, d) => s + d.engagementK, 0);
      const avgRevenue = Math.round(totalPeriodRevenue / series.length);
      const sources: SourceBreakdownPoint[] = [
        { source: 'هدايا البث', currentSar: Math.round(totalPeriodRevenue * 0.41), previousSar: Math.round(totalPeriodRevenue * 0.32) },
        { source: 'المشاهدات', currentSar: Math.round(totalPeriodRevenue * 0.35), previousSar: Math.round(totalPeriodRevenue * 0.27) },
        { source: 'الرعايات', currentSar: Math.round(totalPeriodRevenue * 0.24), previousSar: Math.round(totalPeriodRevenue * 0.19) },
      ];
      return { series, totalPeriodRevenue, totalEngagementK, avgRevenue, growthHeadline: '+28.5%', sources };
    }

    const series: TimelineDataPoint[] = [
      { period: 'يونيو', revenueSar: Math.round(9400 * scaleFactor), engagementK: 420, viewsK: 2850, growthPct: 8.1 },
      { period: 'يوليو', revenueSar: Math.round(11800 * scaleFactor), engagementK: 515, viewsK: 3420, growthPct: 14.5 },
      { period: 'أغسطس', revenueSar: Math.round(14200 * scaleFactor), engagementK: 640, viewsK: 4180, growthPct: 20.3 },
      { period: 'سبتمبر', revenueSar: Math.round(17900 * scaleFactor), engagementK: 790, viewsK: 5120, growthPct: 26.1 },
      { period: 'أكتوبر', revenueSar: Math.round(21600 * scaleFactor), engagementK: 960, viewsK: 6340, growthPct: 31.4 },
      { period: 'نوفمبر', revenueSar: Math.round(26400 * scaleFactor), engagementK: 1185, viewsK: 7820, growthPct: 37.8 },
    ];
    const totalPeriodRevenue = series.reduce((s, d) => s + d.revenueSar, 0);
    const totalEngagementK = series.reduce((s, d) => s + d.engagementK, 0);
    const avgRevenue = Math.round(totalPeriodRevenue / series.length);
    const sources: SourceBreakdownPoint[] = [
      { source: 'هدايا البث', currentSar: Math.round(totalPeriodRevenue * 0.39), previousSar: Math.round(totalPeriodRevenue * 0.27) },
      { source: 'المشاهدات', currentSar: Math.round(totalPeriodRevenue * 0.33), previousSar: Math.round(totalPeriodRevenue * 0.24) },
      { source: 'الرعايات', currentSar: Math.round(totalPeriodRevenue * 0.28), previousSar: Math.round(totalPeriodRevenue * 0.17) },
    ];
    return { series, totalPeriodRevenue, totalEngagementK, avgRevenue, growthHeadline: '+37.8%', sources };
  }, [totalSar, monthSar, timeRange]);

  return (
    <div className="space-y-3.5 animate-in fade-in text-right">
      {/* Top Controls: Time Range & Series Focus */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-900 border border-neutral-800">
          {(
            [
              { id: '7d', label: '7 أيام' },
              { id: '30d', label: '30 يوماً' },
              { id: '6m', label: '6 أشهر' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setTimeRange(item.id);
              }}
              className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                timeRange === item.id
                  ? 'bg-cyan-500 text-black font-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-900 border border-neutral-800">
          {(
            [
              { id: 'combined', label: 'الكل' },
              { id: 'revenue', label: 'الأرباح' },
              { id: 'engagement', label: 'التفاعل' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setSeriesView(mode.id);
              }}
              className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                seriesView === mode.id
                  ? 'bg-amber-400 text-black font-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800">
          <span className="text-[10px] text-neutral-400 block">عوائد الفترة</span>
          <span className="text-sm font-black text-white font-mono tabular-nums block mt-0.5">
            {analyticsData.totalPeriodRevenue.toLocaleString()} ر.س
          </span>
          <span className="text-[10px] font-mono font-bold text-emerald-400 tabular-nums">
            {analyticsData.growthHeadline} نمو
          </span>
        </div>

        <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800">
          <span className="text-[10px] text-neutral-400 block">تفاعل الجمهور</span>
          <span className="text-sm font-black text-amber-300 font-mono tabular-nums block mt-0.5">
            {analyticsData.totalEngagementK.toLocaleString()} ألف
          </span>
          <span className="text-[10px] text-neutral-400 block tabular-nums">
            RPM {rpmSar.toFixed(1)} ر.س
          </span>
        </div>

        <div className="p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800">
          <span className="text-[10px] text-neutral-400 block">متوسط الفترة</span>
          <span className="text-sm font-black text-cyan-300 font-mono tabular-nums block mt-0.5">
            {analyticsData.avgRevenue.toLocaleString()} ر.س
          </span>
          <span className="text-[10px] text-neutral-400 block tabular-nums">
            {diamonds.toLocaleString()} ماسة
          </span>
        </div>
      </div>

      {/* Primary Interactive Chart: Earnings Growth & Audience Engagement Over Time */}
      <div className="p-3.5 rounded-2xl bg-neutral-900/75 border border-neutral-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-black text-white">نمو الأرباح وتفاعل الجمهور عبر الوقت</h3>
            <p className="text-[10px] text-neutral-400">
              مرّر أو المس أي نقطة لعرض تفاصيل العوائد والتفاعل
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] shrink-0">
            {seriesView !== 'engagement' && (
              <span className="flex items-center gap-1 text-cyan-300 font-bold">
                <span className="w-2.5 h-0.5 rounded bg-cyan-400 inline-block" />
                الأرباح
              </span>
            )}
            {seriesView !== 'revenue' && (
              <span className="flex items-center gap-1 text-amber-300 font-bold">
                <span className="w-2.5 h-0.5 rounded bg-amber-400 inline-block" />
                التفاعل
              </span>
            )}
          </div>
        </div>

        <div className="w-full h-[215px]" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={analyticsData.series}
              margin={{ top: 8, right: 6, left: -14, bottom: 0 }}
            >
              <defs>
                <linearGradient id="sariRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.38} />
                  <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="sariEngagementGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.02} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
              <XAxis
                dataKey="period"
                tick={{ fill: '#a3a3a3', fontSize: 10 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="rev"
                hide={seriesView === 'engagement'}
                tick={{ fill: '#67e8f9', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val: number) =>
                  val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`
                }
              />
              <YAxis
                yAxisId="eng"
                orientation="right"
                hide={seriesView === 'revenue'}
                tick={{ fill: '#fcd34d', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val: number) => `${val}k`}
              />
              <Tooltip content={<TimelineChartTooltip />} />

              {seriesView !== 'engagement' && (
                <Area
                  yAxisId="rev"
                  type="monotone"
                  dataKey="revenueSar"
                  name="الأرباح (ر.س)"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  fill="url(#sariRevenueGrad)"
                  activeDot={{ r: 5, fill: '#22d3ee', stroke: '#09090b', strokeWidth: 2 }}
                />
              )}

              {seriesView === 'engagement' ? (
                <Area
                  yAxisId="eng"
                  type="monotone"
                  dataKey="engagementK"
                  name="تفاعل الجمهور (ألف)"
                  stroke="#fbbf24"
                  strokeWidth={2.5}
                  fill="url(#sariEngagementGrad)"
                  activeDot={{ r: 5, fill: '#fbbf24', stroke: '#09090b', strokeWidth: 2 }}
                />
              ) : seriesView === 'combined' ? (
                <Line
                  yAxisId="eng"
                  type="monotone"
                  dataKey="engagementK"
                  name="تفاعل الجمهور (ألف)"
                  stroke="#fbbf24"
                  strokeWidth={2.2}
                  dot={{ r: 3, fill: '#fbbf24', strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: '#fbbf24', stroke: '#09090b', strokeWidth: 2 }}
                />
              ) : null}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Secondary Interactive Chart: Income Sources Comparison */}
      <div className="p-3.5 rounded-2xl bg-neutral-900/75 border border-neutral-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-black text-white">توزيع مصادر الدخل</h3>
            <p className="text-[10px] text-neutral-400">
              مقارنة الفترة الحالية بالفترة السابقة (الرصيد المتاح: {totalSar.toLocaleString()} ر.س)
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] shrink-0">
            <span className="flex items-center gap-1 text-cyan-300 font-bold">
              <span className="w-2 h-2 rounded-xs bg-cyan-400 inline-block" />
              الحالية
            </span>
            <span className="flex items-center gap-1 text-neutral-400 font-bold">
              <span className="w-2 h-2 rounded-xs bg-neutral-600 inline-block" />
              السابقة
            </span>
          </div>
        </div>

        <div className="w-full h-[155px]" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analyticsData.sources}
              margin={{ top: 6, right: 6, left: -12, bottom: 0 }}
              barGap={6}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="source"
                tick={{ fill: '#d4d4d4', fontSize: 10 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#a3a3a3', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val: number) =>
                  val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`
                }
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                content={<BreakdownChartTooltip />}
              />
              <Bar
                dataKey="currentSar"
                name="الفترة الحالية"
                fill="#22d3ee"
                radius={[6, 6, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                dataKey="previousSar"
                name="الفترة السابقة"
                fill="#52525b"
                radius={[6, 6, 0, 0]}
                maxBarSize={32}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
