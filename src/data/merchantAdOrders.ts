import { apiUrl } from '../config/apiConfig.ts';

export type AdPackageId =
  | 'merchant_featured'
  | 'boost_product_video'
  | 'business_quarterly'
  | 'official_sponsorship';

export type AdOrderStatus = 'pending' | 'active' | 'rejected' | 'expired';

export interface AdMerchantPackage {
  id: AdPackageId;
  title: string;
  subtitle: string;
  durationLabel: string;
  priceLabel: string;
  benefits: string[];
}

export interface AdPaymentChannel {
  id: string;
  title: string;
  providerType: 'bank' | 'wallet' | 'transfer';
  accountHolder: string;
  accountNumber: string;
  ibanOrCode?: string;
  note?: string;
}

export interface MerchantAdOrder {
  id: string;
  packageId: AdPackageId;
  packageTitle: string;
  durationLabel: string;
  priceLabel: string;
  merchantName: string;
  businessName: string;
  contactPhone: string;
  paymentChannelId: string;
  paymentChannelTitle: string;
  transferReference: string;
  targetItemNote: string;
  status: AdOrderStatus;
  adminNote: string;
  createdAt: number;
  activatedAt?: number;
}

export const AD_MERCHANT_ORDERS_KEY = 'sari_x_merchant_ad_orders_v1';
export const AD_PAYMENT_CHANNELS_KEY = 'sari_x_merchant_payment_channels_v1';
export const AD_WHATSAPP_ADMIN_PHONE_KEY = 'sari_x_merchant_admin_whatsapp_v1';
export const SARI_AD_ORDERS_UPDATED_EVENT = 'sari:merchant-ad-orders-updated';
export const DEFAULT_ADMIN_WHATSAPP = '730344734';

export const AD_MERCHANT_PACKAGES: AdMerchantPackage[] = [
  {
    id: 'merchant_featured',
    title: 'باقة تاجر / معرض مميز',
    subtitle: 'مثالية للمحلات والمعارض والمتاجر المستقلة',
    durationLabel: '30 يوماً',
    priceLabel: '150 ر.س',
    benefits: [
      'صفحة متجر أو معرض مستقلة داخل قسم السوق والرعاة',
      'شارة متجر موثّق مع ربط مباشر بواتساب المتجر',
      'أولوية ظهور المنتجات في نتائج السوق المفتوح',
    ],
  },
  {
    id: 'boost_product_video',
    title: 'تثبيت أو ترويج منتج / فيديو',
    subtitle: 'لرفع المشاهدات والمبيعات لعرض محدد بسرعة',
    durationLabel: '7 أيام',
    priceLabel: '60 ر.س',
    benefits: [
      'تثبيت منتج أو مقطع فيديو ترويجي في أعلى الواجهة',
      'تمييز العرض في شريط السوق وخلاصة الاكتشاف',
      'توجيه مباشر لرقم التاجر أو صفحة الطلب',
    ],
  },
  {
    id: 'business_quarterly',
    title: 'باقة الأعمال والشركات المتكاملة',
    subtitle: 'حضور مستمر للشركات والأنشطة المتعددة',
    durationLabel: '90 يوماً',
    priceLabel: '390 ر.س',
    benefits: [
      'تثبيت وترويج حتى 3 منتجات أو مقاطع فيديو',
      'إدراج مميز في دليل المشتركين وخريطة المتاجر',
      'توفير 15% مقارنة بالاشتراك الشهري المتكرر',
    ],
  },
  {
    id: 'official_sponsorship',
    title: 'باقة الرعاية الرسمية في ساري X',
    subtitle: 'للعلامات التجارية والرعاة الرئيسيين',
    durationLabel: '30 يوماً · قابلة للتمديد',
    priceLabel: '500 ر.س',
    benefits: [
      'ظهور الشعار والاسم في واجهة الرعاة والبث المباشر',
      'مساحة إعلانية مثبتة وأولوية عرض شاملة',
      'تنسيق وإدارة مباشرة عبر فريق ساري X',
    ],
  },
];

