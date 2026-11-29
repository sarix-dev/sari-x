import React, { useEffect, useMemo, useState } from 'react';
import {
  OWNER_CONFIG_EVENT,
  OwnerQuickConfig,
  readOwnerQuickConfig,
} from './SariOwnerQuickPanel.tsx';

export type WalletCurrency = 'USD' | 'SAR' | 'YER' | 'EUR';
export type WalletMode = 'transfer' | 'deposit' | 'settings';
export type GatewayEnvironment = 'sandbox' | 'live';

export interface CurrencyRateConfig {
  code: WalletCurrency;
  label: string;
  symbol: string;
  ratePerUsd: number; // كم وحدة من العملة تساوي 1 دولار
}

export interface BankBridgeSettings {
  environment: GatewayEnvironment;
  providerName: string;
  ownerSettlementAccount: string; // حساب/معرف المالك لاستقبال عمولة 5%
  apiEndpoint: string; // مسار الخادم/البوابة للربط الفعلي لاحقاً
  autoSettleCommission: boolean; // تفعيل التحويل/الترحيل التلقائي للعمولة
  isWalletFrozen: boolean; // قفل طوارئ للمحفظة عند الحاجة
}

export interface WalletTransactionRecord {
  id: string;
  type: 'transfer' | 'deposit' | 'commission_settlement';
  targetOrSource: string;
  currency: WalletCurrency;
  grossAmount: number;
  feeAmount: number; // 5% عند التحويل فقط
  netAmount: number;
  usdEquivalent: number;
  rateUsed: number;
  timestamp: string;
  bridgeStatus: 'محلي (تجريبي)' | 'جاهز للربط البنكي' | 'مرحّل لحساب المالك';
}

export const OWNER_FEE_RATE = 0.05; // 5% عمولة المالك عند التحويل فقط
export const MAX_WALLET_CAP_USD = 500;
export const MAX_WALLET_LIMIT_USD = MAX_WALLET_CAP_USD;

export const DEFAULT_CURRENCY_RATES: Record<WalletCurrency, CurrencyRateConfig> = {
  USD: { code: 'USD', label: 'دولار أمريكي', symbol: '$', ratePerUsd: 1 },
  SAR: { code: 'SAR', label: 'ريال سعودي', symbol: 'ر.س', ratePerUsd: 3.75 },
  YER: { code: 'YER', label: 'ريال يمني', symbol: 'ر.ي', ratePerUsd: 530 },
  EUR: { code: 'EUR', label: 'يورو أوروبي', symbol: '€', ratePerUsd: 0.92 },
};

const DEFAULT_BRIDGE_SETTINGS: BankBridgeSettings = {
  environment: 'sandbox',
  providerName: 'بوابة ساري X لمعالجة الطلبات',
  ownerSettlementAccount: 'SARI_PLATFORM_SETTLEMENT',
  apiEndpoint: 'https://api.sarix.app/v1/wallet/settlement',
  autoSettleCommission: true,
  isWalletFrozen: false,
};

const STORAGE_KEY = 'sari_x_internal_wallet_future_v1';
const LEGACY_STORAGE_KEY = 'sari_x_isolated_wallet_v1';

