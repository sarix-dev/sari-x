import React, { useEffect, useState } from 'react';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { audioService } from '../services/audioService.ts';
import {
  ClassicMoneyBoxIcon,
  MAX_WALLET_LIMIT_USD,
  SariInternalWalletModule,
} from './SariInternalWalletModule.tsx';
import {
  OWNER_CONFIG_EVENT,
  OwnerQuickConfig,
  readOwnerQuickConfig,
} from './SariOwnerQuickPanel.tsx';
import { recordWalletRequest } from '../utils/activityHistory.ts';
import { FinancialAnalyticsTab } from './FinancialAnalyticsTab.tsx';

interface MonetizationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type PaymentRegion = 'gulf' | 'yemen' | 'global';

interface PaymentMethodOption {
  id: string;
  region: PaymentRegion;
  name: string;
  subtitle: string;
  icon: string;
  iconColor: string;
  accountLabel: string;
  accountPlaceholder: string;
  holderPlaceholder: string;
  defaultBankOrNetwork: string;
  supportsDeposit?: boolean;
  isInternalWallet?: boolean;
  badgeText?: string;
}

const PAYMENT_METHODS: PaymentMethodOption[] = [
  // محفظة ساري X الداخلية
  {
    id: 'sari_internal_wallet',
    region: 'yemen',
    name: 'محفظة ساري X (الداخلية)',
    subtitle: 'رصيد المنصة · خيار تحويل وإيداع داخلي عبر ساري X',
    icon: 'fa-solid fa-wallet',
    iconColor: 'text-cyan-400',
    accountLabel: 'معرّف المحفظة الداخلية',
    accountPlaceholder: 'أدخل معرّف المستلم (مثال: @username)',
    holderPlaceholder: 'أدخل اسم المستفيد',
    defaultBankOrNetwork: 'محفظة ساري X الداخلية (عمولة تحويل 5%)',
    supportsDeposit: true,
    isInternalWallet: true,
    badgeText: 'محفظة المنصة',
  },
  // السعودية والخليج
  {
    id: 'alrajhi',
    region: 'gulf',
    name: 'مصرف الراجحي',
    subtitle: 'قناة سحب وإيداع وإدارة طلبات · السعودية',
    icon: 'fa-solid fa-building-columns',
    iconColor: 'text-cyan-400',
    accountLabel: 'رقم الآيبان (IBAN)',
    accountPlaceholder: 'أدخل رقم الآيبان (IBAN)',
    holderPlaceholder: 'أدخل اسم المستفيد المطابق للحساب',
    defaultBankOrNetwork: 'مصرف الراجحي — قناة إدارة الطلبات',
  },
  {
    id: 'stc_pay',
    region: 'gulf',
    name: 'STC Pay',
    subtitle: 'خيار محفظة رقمية لإدارة طلبات السحب والإيداع',
    icon: 'fa-solid fa-wallet',
    iconColor: 'text-purple-400',
    accountLabel: 'رقم جوال STC Pay',
    accountPlaceholder: 'أدخل رقم الجوال المسجل',
    holderPlaceholder: 'أدخل اسم المستفيد',
    defaultBankOrNetwork: 'STC Pay — خيار محفظة رقمية',
  },
  {
    id: 'apple_pay',
    region: 'gulf',
    name: 'Apple Pay',
    subtitle: 'خيار دفع رقمي لإدارة الطلبات داخل المنصة',
    icon: 'fa-brands fa-apple',
    iconColor: 'text-white',
    accountLabel: 'معرّف البطاقة / الحساب الرقمي',
    accountPlaceholder: 'أدخل رقم البطاقة المرتبطة أو المرجع',
    holderPlaceholder: 'أدخل اسم حامل البطاقة',
    defaultBankOrNetwork: 'Apple Pay — خيار دفع وإيداع',
  },
  {
    id: 'gulf_atm',
    region: 'gulf',
    name: 'بطاقة الصراف الآلي (ATM / مدى)',
    subtitle: 'خيار سحب وإيداع عبر البطاقات البنكية والآيبان',
    icon: 'fa-solid fa-credit-card',
    iconColor: 'text-emerald-400',
    accountLabel: 'رقم البطاقة / الآيبان (IBAN)',
    accountPlaceholder: 'أدخل رقم البطاقة أو الآيبان',
    holderPlaceholder: 'أدخل اسم المستفيد',
    defaultBankOrNetwork: 'الصراف الآلي والبنوك الخليجية — خيار طلبات',
  },

  // اليمن والشبكات
  {
    id: 'kuraimi',
    region: 'yemen',
    name: 'بنك الكريمي',
    subtitle: 'خيار سحب وإيداع وإدارة طلبات التحويل · اليمن',
    icon: 'fa-solid fa-landmark',
    iconColor: 'text-amber-400',
    accountLabel: 'رقم حساب بنك الكريمي',
    accountPlaceholder: 'أدخل رقم الحساب البنكي',
    holderPlaceholder: 'أدخل اسم المستفيد الثلاثي أو الرباعي',
    defaultBankOrNetwork: 'بنك الكريمي — قناة إدارة طلبات السحب والإيداع',
    supportsDeposit: true,
  },
  {
    id: 'najm',
    region: 'yemen',
    name: 'شبكة النجم للصرافة',
    subtitle: 'خيار سحب وإيداع عبر حوالات الشبكة · اليمن',
    icon: 'fa-solid fa-star',
    iconColor: 'text-yellow-400',
    accountLabel: 'رقم الجوال / بيانات المستلم',
    accountPlaceholder: 'أدخل رقم الجوال أو بيانات المستلم',
    holderPlaceholder: 'أدخل اسم المستفيد الكامل',
    defaultBankOrNetwork: 'شبكة النجم — خيار إدارة طلبات الحوالات',
  },
  {
    id: 'suwaid',
    region: 'yemen',
    name: 'شركة السويد للصرافة والتحويلات',
    subtitle: 'خيار سحب وإيداع وإدارة طلبات الحوالات',
    icon: 'fa-solid fa-money-bill-transfer',
    iconColor: 'text-emerald-400',
    accountLabel: 'رقم الجوال / الهوية للمستلم',
    accountPlaceholder: 'أدخل رقم الجوال أو مرجع المستلم',
    holderPlaceholder: 'أدخل اسم المستفيد الكامل',
    defaultBankOrNetwork: 'شركة السويد للصرافة — خيار طلبات الحوالات',
  },
  {
    id: 'yemen_atm',
    region: 'yemen',
    name: 'الصراف الآلي والبنوك اليمنية',
    subtitle: 'خيار سحب وإيداع للبطاقات والحسابات البنكية',
    icon: 'fa-solid fa-money-check-dollar',
    iconColor: 'text-cyan-400',
    accountLabel: 'رقم البطاقة / الحساب البنكي',
    accountPlaceholder: 'أدخل رقم البطاقة أو الحساب البنكي',
    holderPlaceholder: 'أدخل اسم المستفيد',
    defaultBankOrNetwork: 'البنوك المحلية والصراف الآلي — خيار طلبات',
  },

  // دولي وعالمي
  {
    id: 'visa_intl',
    region: 'global',
    name: 'بطاقة Visa',
    subtitle: 'خيار سحب وإيداع دولي وإدارة الطلبات',
    icon: 'fa-brands fa-cc-visa',
    iconColor: 'text-sky-400',
    accountLabel: 'رقم بطاقة Visa',
    accountPlaceholder: 'أدخل رقم البطاقة',
    holderPlaceholder: 'أدخل اسم حامل البطاقة',
    defaultBankOrNetwork: 'بطاقة Visa — خيار سحب وإيداع دولي',
    supportsDeposit: true,
  },
  {
    id: 'mastercard_intl',
    region: 'global',
    name: 'بطاقة Mastercard',
    subtitle: 'خيار سحب وإيداع دولي وإدارة الطلبات',
    icon: 'fa-brands fa-cc-mastercard',
    iconColor: 'text-orange-400',
    accountLabel: 'رقم بطاقة Mastercard',
    accountPlaceholder: 'أدخل رقم البطاقة',
    holderPlaceholder: 'أدخل اسم حامل البطاقة',
    defaultBankOrNetwork: 'بطاقة Mastercard — خيار سحب وإيداع دولي',
    supportsDeposit: true,
  },
  {
    id: 'swift_intl',
    region: 'global',
    name: 'التحويل المصرفي الدولي (SWIFT / IBAN)',
    subtitle: 'خيار حوالات بنكية دولية وإدارة الطلبات',
    icon: 'fa-solid fa-globe',
    iconColor: 'text-emerald-400',
    accountLabel: 'رمز SWIFT + رقم الآيبان الدولي',
    accountPlaceholder: 'أدخل رمز SWIFT ورقم الآيبان / الحساب الدولي',
    holderPlaceholder: 'أدخل اسم المستفيد بالإنجليزية',
    defaultBankOrNetwork: 'التحويل المصرفي الدولي — خيار إدارة الطلبات',
    supportsDeposit: true,
  },
];