export const DEFAULT_AD_PAYMENT_CHANNELS: AdPaymentChannel[] = [
  {
    id: 'kuraimi_bank',
    title: 'بنك الكريمي الإسلامي (حساب / حاسب)',
    providerType: 'bank',
    accountHolder: 'إدارة منصة ساري X — ساري العتيبي',
    accountNumber: '730344734',
    ibanOrCode: 'الكريمي جوال / تحويل مباشر',
    note: 'يمكن للإدارة تحديث رقم الحساب البنكي التفصيلي من تبويب الإدارة.',
  },
  {
    id: 'local_wallets',
    title: 'المحافظ الإلكترونية (جيب · ون كاش · فلوسك · كاش)',
    providerType: 'wallet',
    accountHolder: 'إدارة منصة ساري X',
    accountNumber: '730344734',
    ibanOrCode: 'تحويل فوري برقم المحفظة',
    note: 'أرسل صورة الإيصال أو رقم العملية عبر واتساب للتفعيل السريع.',
  },
  {
    id: 'exchange_remittance',
    title: 'حوالة صرافة محلية أو خليجية (النجم · الامتياز · الحزمي)',
    providerType: 'transfer',
    accountHolder: 'ساري العتيبي — الإدارة',
    accountNumber: '730344734',
    ibanOrCode: 'رقم المستلم / التواصل المباشر',
    note: 'اكتب رقم الحوالة في نموذج التأكيد وأرسل صورة السند عبر واتساب.',
  },
];

export const ORDER_STATUS_META: Record<
  AdOrderStatus,
  { label: string; textColor: string; borderColor: string }
> = {
  pending: {
    label: 'قيد المراجعة',
    textColor: 'text-amber-300',
    borderColor: 'border-amber-500/40',
  },
  active: {
    label: 'مفعّل',
    textColor: 'text-emerald-300',
    borderColor: 'border-emerald-500/40',
  },
  rejected: {
    label: 'مرفوض',
    textColor: 'text-rose-300',
    borderColor: 'border-rose-500/40',
  },
  expired: {
    label: 'منتهي',
    textColor: 'text-neutral-400',
    borderColor: 'border-neutral-700',
  },
};

export function normalizeWhatsAppNumber(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/[^0-9]/g, '');
  if (!digits) return '967730344734';
  if (digits.startsWith('00')) return digits.slice(2);
  // Yemeni 9-digit mobile numbers like 730344734 or 77xxxxxxx
  if (digits.length === 9 && digits.startsWith('7')) {
    return `967${digits}`;
  }
  if (digits.length === 10 && digits.startsWith('07')) {
    return `967${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('05')) {
    return `966${digits.slice(1)}`;
  }
  return digits;
}

export function readAdOrders(): MerchantAdOrder[] {
  try {
    const raw = localStorage.getItem(AD_MERCHANT_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MerchantAdOrder[]) : [];
  } catch {
    return [];
  }
}

export function writeAdOrders(orders: MerchantAdOrder[]): void {
  try {
    localStorage.setItem(AD_MERCHANT_ORDERS_KEY, JSON.stringify(orders.slice(0, 120)));
    window.dispatchEvent(new CustomEvent(SARI_AD_ORDERS_UPDATED_EVENT));
  } catch {
    // Non-fatal in private mode
  }
}

export function readAdPaymentChannels(): AdPaymentChannel[] {
  try {
    const raw = localStorage.getItem(AD_PAYMENT_CHANNELS_KEY);
    if (!raw) return DEFAULT_AD_PAYMENT_CHANNELS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as AdPaymentChannel[];
    }
  } catch {
    // Use defaults
  }
  return DEFAULT_AD_PAYMENT_CHANNELS;
}

export function writeAdPaymentChannels(channels: AdPaymentChannel[]): void {
  try {
    localStorage.setItem(AD_PAYMENT_CHANNELS_KEY, JSON.stringify(channels));
    window.dispatchEvent(new CustomEvent(SARI_AD_ORDERS_UPDATED_EVENT));
  } catch {
    // Ignore storage error
  }
}

export function readAdminWhatsAppPhone(): string {
  try {
    const saved = localStorage.getItem(AD_WHATSAPP_ADMIN_PHONE_KEY)?.trim();
    if (saved) return saved;
  } catch {
    // Ignore
  }
  return DEFAULT_ADMIN_WHATSAPP;
}

export function writeAdminWhatsAppPhone(phone: string): void {
  try {
    const clean = phone.trim() || DEFAULT_ADMIN_WHATSAPP;
    localStorage.setItem(AD_WHATSAPP_ADMIN_PHONE_KEY, clean);
  } catch {
    // Ignore
  }
}

export function buildMerchantOrderWhatsAppMessage(order: MerchantAdOrder): string {
  const lines = [
    'السلام عليكم إدارة ساري X،',
    'أرغب في تأكيد طلب اشتراك / إعلان وتفعيل الباقة التالية:',
    '',
    `رقم الطلب: ${order.id}`,
    `الباقة المختارة: ${order.packageTitle}`,
    `المدة والسعر: ${order.durationLabel} · ${order.priceLabel}`,
    `الاسم: ${order.merchantName}`,
    `اسم النشاط / المتجر: ${order.businessName}`,
    `رقم التواصل: ${order.contactPhone}`,
    `وسيلة الدفع / التحويل: ${order.paymentChannelTitle}`,
  ];
  if (order.transferReference.trim()) {
    lines.push(`رقم الحوالة / المرجع: ${order.transferReference.trim()}`);
  }
  if (order.targetItemNote.trim()) {
    lines.push(`تفاصيل المنتج أو الفيديو: ${order.targetItemNote.trim()}`);
  }
  lines.push('', 'مرفق صورة إيصال التحويل لتفعيل الطلب.');
  return lines.join('\n');
}

export function buildMerchantOrderWhatsAppUrl(
  order: MerchantAdOrder,
  adminWhatsAppPhone: string = DEFAULT_ADMIN_WHATSAPP
): string {
  const targetDigits = normalizeWhatsAppNumber(adminWhatsAppPhone);
  const message = buildMerchantOrderWhatsAppMessage(order);
  return `https://wa.me/${targetDigits}?text=${encodeURIComponent(message)}`;
}