// أيقونة "حصالة الزلط القديمة" الكلاسيكية المزخرفة (SVG)
export const ClassicPiggyBankIcon: React.FC<{ className?: string }> = ({
  className = 'w-11 h-11',
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="حصالة الزلط الكلاسيكية"
  >
    <path
      d="M16 50H48L50 55H14L16 50Z"
      fill="#78350F"
      stroke="#F59E0B"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M20 18C20 14.6863 25.3726 12 32 12C38.6274 12 44 14.6863 44 18V22C50.5 25 54 31.5 54 38C54 45 48 50 32 50C16 50 10 45 10 38C10 31.5 13.5 25 20 22V18Z"
      fill="#92400E"
      stroke="#FBBF24"
      strokeWidth="2.2"
    />
    <path
      d="M14 37C21 40 43 40 50 37"
      stroke="#FCD34D"
      strokeWidth="1.8"
      strokeDasharray="3 2"
    />
    <rect x="25" y="14.5" width="14" height="2.6" rx="1.3" fill="#FDE68A" />
    <circle
      cx="32"
      cy="31"
      r="5"
      fill="#F59E0B"
      fillOpacity="0.25"
      stroke="#FBBF24"
      strokeWidth="1.5"
    />
    <path
      d="M32 28.5V33.5M30.2 30H33.8"
      stroke="#FDE68A"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export const ClassicMoneyBoxIcon = ClassicPiggyBankIcon;

// طبقة الربط المستقبلية مع الحساب البنكي / الخادم (جاهزة للتفعيل دون تغيير واجهة المحفظة)
export async function dispatchWalletEventToFutureBridge(
  bridge: BankBridgeSettings,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; mode: GatewayEnvironment; message: string }> {
  if (bridge.environment === 'sandbox' || !bridge.apiEndpoint.trim()) {
    return {
      ok: true,
      mode: 'sandbox',
      message: 'تم التسجيل محلياً بنجاح (وضع التجربة Sandbox جاهز للربط البنكي).',
    };
  }

  try {
    const response = await fetch(bridge.apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: bridge.providerName,
        ownerAccount: bridge.ownerSettlementAccount,
        ...payload,
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        mode: 'live',
        message: `تعذر إتمام الربط المباشر (رمز الاستجابة: ${response.status}).`,
      };
    }

    return {
      ok: true,
      mode: 'live',
      message: 'تم إرسال العملية وتسجيلها عبر بوابة الربط بنجاح.',
    };
  } catch {
    return {
      ok: false,
      mode: 'live',
      message: 'تعذر الوصول لنقطة الربط حالياً؛ تم الإبقاء على السجل المحلي بأمان.',
    };
  }
}

export const SariInternalWalletModule: React.FC = () => {
  const [ownerConfig, setOwnerConfig] = useState<OwnerQuickConfig>(() => readOwnerQuickConfig());

  useEffect(() => {
    const syncConfig = () => setOwnerConfig(readOwnerQuickConfig());
    window.addEventListener(OWNER_CONFIG_EVENT, syncConfig);
    window.addEventListener('storage', syncConfig);
    return () => {
      window.removeEventListener(OWNER_CONFIG_EVENT, syncConfig);
      window.removeEventListener('storage', syncConfig);
    };
  }, []);

  const effectiveCapUsd = ownerConfig.walletCapUsd > 0 ? ownerConfig.walletCapUsd : MAX_WALLET_CAP_USD;
  const effectiveFeePercent = Math.min(50, Math.max(0, ownerConfig.commissionPercent));
  const effectiveFeeRate = effectiveFeePercent / 100;

  const [balanceUsd, setBalanceUsd] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.balanceUsd === 'number') {
          return Math.max(parsed.balanceUsd, 0);
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return 180;
  });

  const [ownerCommissionUsd, setOwnerCommissionUsd] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.ownerCommissionUsd === 'number') {
          return Math.max(parsed.ownerCommissionUsd, 0);
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return 0;
  });

  const [rates, setRates] = useState<Record<WalletCurrency, CurrencyRateConfig>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.rates) return parsed.rates;
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_CURRENCY_RATES;
  });

  const [bridgeSettings, setBridgeSettings] = useState<BankBridgeSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.bridgeSettings) {
          return { ...DEFAULT_BRIDGE_SETTINGS, ...parsed.bridgeSettings };
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_BRIDGE_SETTINGS;
  });

  const [records, setRecords] = useState<WalletTransactionRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved).records ?? [];
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  const [currency, setCurrency] = useState<WalletCurrency>('USD');
  const [mode, setMode] = useState<WalletMode>('transfer');
  const [targetWallet, setTargetWallet] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [rateDraft, setRateDraft] = useState<string>(String(DEFAULT_CURRENCY_RATES.USD.ratePerUsd));
  const [statusBanner, setStatusBanner] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          balanceUsd,
          ownerCommissionUsd,
          rates,
          bridgeSettings,
          records,
        })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [balanceUsd, ownerCommissionUsd, rates, bridgeSettings, records]);

  useEffect(() => {
    setRateDraft(String(rates[currency].ratePerUsd));
  }, [currency, rates]);

  const activeCurrency = rates[currency];
  const rate = activeCurrency.ratePerUsd > 0 ? activeCurrency.ratePerUsd : 1;

  const displayBalance = useMemo(
    () => Number((balanceUsd * rate).toFixed(2)),
    [balanceUsd, rate]
  );

  const displayOwnerCommission = useMemo(
    () => Number((ownerCommissionUsd * rate).toFixed(2)),
    [ownerCommissionUsd, rate]
  );

  const remainingCapUsd = useMemo(
    () => Number(Math.max(effectiveCapUsd - balanceUsd, 0).toFixed(2)),
    [effectiveCapUsd, balanceUsd]
  );

  const capProgressPercent = useMemo(
    () => Math.min(Math.round((balanceUsd / effectiveCapUsd) * 100), 100),
    [balanceUsd, effectiveCapUsd]
  );

  const isLowBalance = balanceUsd < effectiveCapUsd * 0.2;
  const isCriticalBalance = balanceUsd < effectiveCapUsd * 0.1;

  const numericAmount = Number(amountInput) || 0;

  // حسابات المعاينة: العمولة تُخصم عند التحويل فقط، ولا تُخصم عند الإيداع
  const preview = useMemo(() => {
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return { gross: 0, fee: 0, net: 0, usdGross: 0, usdFee: 0 };
    }
    const fee = mode === 'transfer' ? Number((numericAmount * effectiveFeeRate).toFixed(2)) : 0;
    const net = mode === 'transfer' ? Number((numericAmount - fee).toFixed(2)) : numericAmount;
    const usdGross = Number((numericAmount / rate).toFixed(2));
    const usdFee = Number((fee / rate).toFixed(2));
    return { gross: numericAmount, fee, net, usdGross, usdFee };
  }, [numericAmount, mode, rate, effectiveFeeRate]);

  const handleSaveCurrencyRate = () => {
    const parsed = Number(rateDraft);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setStatusBanner({ text: 'أدخل سعر صرف صحيح أكبر من الصفر.', isError: true });
      return;
    }
    setRates((prev) => ({
      ...prev,
      [currency]: { ...prev[currency], ratePerUsd: parsed },
    }));
    setStatusBanner({
      text: `تم تحديث سعر صرف (${currency}): 1$ = ${parsed} ${activeCurrency.symbol}.`,
    });
  };

  const handleWalletOperation = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);

    if (ownerConfig.emergencyFreeze || bridgeSettings.isWalletFrozen) {
      setStatusBanner({
        text: ownerConfig.emergencyFreeze
          ? 'تم تجميد عمليات المحفظة مؤقتاً عبر قفل الطوارئ الإداري.'
          : 'المحفظة الداخلية متوقفة مؤقتاً من الإعدادات الأمنية.',
        isError: true,
      });
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setStatusBanner({ text: 'يرجى إدخال مبلغ صحيح أكبر من الصفر.', isError: true });
      return;
    }

    if (preview.usdGross > effectiveCapUsd) {
      setStatusBanner({
        text: `المبلغ يعادل (${preview.usdGross}$) وهو يتجاوز سقف المحفظة الداخلية (${effectiveCapUsd}$). الصفقات والبيوعات الكبيرة تتم عبر البنوك.`,
        isError: true,
      });
      return;
    }

    const nowLabel = new Date().toLocaleTimeString('ar-YE', {
      hour: '2-digit',
      minute: '2-digit',
    });

    // 1) الإيداع: بدون خصم عمولة
    if (mode === 'deposit') {
      if (preview.usdGross > remainingCapUsd) {
        setStatusBanner({
          text: `الإيداع يتجاوز الحد المتبقي من سقف المحفظة (${remainingCapUsd}$).`,
          isError: true,
        });
        return;
      }

      const nextBalanceUsd = Number((balanceUsd + preview.usdGross).toFixed(2));
      const tx: WalletTransactionRecord = {
        id: `DEP-${Date.now().toString().slice(-6)}`,
        type: 'deposit',
        targetOrSource: 'إيداع للمحفظة الداخلية (بدون عمولة)',
        currency,
        grossAmount: preview.gross,
        feeAmount: 0,
        netAmount: preview.net,
        usdEquivalent: preview.usdGross,
        rateUsed: rate,
        timestamp: nowLabel,
        bridgeStatus: bridgeSettings.environment === 'live' ? 'جاهز للربط البنكي' : 'محلي (تجريبي)',
      };

      setBalanceUsd(nextBalanceUsd);
      setRecords((prev) => [tx, ...prev]);
      setAmountInput('');
      setStatusBanner({
        text: `تم إيداع ${preview.gross.toLocaleString()} ${activeCurrency.symbol} بالكامل دون أي عمولة.`,
      });
      return;
    }

    // 2) التحويل: خصم 5% لصالح المالك تلقائياً
    const cleanTarget = targetWallet.trim();
    if (!cleanTarget) {
      setStatusBanner({ text: 'يرجى إدخال معرف أو رقم المحفظة المستهدفة.', isError: true });
      return;
    }

    if (preview.usdGross > balanceUsd) {
      setStatusBanner({
        text: 'الرصيد المتاح في المحفظة الداخلية غير كافٍ لإتمام التحويل.',
        isError: true,
      });
      return;
    }

    const nextBalanceUsd = Number((balanceUsd - preview.usdGross).toFixed(2));
    const nextCommissionUsd = Number((ownerCommissionUsd + preview.usdFee).toFixed(2));

    const tx: WalletTransactionRecord = {
      id: `TRF-${Date.now().toString().slice(-6)}`,
      type: 'transfer',
      targetOrSource: cleanTarget,
      currency,
      grossAmount: preview.gross,
      feeAmount: preview.fee,
      netAmount: preview.net,
      usdEquivalent: preview.usdGross,
      rateUsed: rate,
      timestamp: nowLabel,
      bridgeStatus: bridgeSettings.autoSettleCommission ? 'مرحّل لحساب المالك' : 'محلي (تجريبي)',
    };

    setBalanceUsd(nextBalanceUsd);
    setOwnerCommissionUsd(nextCommissionUsd);
    setRecords((prev) => [tx, ...prev]);
    setTargetWallet('');
    setAmountInput('');

    const bridgeResult = await dispatchWalletEventToFutureBridge(bridgeSettings, {
      txId: tx.id,
      targetWallet: cleanTarget,
      grossAmount: preview.gross,
      ownerCommissionAmount: preview.fee,
      netTransferAmount: preview.net,
      currency,
    });

    setStatusBanner({
      text: `تم تحويل صافي ${preview.net.toLocaleString()} ${activeCurrency.symbol} إلى (${cleanTarget})، وخصم عمولة المالك ${effectiveFeePercent}% (${preview.fee.toLocaleString()} ${activeCurrency.symbol}) لحساب (${bridgeSettings.ownerSettlementAccount}). ${bridgeResult.message}`,
    });
  };

  // ترحيل/تسوية رصيد العمولات المتراكمة إلى حساب المالك
  const handleSettleOwnerCommission = async () => {
    setStatusBanner(null);
    if (ownerConfig.emergencyFreeze || bridgeSettings.isWalletFrozen) {
      setStatusBanner({
        text: 'لا يمكن ترحيل العمولات أثناء تفعيل قفل الطوارئ الإداري.',
        isError: true,
      });
      return;
    }
    if (ownerCommissionUsd <= 0) {
      setStatusBanner({ text: 'لا يوجد رصيد عمولات متراكم للترحيل حالياً.', isError: true });
      return;
    }

    const settledAmountCurrency = Number((ownerCommissionUsd * rate).toFixed(2));
    const settledUsd = ownerCommissionUsd;

    const bridgeRes = await dispatchWalletEventToFutureBridge(bridgeSettings, {
      action: 'settle_owner_commission',
      amountUsd: settledUsd,
      amountCurrency: settledAmountCurrency,
      currency,
    });

    const settleRecord: WalletTransactionRecord = {
      id: `STL-${Date.now().toString().slice(-6)}`,
      type: 'commission_settlement',
      targetOrSource: `حساب المالك: ${bridgeSettings.ownerSettlementAccount}`,
      currency,
      grossAmount: settledAmountCurrency,
      feeAmount: 0,
      netAmount: settledAmountCurrency,
      usdEquivalent: settledUsd,
      rateUsed: rate,
      timestamp: new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
      bridgeStatus: 'مرحّل لحساب المالك',
    };

    setOwnerCommissionUsd(0);
    setRecords((prev) => [settleRecord, ...prev]);
    setStatusBanner({
      text: `تم ترحيل عمولة (${settledAmountCurrency.toLocaleString()} ${activeCurrency.symbol} / $${settledUsd}) إلى حساب المالك (${bridgeSettings.ownerSettlementAccount}). ${bridgeRes.message}`,
    });
  };

  if (!ownerConfig.enableInternalWallet) {
    return (
      <section className="bg-zinc-950 text-white p-5 rounded-2xl border border-zinc-800 text-center space-y-2.5 animate-in fade-in">
        <ClassicPiggyBankIcon className="w-12 h-12 mx-auto opacity-60" />
        <h3 className="text-sm font-black text-amber-400">المحفظة الداخلية متوقفة مؤقتاً</h3>
        <p className="text-xs text-zinc-400 leading-relaxed">
          تم تعطيل المحفظة الداخلية مؤقتاً من لوحة تحكم المالك؛ أرصدتك وسجلاتك محفوظة بأمان.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-zinc-950 text-white p-3.5 rounded-2xl border border-amber-500/35 space-y-3.5 animate-in fade-in">
      {ownerConfig.emergencyFreeze && (
        <div className="bg-rose-950/70 border border-rose-500/50 rounded-xl px-3 py-2 text-[11px] font-bold text-rose-200 flex items-center gap-2">
          <i className="fa-solid fa-lock text-rose-400" />
          <span>قفل الطوارئ الإداري مفعّل — العمليات الحساسة مجمدة مؤقتاً.</span>
        </div>
      )}

      {/* رأس المحفظة وأيقونة حصالة الزلط الكلاسيكية */}
      <div className="flex items-center justify-between bg-zinc-900 p-3 rounded-xl border border-zinc-800 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <ClassicPiggyBankIcon className="w-11 h-11 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-amber-400 truncate">محفظة ساري X الداخلية</h3>
            <p className="text-[11px] text-zinc-400 truncate">
              تحويلات وأرباح محدودة • عمولة تحويل {effectiveFeePercent}% • السقف {effectiveCapUsd}$
            </p>
          </div>
        </div>
        <span className="text-[10px] bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-1 rounded-full shrink-0 font-bold">
          {bridgeSettings.environment === 'live' ? 'مفعّلة' : 'محفظة داخلية'}
        </span>
      </div>

      {/* شريط العملات وفرق الصرف */}
      <div className="space-y-1.5">
        <div className="flex justify-between items-center text-[11px] text-zinc-400">
          <span>العملة وفرق الصرف:</span>
          <span className="font-mono text-amber-300" dir="ltr">
            1$ = {rate} {activeCurrency.symbol}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
          {(Object.keys(rates) as WalletCurrency[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => {
                setCurrency(code);
                setStatusBanner(null);
              }}
              className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                currency === code ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {code}
            </button>
          ))}
        </div>

        {currency !== 'USD' && (
          <div className="flex items-center gap-2 bg-zinc-900/70 p-2 rounded-lg border border-zinc-800">
            <span className="text-[11px] text-zinc-400 shrink-0">سعر الصرف (1$):</span>
            <input
              type="number"
              step="any"
              min="0.0001"
              value={rateDraft}
              onChange={(e) => setRateDraft(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1 text-xs text-white font-mono"
            />
            <button
              type="button"
              onClick={handleSaveCurrencyRate}
              className="bg-zinc-800 hover:bg-zinc-700 text-amber-300 px-2.5 py-1 rounded text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              تثبيت
            </button>
          </div>
        )}
      </div>

      {/* الرصيد المتاح ومؤشر سقف 500$ + رصيد عمولة المالك (5%) */}
      <div
        className={`bg-zinc-900/80 p-3.5 rounded-xl border space-y-2.5 transition-colors ${
          isCriticalBalance
            ? 'border-rose-500/50'
            : isLowBalance
            ? 'border-yellow-500/50'
            : 'border-zinc-800'
        }`}
      >
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-[11px] text-zinc-400">رصيد المحفظة ({activeCurrency.label})</p>
            <p
              className={`text-xl font-bold mt-0.5 font-mono tabular-nums transition-colors ${
                isCriticalBalance
                  ? 'text-rose-500'
                  : isLowBalance
                  ? 'text-yellow-400'
                  : 'text-emerald-400'
              }`}
            >
              {displayBalance.toLocaleString()}{' '}
              <span className="text-xs font-sans">{activeCurrency.symbol}</span>
            </p>
          </div>
          <div className="text-left text-[11px]">
            <p className="text-zinc-400">المتبقي من {effectiveCapUsd}$</p>
            <p className="text-amber-300 font-bold font-mono tabular-nums" dir="ltr">
              ${remainingCapUsd}
            </p>
          </div>
        </div>

        {isLowBalance && (
          <p
            className={`text-[11px] font-bold flex items-center gap-1.5 ${
              isCriticalBalance ? 'text-rose-400' : 'text-yellow-300'
            }`}
          >
            <i className="fa-solid fa-triangle-exclamation text-[10px]" />
            <span>
              {isCriticalBalance
                ? `تنبيه حرج: الرصيد المتاح أقل من 10% من الحد الأقصى للمحفظة ($${Number((effectiveCapUsd * 0.1).toFixed(2))} / ${effectiveCapUsd}$)`
                : `تنبيه: الرصيد المتاح أقل من 20% من الحد الأقصى للمحفظة ($${Number((effectiveCapUsd * 0.2).toFixed(2))} / ${effectiveCapUsd}$)`}
            </span>
          </p>
        )}

        <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all ${
              isCriticalBalance
                ? 'bg-rose-500'
                : isLowBalance
                ? 'bg-yellow-400'
                : 'bg-amber-400'
            }`}
            style={{ width: `${capProgressPercent}%` }}
          />
        </div>

        <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between text-[11px] gap-2">
          <div>
            <span className="text-zinc-400">عمولة المالك ({effectiveFeePercent}%): </span>
            <span className="text-amber-400 font-bold font-mono tabular-nums">
              {displayOwnerCommission.toLocaleString()} {activeCurrency.symbol}
            </span>
          </div>
          <button
            type="button"
            onClick={handleSettleOwnerCommission}
            className="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 px-2.5 py-1 rounded-lg font-semibold transition shrink-0 cursor-pointer"
          >
            ترحيل لحساب المالك
          </button>
        </div>
      </div>

      {/* تبديل الأوضاع: تحويل / إيداع / إعدادات الربط المستقبلية */}
      <div className="grid grid-cols-3 gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-xs">
        <button
          type="button"
          onClick={() => {
            setMode('transfer');
            setStatusBanner(null);
          }}
          className={`py-2 rounded-lg font-bold transition cursor-pointer ${
            mode === 'transfer' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          تحويل ({effectiveFeePercent}%)
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('deposit');
            setStatusBanner(null);
          }}
          className={`py-2 rounded-lg font-bold transition cursor-pointer ${
            mode === 'deposit' ? 'bg-emerald-500 text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          إيداع
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('settings');
            setStatusBanner(null);
          }}
          className={`py-2 rounded-lg font-bold transition cursor-pointer ${
            mode === 'settings' ? 'bg-cyan-500 text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          الربط والإعدادات
        </button>
      </div>

      {/* نموذج التحويل أو الإيداع */}
      {(mode === 'transfer' || mode === 'deposit') && (
        <form
          onSubmit={handleWalletOperation}
          className="bg-zinc-900/60 p-3.5 rounded-xl border border-zinc-800 space-y-2.5"
        >
          {mode === 'transfer' && (
            <input
              type="text"
              value={targetWallet}
              onChange={(e) => setTargetWallet(e.target.value)}
              placeholder="معرف أو رقم المحفظة المستهدفة"
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-hidden"
            />
          )}

          <input
            type="number"
            min="0.01"
            step="any"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder={`أدخل المبلغ بـ (${activeCurrency.symbol})`}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 focus:outline-hidden"
          />

          {numericAmount > 0 && (
            <div className="bg-zinc-950/90 p-2.5 rounded-lg border border-zinc-800 text-[11px] space-y-1">
              <div className="flex justify-between text-zinc-300">
                <span>المعادل بالدولار:</span>
                <span className="font-bold text-amber-300 font-mono" dir="ltr">
                  ${preview.usdGross.toFixed(2)}
                </span>
              </div>
              {mode === 'transfer' && (
                <>
                  <div className="flex justify-between text-amber-300">
                    <span>عمولة المالك ({effectiveFeePercent}%):</span>
                    <span className="font-mono">
                      -{preview.fee.toLocaleString()} {activeCurrency.symbol}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-400 font-bold">
                    <span>الصافي الواصل للمستلم:</span>
                    <span className="font-mono">
                      {preview.net.toLocaleString()} {activeCurrency.symbol}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}

          <button
            type="submit"
            className={`w-full font-bold py-2.5 rounded-lg text-xs transition cursor-pointer ${
              mode === 'transfer'
                ? 'bg-amber-500 hover:bg-amber-400 text-black'
                : 'bg-emerald-500 hover:bg-emerald-400 text-black'
            }`}
          >
            {mode === 'transfer'
              ? `تأكيد التحويل (خصم ${effectiveFeePercent}% عمولة)`
              : 'تأكيد الإيداع (بدون عمولة)'}
          </button>
        </form>
      )}

      {/* إعدادات المستقبل والربط البنكي */}
      {mode === 'settings' && (
        <div className="bg-zinc-900/60 p-3.5 rounded-xl border border-zinc-800 space-y-2.5 text-xs">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              حساب/معرّف المالك لاستقبال عمولة {effectiveFeePercent}%
            </label>
            <input
              type="text"
              value={bridgeSettings.ownerSettlementAccount}
              onChange={(e) =>
                setBridgeSettings((prev) => ({
                  ...prev,
                  ownerSettlementAccount: e.target.value,
                }))
              }
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              قناة / بوابة المعالجة
            </label>
            <input
              type="text"
              value={bridgeSettings.providerName}
              onChange={(e) =>
                setBridgeSettings((prev) => ({ ...prev, providerName: e.target.value }))
              }
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              رابط نقطة الربط (API Endpoint عند التفعيل)
            </label>
            <input
              type="text"
              dir="ltr"
              value={bridgeSettings.apiEndpoint}
              onChange={(e) =>
                setBridgeSettings((prev) => ({ ...prev, apiEndpoint: e.target.value }))
              }
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                setBridgeSettings((prev) => ({
                  ...prev,
                  environment: prev.environment === 'sandbox' ? 'live' : 'sandbox',
                }))
              }
              className="bg-zinc-800 hover:bg-zinc-700 text-cyan-300 py-2 rounded-lg text-[11px] font-bold cursor-pointer"
            >
              الوضع: {bridgeSettings.environment === 'live' ? 'إطلاق حي (Live)' : 'تجريبي (Sandbox)'}
            </button>

            <button
              type="button"
              onClick={() =>
                setBridgeSettings((prev) => ({
                  ...prev,
                  isWalletFrozen: !prev.isWalletFrozen,
                }))
              }
              className={`py-2 rounded-lg text-[11px] font-bold cursor-pointer ${
                bridgeSettings.isWalletFrozen
                  ? 'bg-rose-600 text-white'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-emerald-300'
              }`}
            >
              {bridgeSettings.isWalletFrozen ? 'المحفظة مجمدة (فتح)' : 'المحفظة نشطة (تجميد)'}
            </button>
          </div>
        </div>
      )}

      {statusBanner && (
        <p
          className={`text-xs leading-relaxed font-semibold ${
            statusBanner.isError ? 'text-rose-400' : 'text-emerald-400'
          }`}
        >
          {statusBanner.text}
        </p>
      )}

      {/* تنبيه الأمان الثابت */}
      <div className="bg-amber-950/35 border border-amber-500/40 rounded-xl p-3 text-[11px] leading-relaxed text-amber-200">
        <strong>تنبيه الأمان المالي:</strong> المحفظة الداخلية مخصصة للتحويلات والأرباح المحدودة
        (بحد أقصى {MAX_WALLET_CAP_USD}$، وعمولة 5% عند التحويل فقط). تخضع كافة عمليات الشحن
        والسحب والطلبات المالية الكبيرة لآلية المعالجة والمراجعة المعتمدة في ساري X عبر قنوات
        السحب والإيداع المتاحة لحماية أموال المستخدمين.
      </div>

      {/* سجل العمليات */}
      {records.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-zinc-300">سجل العمليات والعمولات</p>
          <div className="space-y-1.5 max-h-36 overflow-y-auto no-scrollbar">
            {records.map((rec) => (
              <div
                key={rec.id}
                className="flex justify-between items-center bg-zinc-900 px-3 py-2 rounded-lg border border-zinc-800 text-xs gap-2"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{rec.targetOrSource}</p>
                  <p className="text-[10px] text-zinc-400 font-mono">
                    {rec.id} • {rec.timestamp} • {rec.bridgeStatus}
                    {rec.feeAmount > 0 ? ` • عمولة: ${rec.feeAmount}` : ''}
                  </p>
                </div>
                <span
                  className={`font-mono tabular-nums shrink-0 ${
                    rec.type === 'transfer'
                      ? 'text-rose-400 font-bold'
                      : 'text-emerald-400 font-bold'
                  }`}
                >
                  {rec.type === 'transfer' ? '-' : '+'}
                  {rec.grossAmount.toLocaleString()} {rates[rec.currency].symbol}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