interface WithdrawalReceipt {
  id: string;
  amount: number;
  methodName: string;
  bankOrNetwork: string;
  accountNumber: string;
  holderName: string;
  timestamp: string;
  regionLabel: string;
}

export const MonetizationModal: React.FC<MonetizationModalProps> = ({
  isOpen,
  onClose,
}) => {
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

  const [activeTab, setActiveTab] = useState<'overview' | 'analytics' | 'gifts' | 'deals' | 'withdraw'>('overview');
  const [earnings, setEarnings] = useState({
    totalSar: 84650,
    monthSar: 26400,
    diamonds: 420800,
    viewsMonetized: '32.4M',
    rpmSar: 16.4,
  });

  // Region & Payment Method State
  const [selectedRegion, setSelectedRegion] = useState<PaymentRegion>('gulf');
  const [selectedMethodId, setSelectedMethodId] = useState<string>('alrajhi');
  const [accountDetailsMap, setAccountDetailsMap] = useState<
    Record<
      string,
      {
        account: string;
        holder: string;
        bank: string;
        linked: boolean;
        instantEnabled: boolean;
        cardExpiry?: string;
      }
    >
  >(() => {
    const initial: Record<
      string,
      {
        account: string;
        holder: string;
        bank: string;
        linked: boolean;
        instantEnabled: boolean;
        cardExpiry?: string;
      }
    > = {};
    PAYMENT_METHODS.forEach((m) => {
      initial[m.id] = {
        account: '',
        holder: '',
        bank: m.defaultBankOrNetwork,
        linked: false,
        instantEnabled: true,
      };
    });
    return initial;
  });

  const [isEditingAccount, setIsEditingAccount] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('10000');
  const [recipientAccountInput, setRecipientAccountInput] = useState('');
  const [recipientHolderInput, setRecipientHolderInput] = useState('');
  const [depositAmount, setDepositAmount] = useState('2500');
  const [walletActionMode, setWalletActionMode] = useState<'withdraw' | 'deposit'>('withdraw');
  const [walletSectionMode, setWalletSectionMode] = useState<'banks' | 'internal_wallet'>('banks');
  const [lastReceipt, setLastReceipt] = useState<WithdrawalReceipt | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedMethod =
    PAYMENT_METHODS.find((m) => m.id === selectedMethodId) || PAYMENT_METHODS[0];
  const currentAccountInfo = accountDetailsMap[selectedMethod.id];
  const regionMethods = PAYMENT_METHODS.filter(
    (m) => !m.isInternalWallet && m.region === selectedRegion
  );

  const handleSelectRegion = (region: PaymentRegion) => {
    audioService.playClickSound();
    setSelectedRegion(region);
    const firstInRegion = PAYMENT_METHODS.find((m) => m.region === region);
    if (firstInRegion) {
      setSelectedMethodId(firstInRegion.id);
      setIsEditingAccount(false);
      setLastReceipt(null);
    }
  };

  const handleSelectMethod = (method: PaymentMethodOption) => {
    audioService.playClickSound();
    setSelectedMethodId(method.id);
    setIsEditingAccount(false);
    setLastReceipt(null);
    setStatusBanner(`تم فتح وتحديد تفاصيل حساب (${method.name}) بنجاح ✓`);
    setTimeout(() => setStatusBanner(null), 2400);
  };

  const handleToggleInstantTransfer = () => {
    audioService.playClickSound();
    const nextState = !currentAccountInfo.instantEnabled;
    setAccountDetailsMap((prev) => ({
      ...prev,
      [selectedMethod.id]: {
        ...prev[selectedMethod.id],
        instantEnabled: nextState,
      },
    }));
    setStatusBanner(
      nextState
        ? `✓ تم تفعيل استقبال طلبات السحب والإيداع عبر ${selectedMethod.name}`
        : `تم إيقاف استخدام قناة ${selectedMethod.name} مؤقتاً.`
    );
    setTimeout(() => setStatusBanner(null), 2800);
  };

  const handleSelectKurimiDirect = () => {
    const kurimi = PAYMENT_METHODS.find((m) => m.id === 'kuraimi');
    if (!kurimi) return;
    audioService.playClickSound();
    setSelectedRegion('yemen');
    setSelectedMethodId('kuraimi');
    setIsEditingAccount(false);
    setLastReceipt(null);
    setStatusBanner('تم اختيار قناة بنك الكريمي لإدارة طلبات السحب والإيداع ✓');
    setTimeout(() => setStatusBanner(null), 2800);
  };

  const handleSaveAccountDetails = (e: React.FormEvent) => {
    e.preventDefault();
    audioService.playClickSound();
    setAccountDetailsMap((prev) => ({
      ...prev,
      [selectedMethod.id]: {
        ...prev[selectedMethod.id],
        linked: true,
        instantEnabled: true,
      },
    }));
    setIsEditingAccount(false);
    setStatusBanner(`✓ تم حفظ بيانات الاستلام لقناة ${selectedMethod.name} بنجاح`);
    setTimeout(() => setStatusBanner(null), 3000);
  };

  const handleWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    if (transferError) setTransferError(null);
    const targetAccount = (recipientAccountInput.trim() || currentAccountInfo.account).trim();
    const targetHolder = (recipientHolderInput.trim() || currentAccountInfo.holder).trim();
    const amount = Number(withdrawAmount);

    if (!targetAccount) {
      setTransferError(`يرجى إدخال ${selectedMethod.accountLabel}.`);
      return;
    }
    if (!targetHolder) {
      setTransferError('يرجى إدخال اسم المستفيد الكامل.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setTransferError('يرجى إدخال مبلغ صحيح أكبر من الصفر.');
      return;
    }
    if (amount > earnings.totalSar) {
      setTransferError('الرصيد المتاح غير كافٍ لإتمام هذا الطلب.');
      return;
    }

    audioService.playCelebrationSound();
    setEarnings((prev) => ({
      ...prev,
      totalSar: prev.totalSar - amount,
    }));

    const regionLabel = selectedMethod.isInternalWallet
      ? 'محفظة ساري X الداخلية'
      : selectedMethod.region === 'gulf'
      ? 'السعودية والخليج'
      : selectedMethod.region === 'yemen'
      ? 'اليمن والشبكات'
      : 'القنوات الدولية';

    const reqId = `SX-REQ-${Math.floor(100000 + Math.random() * 900000)}`;
    setLastReceipt({
      id: reqId,
      amount,
      methodName: selectedMethod.name,
      bankOrNetwork: currentAccountInfo.bank,
      accountNumber: targetAccount,
      holderName: targetHolder,
      timestamp: 'قيد المراجعة والمعالجة عبر ساري X',
      regionLabel,
    });
    recordWalletRequest({
      id: reqId,
      type: 'withdraw',
      amountSar: amount,
      methodName: selectedMethod.name,
      channelDetail: `${targetHolder} · ${regionLabel}`,
      statusLabel: 'قيد المراجعة والمعالجة عبر ساري X',
      createdAt: Date.now(),
    });
    setStatusBanner(
      `✓ تم تسجيل طلب سحب ${amount.toLocaleString()} ر.س عبر ${selectedMethod.name} للمعالجة والمراجعة.`
    );
    setRecipientAccountInput('');
    setRecipientHolderInput('');
    setTimeout(() => setStatusBanner(null), 4000);
  };

  const handleDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (transferError) setTransferError(null);
    const targetAccount = (recipientAccountInput.trim() || currentAccountInfo.account).trim();
    const amount = Number(depositAmount);
    if (!targetAccount) {
      setTransferError(`يرجى إدخال ${selectedMethod.accountLabel} لإتمام طلب الشحن.`);
      return;
    }
    if (amount <= 0) return;
    audioService.playCelebrationSound();
    setEarnings((prev) => ({
      ...prev,
      totalSar: prev.totalSar + amount,
    }));
    recordWalletRequest({
      id: `SX-DEP-${Math.floor(100000 + Math.random() * 900000)}`,
      type: 'deposit',
      amountSar: amount,
      methodName: selectedMethod.name,
      channelDetail: currentAccountInfo.bank || selectedMethod.subtitle,
      statusLabel: 'تم تسجيل طلب الشحن عبر ساري X',
      createdAt: Date.now(),
    });
    setStatusBanner(
      `✓ تم تسجيل طلب شحن بمبلغ ${amount.toLocaleString()} ر.س عبر ${selectedMethod.name} وفق آلية المعالجة والمراجعة في ساري X.`
    );
    setTimeout(() => setStatusBanner(null), 4000);
  };

  const giftsList = [
    { name: 'شعلة التقدير', value: '100 ماسة', price: '25 ر.س', icon: 'fa-fire text-cyan-400' },
    { name: 'جوهرة الأداء', value: '500 ماسة', price: '125 ر.س', icon: 'fa-gem text-amber-400' },
    { name: 'مركبة النخبة الذهبية', value: '2,000 ماسة', price: '500 ر.س', icon: 'fa-car text-emerald-400' },
    { name: 'التاج الملكي', value: '5,000 ماسة', price: '1,250 ر.س', icon: 'fa-crown text-yellow-300' },
    { name: 'صرح الريادة', value: '10,000 ماسة', price: '2,500 ر.س', icon: 'fa-monument text-rose-400' },
  ];

  const brandDeals = [
    {
      brand: 'مجموعة النخبة للمتاجر والمعارض المستقلة',
      campaign: 'رعاية حملة إطلاق الفئات الفاخرة — موسم 2025 في ساري X',
      budget: '45,000 ر.س',
      status: 'فعال (4 أيام متبقية)',
      deadline: 'فعال 4 أيام',
    },
    {
      brand: 'استوديو الأداء والتقنية المستقل',
      campaign: 'استعراض حزمة الابتكار والتجربة المتكاملة لصناع المحتوى',
      budget: '60,000 ر.س',
      status: 'قيد المراجعة الفنية',
      deadline: 'خلال 10 أيام',
    },
    {
      brand: 'شركاء التجهيزات والمستلزمات المفتوحة',
      campaign: 'تحدي الجودة والتميز الميداني في السوق المفتوح',
      budget: '25,000 ر.س',
      status: 'مكتمل',
      deadline: 'مكتمل ✓',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-0 lg:p-4 animate-in fade-in">
      <div
        className={`relative w-full h-full lg:h-[92vh] ${
          activeTab === 'analytics' ? 'max-w-[540px]' : 'max-w-[460px]'
        } bg-neutral-950 lg:rounded-3xl border border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-right select-none transition-[max-width] duration-200`}
      >
        {/* Header with Back Button */}
        <div className="sticky top-0 z-20 bg-neutral-950/95 backdrop-blur-md px-4 py-3.5 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="py-1 px-2.5 rounded-lg bg-neutral-900 border border-neutral-700 hover:border-cyan-400 text-xs text-white flex items-center gap-1 font-bold cursor-pointer"
            >
              <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
              <span>رجوع</span>
            </button>
            <div className="w-8 h-8 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center text-xs">
              <i className="fa-solid fa-coins" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white">تحقيق الأرباح والمحفظة العالمية</h2>
              <span className="text-[10px] text-cyan-400 font-medium">محفظة ساري X وإدارة طلبات السحب والإيداع</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Status Feedback Banner */}
        {statusBanner && (
          <div className="mx-3 mt-2 p-2.5 rounded-xl bg-cyan-950/90 border border-cyan-500 text-cyan-200 text-xs font-bold text-center animate-in fade-in">
            {statusBanner}
          </div>
        )}

        {/* Tab Selector */}
        <div className="flex items-center gap-1 p-2 bg-neutral-900/60 border-b border-neutral-800 text-[11px] font-bold overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setActiveTab('overview');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'overview' ? 'bg-cyan-500 text-black font-black shadow-sm' : 'text-neutral-400 hover:text-white'
            }`}
          >
            لوحة الأرباح
          </button>
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setActiveTab('analytics');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1 ${
              activeTab === 'analytics' ? 'bg-cyan-500 text-black font-black shadow-sm' : 'text-neutral-400 hover:text-white'
            }`}
          >
            <i className="fa-solid fa-chart-line text-[10px]" />
            <span>التحليل المالي</span>
          </button>
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setActiveTab('gifts');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'gifts' ? 'bg-cyan-500 text-black font-black shadow-sm' : 'text-neutral-400 hover:text-white'
            }`}
          >
            هدايا البث
          </button>
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setActiveTab('deals');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'deals' ? 'bg-cyan-500 text-black font-black shadow-sm' : 'text-neutral-400 hover:text-white'
            }`}
          >
            رعاية الشركاء
          </button>
          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setActiveTab('withdraw');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'withdraw' ? 'bg-cyan-500 text-black font-black shadow-sm' : 'text-neutral-400 hover:text-white'
            }`}
          >
            المحفظة والسحب
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-3">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-3 animate-in fade-in">
              {/* Primary Balance Card */}
              <div className="p-5 rounded-2xl bg-linear-to-br from-neutral-900 via-neutral-900 to-cyan-950/40 border border-neutral-800 shadow-xl relative overflow-hidden">
                <div className="absolute top-3 left-3 opacity-20 pointer-events-none">
                  <SariXBrandEmblem size={64} glow={false} />
                </div>
                <span className="text-[10px] text-cyan-400 font-bold block mb-1">
                  إجمالي الأرباح المتاحة للسحب
                </span>
                <div className="text-3xl font-black text-white font-mono tabular-nums mb-2 flex items-baseline gap-1.5">
                  <span>{earnings.totalSar.toLocaleString()}</span>
                  <span className="text-xs font-bold text-neutral-400">ريال سعودي</span>
                </div>
                <div className="flex items-center justify-between text-xs pt-3 border-t border-neutral-800">
                  <div>
                    <span className="text-[10px] text-neutral-400 block">أرباح البث المباشر الشهرية</span>
                    <span className="font-bold text-emerald-400 font-mono tabular-nums">+{earnings.monthSar.toLocaleString()} ر.س</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-neutral-400 block">رصيد الماسات</span>
                    <span className="font-bold text-amber-400 font-mono tabular-nums flex items-center gap-1">
                      <i className="fa-solid fa-gem text-[10px]" />
                      {earnings.diamonds.toLocaleString()} ماسة
                    </span>
                  </div>
                </div>
              </div>

              {/* Performance Metrics */}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block">إجمالي المشاهدات التاريخية</span>
                  <span className="text-sm font-bold text-white font-mono tabular-nums">{earnings.viewsMonetized}</span>
                  <span className="text-[10px] text-emerald-400 block mt-0.5">+18% هذا الأسبوع</span>
                </div>
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 block">معدل الألف (RPM) والترويج</span>
                  <span className="text-sm font-bold text-cyan-400 font-mono tabular-nums">{earnings.rpmSar} ر.س</span>
                  <span className="text-[10px] text-neutral-400 block mt-0.5">فئة: صناع النخبة VIP</span>
                </div>
              </div>

              {/* Monetization Status Checklist */}
              <div className="p-3.5 rounded-2xl bg-neutral-900/60 border border-neutral-800 space-y-2">
                <div className="text-xs font-bold text-white mb-1">حالة الأهلية والتحقق لصناع المحتوى:</div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-300">توثيق الهوية (صانع محتوى VIP)</span>
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <i className="fa-solid fa-circle-check text-[10px]" />
                    مكتمل
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-300">تجاوز 100,000 مشاهدة</span>
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <i className="fa-solid fa-circle-check text-[10px]" />
                    مؤهل (32.4M)
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-300">التوافق التام مع إرشادات المجتمع</span>
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <i className="fa-solid fa-shield-halved text-[10px]" />
                    سجل نظيف 100%
                  </span>
                </div>
              </div>

              {/* Global Financial Inclusion Banner */}
              <div className="p-3 rounded-2xl bg-cyan-950/30 border border-cyan-500/40 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center text-sm shrink-0">
                  <i className="fa-solid fa-earth-americas" />
                </div>
                <div className="text-[11px] text-neutral-200 leading-snug">
                  <strong className="text-cyan-300 block">قنوات وخيارات مرنة لإدارة الطلبات 🌍</strong>
                  خيارات متنوعة لإدارة طلبات السحب والإيداع محلياً وإقليمياً وعالمياً، وتخضع كافة العمليات لآلية المعالجة والمراجعة المعتمدة في ساري X.
                </div>
              </div>

              <button
                onClick={() => setActiveTab('withdraw')}
                className="w-full py-3 rounded-xl bg-linear-to-r from-emerald-500 to-teal-500 text-black font-black text-xs flex items-center justify-center gap-2 shadow-lg active:scale-98 transition-all cursor-pointer"
              >
                <i className="fa-solid fa-money-bill-transfer" />
                <span>إدارة المحفظة وطلبات السحب</span>
              </button>
            </div>
          )}

          {/* TAB 1B: FINANCIAL ANALYTICS (RECHARTS) */}
          {activeTab === 'analytics' && (
            <FinancialAnalyticsTab
              totalSar={earnings.totalSar}
              monthSar={earnings.monthSar}
              diamonds={earnings.diamonds}
              rpmSar={earnings.rpmSar}
            />
          )}

          {/* TAB 2: LIVE GIFTS */}
          {activeTab === 'gifts' && (
            <div className="space-y-3 animate-in fade-in">
              <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 leading-relaxed">
                <i className="fa-solid fa-gift text-cyan-400 ml-1.5" />
                هدايا تفاعلية فريدة تعبّر عن التقدير والإبداع في ساري X، ويتم تحويل الماسات وفق ضوابط المنصة إلى رصيد قابل للإدارة والسحب.
              </div>

              <div className="space-y-2">
                {giftsList.map((g, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-2xl bg-neutral-900/60 border border-neutral-800 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-center text-base">
                        <i className={`fa-solid ${g.icon}`} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">{g.name}</div>
                        <div className="text-[10px] text-neutral-400">{g.value}</div>
                      </div>
                    </div>
                    <div className="text-left">
                      <span className="text-xs font-bold text-emerald-400 font-mono tabular-nums block">{g.price}</span>
                      <span className="text-[10px] text-neutral-500">لكل إهداء</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: BRAND DEALS */}
          {activeTab === 'deals' && (
            <div className="space-y-2.5 animate-in fade-in">
              <div className="text-xs font-bold text-neutral-400 mb-1">
                عقود رعاية الشركاء المستقلين وصناع المحتوى في ساري X (B2B Deals):
              </div>
              {brandDeals.map((deal, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-neutral-900/70 border border-neutral-800 text-right space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-cyan-400">{deal.brand}</span>
                    <span className="text-xs font-mono font-bold text-emerald-400 shrink-0">
                      {deal.budget}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-200 leading-snug">{deal.campaign}</p>
                  <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-1.5 border-t border-neutral-800/60">
                    <span>الحالة: {deal.status}</span>
                    <span className="font-mono text-amber-300">{deal.deadline}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: WALLET, GLOBAL BANKING & WITHDRAWAL */}
          {activeTab === 'withdraw' && (
            <div className="space-y-3.5 animate-in fade-in">
              {/* Top Separation Switcher: Banking Channels vs Isolated $500 Internal Wallet */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-neutral-900 border border-neutral-800 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setWalletSectionMode('banks');
                  }}
                  className={`py-2 px-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    walletSectionMode === 'banks'
                      ? 'bg-cyan-500 text-black font-black shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <i className="fa-solid fa-building-columns text-[11px]" />
                  <span>الحسابات البنكية والتحويل</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setWalletSectionMode('internal_wallet');
                  }}
                  className={`py-2 px-2 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    walletSectionMode === 'internal_wallet'
                      ? 'bg-amber-500 text-black font-black shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <ClassicMoneyBoxIcon className="w-4 h-4 shrink-0" />
                  <span>
                    المحفظة الداخلية ({ownerConfig.walletCapUsd || MAX_WALLET_LIMIT_USD}$)
                  </span>
                </button>
              </div>

              {walletSectionMode === 'internal_wallet' ? (
                <SariInternalWalletModule />
              ) : (
                <>
                  {/* Balance Strip + Deposit/Withdraw Toggle */}
                  <div className="p-3.5 rounded-2xl bg-neutral-900/80 border border-neutral-800 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-neutral-400 block">الرصيد البنكي / التجاري المتاح:</span>
                      <span className="text-xl font-black text-emerald-400 font-mono tabular-nums">
                        {earnings.totalSar.toLocaleString()} ر.س
                      </span>
                    </div>
                    <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setWalletActionMode('withdraw')}
                        className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                          walletActionMode === 'withdraw' ? 'bg-cyan-500 text-black font-black' : 'text-neutral-400'
                        }`}
                      >
                        سحب أرباح
                      </button>
                      <button
                        type="button"
                        onClick={() => setWalletActionMode('deposit')}
                        className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                          walletActionMode === 'deposit' ? 'bg-emerald-500 text-black font-black' : 'text-neutral-400'
                        }`}
                      >
                        شحن / إيداع
                      </button>
                    </div>
                  </div>

                  {/* Region Tabs: Gulf / Yemen / Global */}
                  <div>
                    <div className="text-xs font-bold text-neutral-300 mb-1.5 flex items-center justify-between">
                      <span>اختر النطاق أو قناة إدارة الطلب:</span>
                      <span className="text-[10px] text-cyan-400">قنوات السحب والإيداع</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 bg-neutral-900 p-1 rounded-xl border border-neutral-800 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => handleSelectRegion('gulf')}
                        className={`py-2 px-1 rounded-lg cursor-pointer transition-all ${
                          selectedRegion === 'gulf' ? 'bg-cyan-500 text-black font-black shadow-sm' : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        السعودية والخليج
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectRegion('yemen')}
                        className={`py-2 px-1 rounded-lg cursor-pointer transition-all ${
                          selectedRegion === 'yemen' ? 'bg-cyan-500 text-black font-black shadow-sm' : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        اليمن والشبكات
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectRegion('global')}
                        className={`py-2 px-1 rounded-lg cursor-pointer transition-all ${
                          selectedRegion === 'global' ? 'bg-cyan-500 text-black font-black shadow-sm' : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        دولي (Visa / SWIFT)
                      </button>
                    </div>
                  </div>

                  {/* Isolated Internal Wallet Launcher (Classic Money Box) + Featured Al Kurimi Bank */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setWalletSectionMode('internal_wallet');
                      }}
                      className="w-full p-3 rounded-2xl border border-amber-500/40 bg-linear-to-l from-amber-950/40 via-neutral-900 to-neutral-900 hover:border-amber-400 text-right transition-all cursor-pointer flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClassicMoneyBoxIcon className="w-10 h-10 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white flex items-center gap-1.5 flex-wrap">
                            <span>محفظة ساري X الداخلية (حصالة الزلط)</span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                              سقف {MAX_WALLET_LIMIT_USD}$
                            </span>
                          </div>
                          <div className="text-[10px] text-neutral-300 truncate">
                            عمولة تحويل 5% للمالك · إيداع مجاني · تعديل فرق الصرف والربط البنكي
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-black text-amber-400 shrink-0 px-2 py-1 rounded-lg bg-neutral-950 border border-amber-500/40">
                        فتح المحفظة
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSelectKurimiDirect}
                      className={`w-full p-3 rounded-2xl border text-right transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                        selectedMethodId === 'kuraimi'
                          ? 'bg-linear-to-l from-amber-950/60 via-neutral-900 to-neutral-900 border-amber-400 shadow-lg ring-1 ring-amber-400/40'
                          : 'bg-neutral-900/80 border-amber-500/30 hover:border-amber-400/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-400 flex items-center justify-center text-base shrink-0">
                          <i className="fa-solid fa-landmark" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white flex items-center gap-1.5 flex-wrap">
                            <span>بنك الكريمي</span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                              خيار سحب وإيداع
                            </span>
                          </div>
                          <div className="text-[10px] text-neutral-300 truncate">
                            قناة متاحة لإدارة طلبات السحب والإيداع عبر إدخال رقم الحساب واسم المستفيد
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-black text-amber-400 shrink-0 px-2 py-1 rounded-lg bg-neutral-950 border border-amber-500/40">
                        {selectedMethodId === 'kuraimi' ? 'محدد ✓' : 'اختيار القناة'}
                      </span>
                    </button>
                  </div>

                  {/* Neutral Regulatory & Processing Transparency Notice */}
                  <div className="p-2.5 rounded-xl bg-neutral-900/80 border border-neutral-800 text-[10px] text-neutral-300 leading-relaxed flex items-start gap-2">
                    <i className="fa-solid fa-shield-halved text-cyan-400 mt-0.5 shrink-0" />
                    <span>
                      القنوات البنكية والمحافظ المعروضة هي خيارات لإدارة طلبات السحب والإيداع داخل المنصة، وتخضع جميع عمليات الشحن والسحب لآلية المعالجة والمراجعة المعتمدة في ساري X دون الإيحاء بربط مصرفي مباشر أو وكالة حصرية.
                    </span>
                  </div>

              {/* Payment Methods Grid (Internal Wallet + Regional Channels) */}
              <div className="grid grid-cols-2 gap-2">
                {regionMethods.map((method) => {
                  const isSelected = selectedMethodId === method.id;
                  const isKurimi = method.id === 'kuraimi';
                  const isInternal = Boolean(method.isInternalWallet);
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => handleSelectMethod(method)}
                      className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-2.5 active:scale-98 ${
                        isSelected
                          ? isKurimi
                            ? 'border-amber-400 bg-amber-950/40 text-white shadow-md ring-1 ring-amber-400/50'
                            : 'border-cyan-400 bg-cyan-950/50 text-white shadow-md ring-1 ring-cyan-400/50'
                          : 'border-neutral-800 bg-neutral-900 hover:bg-neutral-800/80 text-neutral-300'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-lg bg-neutral-950 border border-neutral-800 flex items-center justify-center text-sm shrink-0">
                        <i className={`${method.icon} ${method.iconColor}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-black text-white truncate flex items-center gap-1">
                          <span className="truncate">{method.name}</span>
                          {isInternal && (
                            <span className="text-[8px] px-1 py-0.2 rounded-sm bg-cyan-500/20 text-cyan-300 shrink-0">
                              داخلي
                            </span>
                          )}
                        </div>
                        <div className="text-[9px] text-neutral-400 truncate">{method.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Interactive Linked Account / Wallet Details Card */}
              <div
                className={`p-3.5 rounded-2xl bg-neutral-900 border space-y-2.5 ${
                  selectedMethod.id === 'kuraimi' ? 'border-amber-500/50' : 'border-cyan-500/40'
                }`}
              >
                <div className="flex items-center justify-between border-b border-neutral-800 pb-2 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <i className={`${selectedMethod.icon} ${selectedMethod.iconColor} text-sm shrink-0`} />
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">{selectedMethod.name}</div>
                      <div
                        className={`text-[10px] font-bold ${
                          currentAccountInfo.account && currentAccountInfo.holder
                            ? 'text-emerald-400'
                            : 'text-cyan-300'
                        }`}
                      >
                        {currentAccountInfo.account && currentAccountInfo.holder
                          ? '✓ بيانات الاستلام جاهزة لإدارة الطلبات'
                          : 'أدخل بيانات الاستلام لإرسال طلب السحب أو الإيداع'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingAccount(!isEditingAccount)}
                    className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-400 text-[10px] font-bold cursor-pointer border border-neutral-700 shrink-0"
                  >
                    {isEditingAccount ? 'إلغاء' : 'إدخال / تعديل البيانات'}
                  </button>
                </div>

                {!isEditingAccount ? (
                  <div className="space-y-2 text-xs">
                    <div className="space-y-1.5">
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-400">القناة المختارة:</span>
                        <span className="font-bold text-white text-left">{currentAccountInfo.bank}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-400">{selectedMethod.accountLabel}:</span>
                        <span
                          className={`font-mono font-bold ${
                            currentAccountInfo.account ? 'text-cyan-400' : 'text-neutral-500 font-sans text-[11px]'
                          }`}
                          dir={currentAccountInfo.account ? 'ltr' : 'rtl'}
                        >
                          {currentAccountInfo.account || selectedMethod.accountPlaceholder}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-neutral-400">اسم المستفيد:</span>
                        <span
                          className={`font-bold ${
                            currentAccountInfo.holder ? 'text-white' : 'text-neutral-500 text-[11px]'
                          }`}
                        >
                          {currentAccountInfo.holder || selectedMethod.holderPlaceholder}
                        </span>
                      </div>
                    </div>

                    {/* Channel Activation Toggle */}
                    <div className="pt-2 border-t border-neutral-800 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-black text-white block">
                          حالة القناة في الطلبات
                        </span>
                        <span className="text-[9px] text-neutral-400">
                          {currentAccountInfo.instantEnabled
                            ? 'تخضع الطلبات لآلية المعالجة والمراجعة المعتمدة في ساري X'
                            : 'اضغط لإتاحة استخدام هذه القناة في طلباتك'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleInstantTransfer}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black cursor-pointer transition-all border shrink-0 ${
                          currentAccountInfo.instantEnabled
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60 hover:bg-emerald-500/30'
                            : 'bg-amber-500 text-black border-amber-400 hover:bg-amber-400'
                        }`}
                      >
                        {currentAccountInfo.instantEnabled ? 'متاحة ✓' : 'تفعيل الخيار'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSaveAccountDetails} className="space-y-2.5">
                    <div>
                      <label className="text-[10px] text-neutral-400 block mb-0.5">القناة أو البنك:</label>
                      <input
                        type="text"
                        value={currentAccountInfo.bank}
                        placeholder="أدخل اسم البنك أو القناة..."
                        onChange={(e) =>
                          setAccountDetailsMap((prev) => ({
                            ...prev,
                            [selectedMethod.id]: { ...prev[selectedMethod.id], bank: e.target.value },
                          }))
                        }
                        className="w-full bg-neutral-950 text-white text-xs rounded-lg px-2.5 py-1.5 border border-neutral-700 focus:border-cyan-400 focus:outline-hidden"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-neutral-400 block mb-0.5">
                        {selectedMethod.accountLabel}:
                      </label>
                      <input
                        type="text"
                        value={currentAccountInfo.account}
                        placeholder={selectedMethod.accountPlaceholder}
                        onChange={(e) =>
                          setAccountDetailsMap((prev) => ({
                            ...prev,
                            [selectedMethod.id]: { ...prev[selectedMethod.id], account: e.target.value },
                          }))
                        }
                        className="w-full bg-neutral-950 text-cyan-300 placeholder-neutral-500 font-mono text-xs rounded-lg px-2.5 py-1.5 border border-neutral-700 focus:border-cyan-400 focus:outline-hidden"
                        dir="ltr"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-neutral-400 block mb-0.5">اسم المستفيد:</label>
                      <input
                        type="text"
                        value={currentAccountInfo.holder}
                        placeholder={selectedMethod.holderPlaceholder}
                        onChange={(e) =>
                          setAccountDetailsMap((prev) => ({
                            ...prev,
                            [selectedMethod.id]: { ...prev[selectedMethod.id], holder: e.target.value },
                          }))
                        }
                        className="w-full bg-neutral-950 text-white placeholder-neutral-500 text-xs rounded-lg px-2.5 py-1.5 border border-neutral-700 focus:border-cyan-400 focus:outline-hidden"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-lg bg-linear-to-r from-amber-400 to-cyan-400 text-black font-black text-xs cursor-pointer shadow-md"
                    >
                      حفظ بيانات الاستلام لإدارة الطلبات ✓
                    </button>
                  </form>
                )}
              </div>

              {/* Withdraw / Direct Transfer or Deposit Form */}
              {walletActionMode === 'withdraw' ? (
                <form onSubmit={handleWithdraw} className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      {selectedMethod.accountLabel} ({selectedMethod.name}):
                    </label>
                    <input
                      type="text"
                      value={recipientAccountInput}
                      onChange={(e) => {
                        setRecipientAccountInput(e.target.value);
                        if (transferError) setTransferError(null);
                      }}
                      placeholder={selectedMethod.accountPlaceholder}
                      className="w-full bg-neutral-900 text-white placeholder-neutral-500 text-xs rounded-xl px-3.5 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      اسم المستفيد:
                    </label>
                    <input
                      type="text"
                      value={recipientHolderInput}
                      onChange={(e) => {
                        setRecipientHolderInput(e.target.value);
                        if (transferError) setTransferError(null);
                      }}
                      placeholder={
                        currentAccountInfo.holder
                          ? `${currentAccountInfo.holder} (أو أدخل اسم المستفيد)`
                          : selectedMethod.holderPlaceholder
                      }
                      className="w-full bg-neutral-900 text-white placeholder-neutral-500 text-xs rounded-xl px-3.5 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      المبلغ المراد طلبه للسحب (ر.س):
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        value={withdrawAmount}
                        onChange={(e) => {
                          setWithdrawAmount(e.target.value);
                          if (transferError) setTransferError(null);
                        }}
                        max={earnings.totalSar}
                        min="1"
                        step="any"
                        className="w-full bg-neutral-900 text-white font-mono text-base rounded-xl px-4 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                      />
                      <button
                        type="button"
                        onClick={() => setWithdrawAmount(earnings.totalSar.toString())}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] text-cyan-400 font-bold bg-cyan-950 px-2 py-1 rounded-md border border-cyan-800 cursor-pointer"
                      >
                        سحب الكل
                      </button>
                    </div>
                  </div>

                  {transferError && (
                    <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/60 text-xs font-bold text-rose-300">
                      {transferError}
                    </div>
                  )}

                  {/* Transparent Detailed Withdrawal Request Receipt */}
                  {lastReceipt && (
                    <div className="p-3.5 rounded-2xl bg-emerald-950/80 border border-emerald-500 text-right space-y-1.5 animate-in fade-in shadow-xl">
                      <div className="flex items-center justify-between text-emerald-300 text-xs font-black border-b border-emerald-800/80 pb-1.5">
                        <span className="flex items-center gap-1.5">
                          <i className="fa-solid fa-circle-check" />
                          تم تسجيل طلب السحب للمعالجة والمراجعة!
                        </span>
                        <span className="font-mono text-[10px]">{lastReceipt.id}</span>
                      </div>
                      <div className="text-xs text-white leading-relaxed">
                        تم استلام طلب سحب مبلغ{' '}
                        <strong className="text-emerald-300 font-mono">
                          {lastReceipt.amount.toLocaleString()} ر.س
                        </strong>{' '}
                        عبر:
                      </div>
                      <div className="p-2 rounded-xl bg-black/40 border border-emerald-800/60 space-y-1 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-neutral-400">القناة المختارة:</span>
                          <span className="font-bold text-white">{lastReceipt.methodName}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-neutral-400">تفاصيل المسار:</span>
                          <span className="font-bold text-cyan-300">{lastReceipt.bankOrNetwork}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-neutral-400">رقم الحساب / البطاقة:</span>
                          <span className="font-mono font-bold text-emerald-300" dir="ltr">
                            {lastReceipt.accountNumber}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-neutral-400">اسم المستفيد:</span>
                          <span className="font-bold text-white">{lastReceipt.holderName}</span>
                        </div>
                      </div>
                      <div className="text-[10px] text-emerald-200 font-bold text-center pt-1">
                        تخضع العملية لآلية المعالجة والمراجعة المعتمدة في ساري X.
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      !currentAccountInfo.instantEnabled ||
                      Number(withdrawAmount) <= 0 ||
                      Number(withdrawAmount) > earnings.totalSar
                    }
                    className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:bg-neutral-800 text-black disabled:text-neutral-500 font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-98 shadow-lg"
                  >
                    <i className="fa-solid fa-paper-plane" />
                    <span>
                      {currentAccountInfo.instantEnabled
                        ? `إرسال طلب السحب عبر ${selectedMethod.name}`
                        : `فعّل خيار ${selectedMethod.name} أولاً`}
                    </span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleDeposit} className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      {selectedMethod.accountLabel}:
                    </label>
                    <input
                      type="text"
                      value={recipientAccountInput}
                      onChange={(e) => {
                        setRecipientAccountInput(e.target.value);
                        if (transferError) setTransferError(null);
                      }}
                      placeholder={selectedMethod.accountPlaceholder}
                      className="w-full bg-neutral-900 text-white placeholder-neutral-500 text-xs rounded-xl px-3.5 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      مبلغ الشحن / الإيداع عبر {selectedMethod.name} (ر.س):
                    </label>
                    <input
                      type="number"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      min="50"
                      className="w-full bg-neutral-900 text-white font-mono text-base rounded-xl px-4 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>

                  {transferError && (
                    <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/60 text-xs font-bold text-rose-300">
                      {transferError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={!currentAccountInfo.instantEnabled || Number(depositAmount) <= 0}
                    className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-neutral-800 text-black disabled:text-neutral-500 font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-98 shadow-lg"
                  >
                    <i className="fa-solid fa-circle-plus" />
                    <span>
                      {currentAccountInfo.instantEnabled
                        ? `إرسال طلب شحن / إيداع عبر ${selectedMethod.name}`
                        : `فعّل خيار ${selectedMethod.name} أولاً`}
                    </span>
                  </button>
                </form>
              )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