export async function fetchSyncedAdOrdersAndChannels(): Promise<{
  orders: MerchantAdOrder[] | null;
  channels: AdPaymentChannel[] | null;
  adminWhatsApp: string | null;
}> {
  try {
    const res = await fetch(apiUrl('/api/sync/ad-orders'), { cache: 'no-store' });
    if (!res.ok) return { orders: null, channels: null, adminWhatsApp: null };
    const data = (await res.json()) as {
      orders?: MerchantAdOrder[];
      channels?: AdPaymentChannel[];
      adminWhatsApp?: string;
    };
    return {
      orders: Array.isArray(data.orders) ? data.orders : null,
      channels: Array.isArray(data.channels) && data.channels.length > 0 ? data.channels : null,
      adminWhatsApp: typeof data.adminWhatsApp === 'string' ? data.adminWhatsApp : null,
    };
  } catch {
    return { orders: null, channels: null, adminWhatsApp: null };
  }
}

export async function pushAdOrderToServer(order: MerchantAdOrder): Promise<void> {
  try {
    await fetch(apiUrl('/api/sync/ad-orders'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order }),
    });
  } catch {
    // Offline fallback handled cleanly by localStorage
  }
}

export async function updateAdOrderStatusOnServer(
  orderId: string,
  status: AdOrderStatus,
  adminNote: string
): Promise<void> {
  try {
    await fetch(apiUrl(`/api/sync/ad-orders/${encodeURIComponent(orderId)}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, adminNote }),
    });
  } catch {
    // Non-fatal offline
  }
}

export async function deleteAdOrderOnServer(orderId: string): Promise<void> {
  try {
    await fetch(apiUrl(`/api/sync/ad-orders/${encodeURIComponent(orderId)}`), {
      method: 'DELETE',
    });
  } catch {
    // Non-fatal offline
  }
}

export async function saveAdChannelsOnServer(
  channels: AdPaymentChannel[],
  adminWhatsApp: string
): Promise<void> {
  try {
    await fetch(apiUrl('/api/sync/ad-channels'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channels, adminWhatsApp }),
    });
  } catch {
    // Non-fatal offline
  }
}
