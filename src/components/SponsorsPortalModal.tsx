import React, { useState, useEffect, useMemo } from 'react';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { audioService } from '../services/audioService.ts';
import { SariRestrictedGateManager } from './SariRestrictedGateManager.tsx';
import { SariCompliantAutoGates } from './SariCompliantAutoGates.tsx';
import { SariSafePartnershipAndGates } from './SariSafePartnershipAndGates.tsx';
import {
  SariZeroBanEngine,
  auditComplianceText,
  SubscriptionStatus,
} from './SariZeroBanEngine.tsx';
import { GpsStoreVerification, ProductItem } from '../types.ts';
import { SariFieldVerifiedBadge } from './SariFieldVerifiedBadge.tsx';
import { SariMerchantOfferModal } from './SariMerchantOfferModal.tsx';
import {
  MerchantOfferSectorId,
  SARI_MARKET_OFFERS_UPDATED_EVENT,
  normalizeStoreLookupKey,
  readPublishedMarketOffers,
  readVerifiedStoreLocations,
  saveVerifiedStoreLocation,
} from '../data/marketUserOffers.ts';
import { MARKET_PRODUCTS } from '../data/marketProducts.ts';

interface SponsorsPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLiveStream?: () => void;
  onOpenAdvertiseMerchant?: (tab?: 'order' | 'orders_admin') => void;
  defaultTab?: 'onboarding' | 'showcase' | 'contact' | 'restricted_gates';
}

type OpenMarketSectorId =
  | 'automotive'
  | 'electronics'
  | 'parts_gear'
  | 'retail_stores'
  | 'services_biz'
  | 'creative_media'
  | 'custom';

interface VehicleProduct {
  id: string;
  subscriberId?: string;
  marketSector: OpenMarketSectorId;
  brandNameArabic: string;
  dealerName: string;
  fieldVerified?: boolean;
  gpsVerification?: GpsStoreVerification;
  model: string;
  year: string;
  image: string;
  priceSAR: number;
  engine: string;
  horsepower: string;
  acceleration: string;
  topSpeed: string;
  exhaustSystem: string;
  featuredBadge: string;
  brochureFileName: string;
  dealershipLocation: string;
}

interface SponsorApplication {
  companyName: string;
  brand: string;
  customSector: string;
  contactPerson: string;
  email: string;
  phone: string;
  tier: 'starter' | 'growth' | 'featured';
  proposedVehicles: string;
  notes: string;
}

interface SavedOpenSubscription {
  id: string;
  companyName: string;
  sectorId: OpenMarketSectorId;
  sectorLabel: string;
  tierLabel: string;
  bio: string;
  proposedOffers: string;
  contactPerson: string;
  phone: string;
  email: string;
  location: string;
  trustBadge: string;
  subscriptionStatus: SubscriptionStatus;
  gateCode: string;
  createdAt: string;
}

const OPEN_SUBSCRIPTIONS_STORAGE_KEY = 'sari_x_open_market_subs_v1';
const DEFAULT_TRUST_BADGE = 'معرض أو موزع مستقل معتمد لدى ساري X';
const SUBSCRIBER_TRUST_BADGE = 'مشترك مستقل معتمد لدى ساري X';

const OPEN_SECTOR_LABELS: Record<string, string> = {
  automotive: 'السيارات والمركبات',
  electronics: 'الإلكترونيات والاتصالات',
  parts_gear: 'التجهيزات والقطع',
  retail_stores: 'المتاجر والمنتجات',
  services_biz: 'الخدمات والأعمال',
  creative_media: 'المحتوى والإبداع',
  custom: 'مجال مخصص',
  all: 'جميع مجالات السوق',
};

const DEFAULT_OPEN_SUBSCRIBERS: SavedOpenSubscription[] = [
  {
    id: 'sub-1',
    companyName: 'معرض الجفالي المستقل',
    sectorId: 'automotive',
    sectorLabel: 'السيارات والمركبات',
    tierLabel: 'باقة الظهور المميز المفتوحة في ساري X',
    bio: 'معرض مستقل متخصص في توفير المركبات الرياضية الفاخرة وفئات الأداء العالي مع فحص شامل وتسهيل التواصل المباشر.',
    proposedOffers: 'سيارة رياضية كوبيه أداء عالٍ — فئة V8 • فحص وصيانة شاملة',
    contactPerson: 'إدارة المبيعات المستقلة',
    phone: '730344734',
    email: 'bdalkrymsary165@gmail.com',
    location: 'الرياض - طريق خريص',
    trustBadge: DEFAULT_TRUST_BADGE,
    subscriptionStatus: 'نشط',
    gateCode: 'SX-101',
    createdAt: 'معتمد',
  },
  {
    id: 'sub-elec-1',
    companyName: 'مركز النبض الذكي',
    sectorId: 'electronics',
    sectorLabel: 'الإلكترونيات والاتصالات',
    tierLabel: 'باقة التوسع والترويج التجاري',
    bio: 'متجر تقني مستقل متخصص في شاشات العرض التفاعلية 4K وأنظمة المراقبة الذكية وحلول الاتصال الحديثة.',
    proposedOffers: 'حزمة تقنيات المراقبة الذكية وشاشات العرض التفاعلية 4K',
    contactPerson: 'قسم التقنية والمبيعات',
    phone: '730344734',
    email: 'bdalkrymsary165@gmail.com',
    location: 'الرياض / جدة / التوصيل لجميع المدن',
    trustBadge: SUBSCRIBER_TRUST_BADGE,
    subscriptionStatus: 'نشط',
    gateCode: 'SX-204',
    createdAt: 'معتمد',
  },
  {
    id: 'sub-gear-1',
    companyName: 'مركز النخبة المستقل للتجهيزات',
    sectorId: 'parts_gear',
    sectorLabel: 'التجهيزات والقطع',
    tierLabel: 'باقة التوسع والترويج التجاري',
    bio: 'مركز مستقل لتجهيز المركبات وحزم الكربون وإكسسوارات الأداء والقطع المتوافقة بضمان التركيب.',
    proposedOffers: 'حزمة تعديل وتجهيز رياضي كربون — فئة 6 سلندر',
    contactPerson: 'فريق التجهيزات المستقل',
    phone: '730344734',
    email: 'bdalkrymsary165@gmail.com',
    location: 'الرياض - طريق الملك عبد العزيز',
    trustBadge: DEFAULT_TRUST_BADGE,
    subscriptionStatus: 'قارب على الانتهاء',
    gateCode: 'SX-308',
    createdAt: 'معتمد',
  },
  {
    id: 'sub-ret-1',
    companyName: 'متجر النخبة التجاري المستقل',
    sectorId: 'retail_stores',
    sectorLabel: 'المتاجر والمنتجات',
    tierLabel: 'باقة الظهور الأساسي للأنشطة والمتاجر',
    bio: 'متجر تجاري مستقل يعرض تشكيلة مختارة من العطور الفاخرة والساعات والإكسسوارات اليومية.',
    proposedOffers: 'باقة العطور الشرقية الفاخرة والإكسسوارات العصرية',
    contactPerson: 'خدمة عملاء المتجر',
    phone: '730344734',
    email: 'bdalkrymsary165@gmail.com',
    location: 'جدة / التوصيل السريع',
    trustBadge: SUBSCRIBER_TRUST_BADGE,
    subscriptionStatus: 'نشط',
    gateCode: 'SX-412',
    createdAt: 'معتمد',
  },
  {
    id: 'sub-srv-1',
    companyName: 'مؤسسة الرؤية للتسويق والخدمات',
    sectorId: 'services_biz',
    sectorLabel: 'الخدمات والأعمال',
    tierLabel: 'باقة الظهور المميز المفتوحة في ساري X',
    bio: 'مؤسسة خدمات وإنتاج إعلاني مستقلة تدعم أصحاب المتاجر والمعارض بالتصوير الاحترافي والحملات الرقمية.',
    proposedOffers: 'باقة التصوير الاحترافي وإدارة الحملات التجارية',
    contactPerson: 'إدارة المشاريع',
    phone: '730344734',
    email: 'bdalkrymsary165@gmail.com',
    location: 'عن بُعد وفي جميع المناطق',
    trustBadge: SUBSCRIBER_TRUST_BADGE,
    subscriptionStatus: 'نشط',
    gateCode: 'SX-509',
    createdAt: 'معتمد',
  },
];

function normalizeSubscription(raw: Partial<SavedOpenSubscription>, idx: number): SavedOpenSubscription {
  return {
    id: raw.id || `SUB-${idx}-${Date.now()}`,
    companyName: raw.companyName || 'مشترك مستقل لدى ساري X',
    sectorId: raw.sectorId || 'custom',
    sectorLabel: raw.sectorLabel || 'مجال مفتوح',
    tierLabel: raw.tierLabel || 'باقة الظهور الأساسي للأنشطة والمتاجر',
    bio: raw.bio || raw.proposedOffers || 'نشاط تجاري مستقل مسجّل في بوابة اشتراكات السوق المفتوحة لدى ساري X.',
    proposedOffers: raw.proposedOffers || 'عروض ومنتجات مستقلة',
    contactPerson: raw.contactPerson || 'مسؤول النشاط المستقل',
    phone: raw.phone || '730344734',
    email: raw.email || 'bdalkrymsary165@gmail.com',
    location: raw.location || 'جميع المناطق',
    trustBadge: raw.trustBadge || SUBSCRIBER_TRUST_BADGE,
    subscriptionStatus: raw.subscriptionStatus || 'نشط',
    gateCode: raw.gateCode || `SX-${110 + idx}`,
    createdAt: raw.createdAt || 'نشط',
  };
}

export const SponsorsPortalModal: React.FC<SponsorsPortalModalProps> = ({
  isOpen,
  onClose,
  onOpenLiveStream,
  onOpenAdvertiseMerchant,
  defaultTab = 'onboarding',
}) => {
  const [activeTab, setActiveTab] = useState<
    'onboarding' | 'showcase' | 'contact' | 'restricted_gates'
  >(defaultTab);
  const [gateSuiteMode, setGateSuiteMode] = useState<'zero_ban' | 'safe_partners' | 'compliant_five' | 'quick_two'>('zero_ban');
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [showcaseSearchQuery, setShowcaseSearchQuery] = useState('');
  const [directorySearchQuery, setDirectorySearchQuery] = useState('');
  const [directorySectorFilter, setDirectorySectorFilter] = useState<'all' | OpenMarketSectorId>('all');
  const [isAdminSubMode, setIsAdminSubMode] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [adminGateCodeInput, setAdminGateCodeInput] = useState('');
  const [adminBadgeInput, setAdminBadgeInput] = useState('');
  const [activeSubscriber, setActiveSubscriber] = useState<SavedOpenSubscription | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Sync activeTab whenever defaultTab changes (e.g. from Settings or Profile shortcuts)
  useEffect(() => {
    if (isOpen && defaultTab) {
      setActiveTab(defaultTab);
    }
  }, [defaultTab, isOpen]);

  // Open-Market Subscription Form State
  const [application, setApplication] = useState<SponsorApplication>({
    companyName: '',
    brand: 'automotive',
    customSector: '',
    contactPerson: '',
    email: '',
    phone: '',
    tier: 'starter',
    proposedVehicles: '',
    notes: '',
  });
  const [agreedPortalNotice, setAgreedPortalNotice] = useState(false);
  const [savedSubscriptions, setSavedSubscriptions] = useState<SavedOpenSubscription[]>(() => {
    try {
      const raw = localStorage.getItem(OPEN_SUBSCRIPTIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((item, i) => normalizeSubscription(item, i));
        }
      }
    } catch {
      // Ignore storage error
    }
    return DEFAULT_OPEN_SUBSCRIBERS;
  });
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Add Offer Modal for Any Sector
  const [isAddCarModalOpen, setIsAddCarModalOpen] = useState(false);
  const [verifiedStoreGpsMap, setVerifiedStoreGpsMap] = useState<
    Record<string, GpsStoreVerification>
  >(() => {
    const seeded: Record<string, GpsStoreVerification> = {};
    MARKET_PRODUCTS.forEach((p) => {
      if (p.seller.fieldVerified && p.seller.gpsVerification) {
        seeded[normalizeStoreLookupKey(p.seller.name)] = p.seller.gpsVerification;
      }
    });
    return { ...seeded, ...readVerifiedStoreLocations() };
  });

  const getStoreGps = (storeName: string): GpsStoreVerification | undefined => {
    const key = normalizeStoreLookupKey(storeName);
    if (verifiedStoreGpsMap[key]) return verifiedStoreGpsMap[key];
    const matchedEntry = Object.entries(verifiedStoreGpsMap).find(
      ([k]) => key.includes(k) || k.includes(key)
    );
    return matchedEntry?.[1];
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  // Market Showcase Offerings (General Descriptive Categories & Independent Entities — Zero OEM Brands)
  const [vehicles, setVehicles] = useState<VehicleProduct[]>([
    {
      id: 'v-1',
      subscriberId: 'sub-1',
      marketSector: 'automotive',
      brandNameArabic: 'السيارات والمركبات',
      dealerName: 'معرض الجفالي المستقل — معتمد لدى ساري X',
      model: 'سيارة رياضية كوبيه أداء عالٍ — فئة V8',
      year: '2026',
      image: '/src/assets/images/modern_neutral_coupe_1797015457954.jpg',
      priceSAR: 1650000,
      engine: '4.0L V8 ثنائي التيربو عالي الاستجابة',
      horsepower: '730 حصان',
      acceleration: '0-100 كم/س في 3.2 ث',
      topSpeed: '325 كم/س',
      exhaustSystem: 'نظام أداء رياضي مزدوج بصمامات نشطة',
      featuredBadge: 'أداء الحلبات 🏁',
      brochureFileName: 'Sport_Coupe_V8_Performance_Spec_2026.pdf',
      dealershipLocation: 'الرياض - طريق خريص',
    },
    {
      id: 'v-porsche-1',
      subscriberId: 'sub-1',
      marketSector: 'automotive',
      brandNameArabic: 'السيارات والمركبات',
      dealerName: 'معرض ساماكو المستقل — معتمد لدى ساري X',
      model: 'سيارة أداء رياضي عالٍ خفيفة الوزن — فئة Flat-6',
      year: '2026',
      image: '/src/assets/images/modern_neutral_coupe_1797015457954.jpg',
      priceSAR: 1180000,
      engine: '4.0L ست أسطوانات مسطحة تنفس طبيعي (9,000 RPM)',
      horsepower: '525 حصان',
      acceleration: '0-100 كم/س في 3.2 ث',
      topSpeed: '296 كم/س',
      exhaustSystem: 'حزمة تيتانيوم خفيفة الوزن بأداء رياضي عالٍ',
      featuredBadge: 'أداء رياضي عالٍ 🏁',
      brochureFileName: 'Track_Edition_Flat6_Spec_2026.pdf',
      dealershipLocation: 'الرياض / جدة',
    },
    {
      id: 'v-2',
      subscriberId: 'sub-1',
      marketSector: 'automotive',
      brandNameArabic: 'السيارات والمركبات',
      dealerName: 'معرض الصحراء المستقل — معتمد لدى ساري X',
      model: 'مركبة دفع رباعي ومهام صحراوية شاقة — فئة V6 / V8',
      year: '2026',
      image: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
      priceSAR: 175000,
      engine: '4.0L V6 بنزين / 4.5L V8 تيربو ديزل',
      horsepower: '228 حصان (عزم 360 نيوتن.متر)',
      acceleration: 'عزم سحب هائل للطرق الوعرة',
      topSpeed: '185 كم/س',
      exhaustSystem: 'تجهيز صحراوي مقاوم للغبار والرمال',
      featuredBadge: 'النفود والصحراء 🐪🔥',
      brochureFileName: 'Desert_4x4_Utility_Spec_2026.pdf',
      dealershipLocation: 'الرياض - طريق خريص',
    },
    {
      id: 'v-3',
      subscriberId: 'sub-gear-1',
      marketSector: 'parts_gear',
      brandNameArabic: 'التجهيزات والقطع',
      dealerName: 'مركز النخبة المستقل للتجهيزات — معتمد لدى ساري X',
      model: 'حزمة تعديل وتجهيز رياضي كربون — فئة 6 سلندر',
      year: '2026',
      image: '/src/assets/images/clean_forged_wheel_exhaust_1795292280600.jpg',
      priceSAR: 495000,
      engine: '3.0L تيربو مزدوج 6 سلندر خطي',
      horsepower: '510 حصان',
      acceleration: '0-100 كم/س في 3.5 ث',
      topSpeed: '290 كم/س',
      exhaustSystem: 'مخارج رياضية رباعية مع تحكم إلكتروني ذكي',
      featuredBadge: 'تجهيزات الأداء 🏎️',
      brochureFileName: 'Carbon_Tuning_6Cyl_Package_2026.pdf',
      dealershipLocation: 'الرياض - طريق الملك عبد العزيز',
    },
    {
      id: 'v-4',
      subscriberId: 'sub-1',
      marketSector: 'automotive',
      brandNameArabic: 'السيارات والمركبات',
      dealerName: 'معرض الأداء المستقل — معتمد لدى ساري X',
      model: 'سيارة هاتشباك رياضية — باقة تجهيز توربو دفع رباعي',
      year: '2026',
      image: '/src/assets/images/vw_golf_r_mk8_1794329942622.jpg',
      priceSAR: 215000,
      engine: '2.0L تيربو 4 سلندر مع ناقل مزدوج الكلتش',
      horsepower: '320 حصان',
      acceleration: '0-100 كم/س في 4.7 ث',
      topSpeed: '270 كم/س',
      exhaustSystem: 'نظام تيتانيوم رياضي واستجابة تبديل فورية',
      featuredBadge: 'تعديل وهاتشباك ⚡',
      brochureFileName: 'Sport_Hatch_Turbo_Package_2026.pdf',
      dealershipLocation: 'الرياض - الدائري الشمالي',
    },
    {
      id: 'v-5',
      subscriberId: 'sub-1',
      marketSector: 'automotive',
      brandNameArabic: 'السيارات والمركبات',
      dealerName: 'معرض القمة المستقل — معتمد لدى ساري X',
      model: 'مركبة دفع رباعي فاخرة — باقة أداء عريض فئة V8',
      year: '2026',
      image: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
      priceSAR: 1480000,
      engine: '4.0L V8 مزدوج الشاحن التوربيني',
      horsepower: '800 حصان (1,000 نيوتن.متر)',
      acceleration: '0-100 كم/س في 4.1 ث',
      topSpeed: '240 كم/س',
      exhaustSystem: 'مخارج جانبية رياضية مزدوجة بألياف الكربون',
      featuredBadge: 'فخامة ودفع رباعي 👑',
      brochureFileName: 'Luxury_4x4_Widebody_V8_Spec_2026.pdf',
      dealershipLocation: 'الرياض - طريق الأمير تركي الأول',
    },
    {
      id: 'v-6',
      subscriberId: 'sub-1',
      marketSector: 'automotive',
      brandNameArabic: 'السيارات والمركبات',
      dealerName: 'معرض النخبة المستقل — معتمد لدى ساري X',
      model: 'سيدان تنفيذية فاخرة — فئة V12 دفع رباعي',
      year: '2026',
      image: '/src/assets/images/modern_neutral_sedan_1797015458445.jpg',
      priceSAR: 1290000,
      engine: '6.0L V12 مزدوج التيربو',
      horsepower: '621 حصان',
      acceleration: '0-100 كم/س في 4.5 ث',
      topSpeed: '250 كم/س',
      exhaustSystem: 'نظام عزل نشط وفائق الهدوء',
      featuredBadge: 'فخامة تنفيذية 💎',
      brochureFileName: 'Executive_Sedan_V12_VIP_Spec_2026.pdf',
      dealershipLocation: 'الرياض - طريق التخصصي',
    },
    {
      id: 'm-elec-1',
      subscriberId: 'sub-elec-1',
      marketSector: 'electronics',
      brandNameArabic: 'الإلكترونيات والاتصالات',
      dealerName: 'مركز النبض الذكي — مشترك مستقل لدى ساري X',
      model: 'حزمة تقنيات المراقبة الذكية وشاشات العرض التفاعلية 4K',
      year: '2026',
      image: '/src/assets/images/clean_tech_display_cam_1795292280885.jpg',
      priceSAR: 4850,
      engine: 'معالج ثماني النواة + اتصال لاسلكي فائق السرعة',
      horsepower: 'دعم 120Hz',
      acceleration: 'استجابة فورية 1ms',
      topSpeed: 'Wi-Fi 7 / 5G',
      exhaustSystem: 'ضمان سنتين عبر المتجر المستقل',
      featuredBadge: 'تقنية وإلكترونيات 💻',
      brochureFileName: 'Smart_Display_Tech_Package_2026.pdf',
      dealershipLocation: 'الرياض / جدة / التوصيل لجميع المدن',
    },
    {
      id: 'm-ret-1',
      subscriberId: 'sub-ret-1',
      marketSector: 'retail_stores',
      brandNameArabic: 'المتاجر والمنتجات',
      dealerName: 'متجر النخبة التجاري المستقل — مشترك مستقل لدى ساري X',
      model: 'باقة العطور الشرقية الفاخرة والساعات والإكسسوارات العصرية',
      year: '2026',
      image: '/src/assets/images/clean_oud_perfume_1795292281468.jpg',
      priceSAR: 1450,
      engine: 'تشكيلة منتجات فاخرة وتغليف هدايا خاص',
      horsepower: 'جودة مضمونة',
      acceleration: 'شحن خلال 24 ساعة',
      topSpeed: 'متوفر الآن',
      exhaustSystem: 'إدارة ومبيعات مستقلة بالكامل',
      featuredBadge: 'متاجر ومنتجات 🛍️',
      brochureFileName: 'Boutique_Collection_Catalog_2026.pdf',
      dealershipLocation: 'جدة / التوصيل لجميع المناطق',
    },
    {
      id: 'm-srv-1',
      subscriberId: 'sub-srv-1',
      marketSector: 'services_biz',
      brandNameArabic: 'الخدمات والأعمال',
      dealerName: 'مؤسسة الرؤية للتسويق والخدمات — مشترك مستقل لدى ساري X',
      model: 'باقة التصوير الاحترافي وإدارة الحملات التجارية للمتاجر والمعارض',
      year: '2026',
      image: '/src/assets/images/clean_media_studio_1795292281651.jpg',
      priceSAR: 3500,
      engine: 'إنتاج مرئي بدقة 4K + إعلان موجه داخل ساري X',
      horsepower: 'تغطية شاملة',
      acceleration: 'تنفيذ خلال 48 ساعة',
      topSpeed: 'انتشار فوري',
      exhaustSystem: 'إدارة مستقلة بالكامل مع تقارير أداء',
      featuredBadge: 'خدمات تجارية 💼',
      brochureFileName: 'Commercial_Media_Service_2026.pdf',
      dealershipLocation: 'عن بُعد وفي جميع المناطق',
    },
  ]);

  // Hydrate previously published GPS-verified merchant offers into showcase on mount & listen for updates
  useEffect(() => {
    const syncGpsAndOffers = () => {
      setVerifiedStoreGpsMap((prev) => ({ ...prev, ...readVerifiedStoreLocations() }));
      const stored = readPublishedMarketOffers();
      if (stored.length === 0) return;
      setVehicles((prev) => {
        const existingIds = new Set(prev.map((v) => v.id));
        const mapped: VehicleProduct[] = stored
          .filter((p) => !existingIds.has(p.id))
          .map((p) => ({
            id: p.id,
            marketSector: 'custom' as OpenMarketSectorId,
            brandNameArabic: p.categoryLabel,
            dealerName: `${p.seller.name} — ${SUBSCRIBER_TRUST_BADGE}`,
            fieldVerified: p.seller.fieldVerified,
            gpsVerification: p.seller.gpsVerification,
            model: p.title,
            year: '2026',
            image: p.image,
            priceSAR: p.price,
            engine: p.description,
            horsepower: p.seller.phone || 'تواصل مباشر',
            acceleration: p.categoryLabel,
            topSpeed: 'نشط في ساري X',
            exhaustSystem: 'إدارة مستقلة بالكامل عبر البوابة',
            featuredBadge: p.seller.fieldVerified ? `${p.categoryLabel} · موثق ميدانياً` : p.categoryLabel,
            brochureFileName: `SariX_Offer_${p.id.slice(-4)}.txt`,
            dealershipLocation: p.city,
          }));
        return mapped.length > 0 ? [...mapped, ...prev] : prev;
      });
    };

    syncGpsAndOffers();
    window.addEventListener(SARI_MARKET_OFFERS_UPDATED_EVENT, syncGpsAndOffers);
    return () => {
      window.removeEventListener(SARI_MARKET_OFFERS_UPDATED_EVENT, syncGpsAndOffers);
    };
  }, []);

  const customSectorLabels = useMemo(() => {
    const builtIn = new Set(Object.values(OPEN_SECTOR_LABELS));
    const discovered = new Set<string>();
    vehicles.forEach((v) => {
      if (v.brandNameArabic && !builtIn.has(v.brandNameArabic)) {
        discovered.add(v.brandNameArabic);
      }
    });
    savedSubscriptions.forEach((s) => {
      if (s.sectorLabel && !builtIn.has(s.sectorLabel)) {
        discovered.add(s.sectorLabel);
      }
    });
    return Array.from(discovered);
  }, [vehicles, savedSubscriptions]);

  const filteredVehicles = useMemo(() => {
    const q = showcaseSearchQuery.trim().toLowerCase();
    return vehicles.filter((v) => {
      const matchesSector =
        brandFilter === 'all' ||
        v.marketSector === brandFilter ||
        v.brandNameArabic === brandFilter;
      const matchesQuery =
        !q ||
        v.model.toLowerCase().includes(q) ||
        v.dealerName.toLowerCase().includes(q) ||
        v.brandNameArabic.toLowerCase().includes(q) ||
        v.engine.toLowerCase().includes(q) ||
        v.dealershipLocation.toLowerCase().includes(q);
      return matchesSector && matchesQuery;
    });
  }, [vehicles, brandFilter, showcaseSearchQuery]);

  const filteredSubscribers = useMemo(() => {
    const q = directorySearchQuery.trim().toLowerCase();
    return savedSubscriptions.filter((sub) => {
      const matchesSector =
        directorySectorFilter === 'all' || sub.sectorId === directorySectorFilter;
      const matchesQuery =
        !q ||
        sub.companyName.toLowerCase().includes(q) ||
        sub.sectorLabel.toLowerCase().includes(q) ||
        sub.proposedOffers.toLowerCase().includes(q) ||
        sub.bio.toLowerCase().includes(q) ||
        sub.gateCode.toLowerCase().includes(q);
      return matchesSector && matchesQuery;
    });
  }, [savedSubscriptions, directorySectorFilter, directorySearchQuery]);

  if (!isOpen) return null;

  const handleModalClose = () => {
    setActiveSubscriber(null);
    onClose();
  };

  // Brochure download simulation
  const handleDownloadBrochure = (vehicle: VehicleProduct) => {
    audioService.playClickSound();
    const content = `======================================================
بطاقة مواصفات الجهة المستقلة — منصة ساري X
======================================================
القطاع: ${vehicle.brandNameArabic}
المعرض / المشترك المستقل: ${vehicle.dealerName}
العنوان / الفئة: ${vehicle.model} (${vehicle.year})
السعر التقديري: ${vehicle.priceSAR.toLocaleString()} ريال سعودي
المواصفات: ${vehicle.engine}
القدرة / الميزة: ${vehicle.horsepower}
المزايا: ${vehicle.acceleration}
المدى / النطاق: ${vehicle.topSpeed}
التفاصيل الإضافية: ${vehicle.exhaustSystem}
الموقع: ${vehicle.dealershipLocation}

تنسيق بوابة اشتراكات السوق المفتوحة — ساري X:
منسق البوابة: ساري العتيبي
البريد الإلكتروني: bdalkrymsary165@gmail.com
واتساب والتواصل المباشر: 730344734
ملاحظة: ساري X منصة عرض وتواصل مستقلة؛ العروض تدار من مشتركين مستقلين ولا تتبع شركات التصنيع.
======================================================`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = vehicle.brochureFileName.replace('.pdf', '.txt');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`تم تنزيل بطاقة ومواصفات ${vehicle.model} بنجاح! 📥`);
  };

  const persistSubscriptions = (nextSubs: SavedOpenSubscription[]) => {
    setSavedSubscriptions(nextSubs);
    try {
      localStorage.setItem(OPEN_SUBSCRIPTIONS_STORAGE_KEY, JSON.stringify(nextSubs));
    } catch {
      // Ignore storage error
    }
  };

  // Submit Open-Market Subscription Application with Automatic Compliance Moderation
  const handleSubmitApplication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!application.companyName || !application.email || !application.phone) {
      showToast('يرجى إدخال اسم النشاط والبريد الإلكتروني ورقم التواصل لإتمام الاشتراك');
      return;
    }
    if (application.brand === 'custom' && !application.customSector.trim()) {
      showToast('يرجى كتابة اسم مجالك أو نشاطك المخصص');
      return;
    }

    // Automatic compliance validation on public headings & subscriber name
    for (const fieldVal of [
      application.companyName,
      application.customSector,
      application.proposedVehicles,
      application.notes,
    ]) {
      if (fieldVal.trim()) {
        const audit = auditComplianceText(fieldVal, true);
        if (!audit.ok) {
          showToast(audit.reason || 'صياغة غير متوافقة مع سياسات المنصة.');
          return;
        }
      }
    }

    if (!agreedPortalNotice) {
      showToast('يرجى تأكيد الموافقة على إشعار الاستقلالية وتحمّل مسؤولية العروض');
      return;
    }

    const resolvedSectorId: OpenMarketSectorId =
      application.brand === 'all' ? 'custom' : (application.brand as OpenMarketSectorId);

    const sectorLabel =
      application.brand === 'custom'
        ? application.customSector.trim()
        : application.customSector.trim() || OPEN_SECTOR_LABELS[application.brand] || 'مجال مفتوح';

    const tierLabel =
      application.tier === 'starter'
        ? 'باقة الظهور الأساسي'
        : application.tier === 'growth'
        ? 'باقة التوسع والترويج'
        : 'باقة الظهور المميز المفتوحة';

    const trustBadge =
      resolvedSectorId === 'automotive' || resolvedSectorId === 'parts_gear'
        ? DEFAULT_TRUST_BADGE
        : SUBSCRIBER_TRUST_BADGE;

    const entry: SavedOpenSubscription = {
      id: `SUB-${Date.now().toString().slice(-5)}`,
      companyName: application.companyName.trim(),
      sectorId: resolvedSectorId,
      sectorLabel,
      tierLabel,
      bio:
        application.notes.trim() ||
        `نشاط مستقل في قطاع (${sectorLabel}) مسجّل ومعتمد في بوابة السوق المفتوحة لدى ساري X.`,
      proposedOffers: application.proposedVehicles.trim() || 'عروض ومنتجات مستقلة',
      contactPerson: application.contactPerson.trim() || application.companyName.trim(),
      phone: application.phone.trim(),
      email: application.email.trim(),
      location: 'متاح عبر منصة ساري X',
      trustBadge,
      subscriptionStatus: 'نشط',
      gateCode: `SX-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
    };

    const nextSubs = [entry, ...savedSubscriptions];
    persistSubscriptions(nextSubs);

    audioService.playCelebrationSound();
    setIsSubmitted(true);
    setAgreedPortalNotice(false);
    setActiveSubscriber(entry);
    showToast(`تم تسجيل اشتراك (${entry.companyName}) في قطاع ${sectorLabel} وتجهيز صفحة عرضه الموحدة ✓`);
  };

  // Admin: update subscriber status, gateCode, or trust badge
  const handleUpdateSubscriberStatus = (subId: string, nextStatus: SubscriptionStatus) => {
    const nextSubs = savedSubscriptions.map((sub) =>
      sub.id === subId ? { ...sub, subscriptionStatus: nextStatus } : sub
    );
    persistSubscriptions(nextSubs);
    if (activeSubscriber?.id === subId) {
      setActiveSubscriber({ ...activeSubscriber, subscriptionStatus: nextStatus });
    }
    showToast(`تم تحديث حالة الاشتراك إلى (${nextStatus}) ✓`);
  };

  const handleSaveAdminSubscriberMeta = (subId: string) => {
    const sub = savedSubscriptions.find((s) => s.id === subId);
    if (!sub) return;
    const nextBadge = adminBadgeInput.trim() || sub.trustBadge;
    const nextCode = adminGateCodeInput.trim() || sub.gateCode;

    const badgeCheck = auditComplianceText(nextBadge, true);
    if (!badgeCheck.ok) {
      showToast(badgeCheck.reason || 'صياغة الشارة غير متوافقة.');
      return;
    }

    const nextSubs = savedSubscriptions.map((s) =>
      s.id === subId ? { ...s, trustBadge: nextBadge, gateCode: nextCode } : s
    );
    persistSubscriptions(nextSubs);
    if (activeSubscriber?.id === subId) {
      setActiveSubscriber({ ...activeSubscriber, trustBadge: nextBadge, gateCode: nextCode });
    }
    setEditingSubId(null);
    setAdminGateCodeInput('');
    setAdminBadgeInput('');
    showToast('تم تحديث رمز البوابة وشارة الاعتماد بنجاح ✓');
  };

  const handleOpenOfferSubscriber = (vehicle: VehicleProduct) => {
    const matched =
      savedSubscriptions.find((s) => s.id === vehicle.subscriberId) ||
      savedSubscriptions.find((s) => vehicle.dealerName.includes(s.companyName));

    if (matched) {
      setActiveSubscriber(matched);
      return;
    }

    // Fallback unified subscriber page built dynamically from the showcase card
    setActiveSubscriber({
      id: vehicle.subscriberId || `sub-${vehicle.id}`,
      companyName: vehicle.dealerName.split('—')[0].trim(),
      sectorId: vehicle.marketSector,
      sectorLabel: vehicle.brandNameArabic,
      tierLabel: 'باقة الظهور المميز المفتوحة في ساري X',
      bio: `جهة مستقلة متخصصة في قطاع (${vehicle.brandNameArabic}) وتعرض خدماتها ومنتجاتها مباشرة داخل بوابة ساري X.`,
      proposedOffers: vehicle.model,
      contactPerson: 'إدارة المبيعات المستقلة',
      phone: '730344734',
      email: 'bdalkrymsary165@gmail.com',
      location: vehicle.dealershipLocation,
      trustBadge: DEFAULT_TRUST_BADGE,
      subscriptionStatus: 'نشط',
      gateCode: 'SX-100',
      createdAt: 'معتمد',
    });
  };

  // Sync newly published offer from unified GPS merchant offer modal into Portal showcase
  const handleMerchantOfferPublished = (
    product: ProductItem,
    sectorId: MerchantOfferSectorId,
    customSectorLabel: string
  ) => {
    const newOffer: VehicleProduct = {
      id: product.id,
      marketSector: sectorId as OpenMarketSectorId,
      brandNameArabic: customSectorLabel,
      dealerName: `${product.seller.name} — ${SUBSCRIBER_TRUST_BADGE}`,
      fieldVerified: product.seller.fieldVerified,
      gpsVerification: product.seller.gpsVerification,
      model: product.title,
      year: '2026',
      image: product.image,
      priceSAR: product.price,
      engine: product.description,
      horsepower: product.seller.phone || 'تواصل مباشر مع المشترك',
      acceleration: customSectorLabel,
      topSpeed: 'نشط في ساري X',
      exhaustSystem: 'إدارة مستقلة بالكامل عبر البوابة',
      featuredBadge: product.seller.fieldVerified
        ? `${customSectorLabel} · موثق ميدانياً`
        : `${customSectorLabel} ✨`,
      brochureFileName: `SariX_Offer_${Date.now().toString().slice(-4)}.txt`,
      dealershipLocation: product.city,
    };

    if (product.seller.gpsVerification) {
      const nextGps = saveVerifiedStoreLocation(
        product.seller.name,
        product.seller.gpsVerification
      );
      setVerifiedStoreGpsMap((prev) => ({ ...prev, ...nextGps }));
    }

    setVehicles((prev) => [newOffer, ...prev]);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 backdrop-blur-md p-2 sm:p-4 select-none animate-in fade-in pointer-events-auto">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-80 bg-linear-to-r from-cyan-500 to-blue-600 text-black px-4 py-2 rounded-2xl shadow-2xl font-black text-xs flex items-center gap-2 border border-white/50 animate-bounce">
          <i className="fa-solid fa-bell" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="relative w-full max-w-4xl h-[92vh] max-h-[780px] bg-neutral-950 border border-neutral-800 rounded-3xl flex flex-col overflow-hidden shadow-2xl text-right">
        {/* Top Header Banner — Independent Platform Identity */}
        <div className="p-4 bg-linear-to-r from-neutral-950 via-neutral-900 to-neutral-950 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-1.5 rounded-2xl bg-black/80 border border-neutral-800 shadow-md flex items-center justify-center shrink-0">
              <SariXBrandEmblem size={30} glow={true} glowColor="cyan" />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-white">
                  بوابة اشتراكات السوق المفتوحة — ساري X
                </h2>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 font-bold px-2 py-0.5 rounded-full border border-emerald-700/70 shrink-0">
                  متاحة لجميع المجالات ✓
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 hidden sm:block">
                اشتراك وترويج مفتوح لجميع الأنشطة التجارية والمتاجر والمعارض والخدمات داخل ساري X
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleModalClose}
              className="px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95"
              title="الرجوع للخلف"
            >
              <i className="fa-solid fa-arrow-right text-xs text-cyan-400" />
              <span>رجوع</span>
            </button>
            <button
              type="button"
              onClick={handleModalClose}
              className="w-8 h-8 rounded-full bg-neutral-900 border border-neutral-800 hover:border-neutral-600 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer transition-colors"
              title="إغلاق"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 4 Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-2 bg-neutral-950 border-b border-neutral-800/80 shrink-0 text-center">
          <button
            onClick={() => setActiveTab('onboarding')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              activeTab === 'onboarding'
                ? 'bg-purple-950/80 border border-purple-500 text-purple-300 shadow-md'
                : 'bg-neutral-900/60 text-neutral-400 hover:text-white'
            }`}
          >
            <i className="fa-solid fa-handshake text-xs" />
            <span className="truncate">اشتراك جميع المجالات</span>
          </button>

          <button
            onClick={() => setActiveTab('restricted_gates')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              activeTab === 'restricted_gates'
                ? 'bg-amber-950/80 border border-amber-500 text-amber-300 shadow-md'
                : 'bg-neutral-900/60 text-neutral-400 hover:text-white'
            }`}
          >
            <i className="fa-solid fa-shield-halved text-xs" />
            <span className="truncate">بوابات السوق والالتزام</span>
          </button>

          <button
            onClick={() => setActiveTab('showcase')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              activeTab === 'showcase'
                ? 'bg-cyan-950/80 border border-cyan-500 text-cyan-300 shadow-md'
                : 'bg-neutral-900/60 text-neutral-400 hover:text-white'
            }`}
          >
            <i className="fa-solid fa-store text-xs" />
            <span className="truncate">نافذة العروض والأنشطة</span>
          </button>

          <button
            onClick={() => setActiveTab('contact')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              activeTab === 'contact'
                ? 'bg-emerald-950/80 border border-emerald-500 text-emerald-300 shadow-md'
                : 'bg-neutral-900/60 text-neutral-400 hover:text-white'
            }`}
          >
            <i className="fa-solid fa-address-book text-xs" />
            <span className="truncate">تواصل وإدارة الاشتراكات 📞</span>
          </button>
        </div>

        {/* Pinned Legal Independence Disclaimer Banner */}
        <div className="px-4 py-2 bg-emerald-950/35 border-b border-emerald-500/30 flex items-start gap-2 text-[10px] sm:text-[11px] text-emerald-200 leading-relaxed shrink-0">
          <i className="fa-solid fa-scale-balanced text-emerald-400 mt-0.5 shrink-0" />
          <span>
            <strong className="text-emerald-300">إشعار استقلالية:</strong>{' '}
            ساري X منصة عرض وتواصل مستقلة مفتوحة لجميع المجالات والأنشطة؛ كل مشترك مسؤول عن عروضه ونشاطه في مجاله ولا تتبع المنصة أو تمثل أي شركة مصنّعة.
          </span>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3 sm:p-5">
          {/* ===================================================================== */}
          {/* TAB 1: بوابة اشتراكات السوق المفتوحة لجميع المجالات والأنشطة          */}
          {/* ===================================================================== */}
          {activeTab === 'onboarding' && (
            <div className="space-y-4">
              {/* Quick Access Banner to Open-Market Verified Gates */}
              <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-amber-300">
                    بوابة اشتراكات السوق المفتوحة — متاحة لجميع المجالات والأنشطة
                  </p>
                  <p className="text-[11px] text-neutral-300">
                    مساحة واحدة تجمع المتاجر والمعارض والخدمات وصنّاع المحتوى مع نشر موثّق وحماية قانونية كاملة.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onOpenAdvertiseMerchant && (
                    <button
                      type="button"
                      onClick={() => onOpenAdvertiseMerchant('order')}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs cursor-pointer shrink-0 flex items-center gap-1.5"
                    >
                      <i className="fa-solid fa-bullhorn text-xs" />
                      <span>أعلن معنا / اشترك كتاجر</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('restricted_gates')}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs cursor-pointer shrink-0"
                  >
                    بوابات القطاعات والالتزام
                  </button>
                </div>
              </div>

              {/* Open Market Sectors Grid (Flexible & Inclusive for Any Field) */}
              <div className="p-4 rounded-2xl bg-linear-to-r from-neutral-900 via-neutral-950 to-neutral-900 border border-neutral-800">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <i className="fa-solid fa-layer-group text-amber-400 text-sm" />
                    <h3 className="text-sm font-black text-white">
                      اختر مجالك أو اكتب نشاطك المخصص للاشتراك والترويج:
                    </h3>
                  </div>
                  <span className="text-[10px] text-emerald-300 font-bold bg-emerald-950/70 px-2 py-0.5 rounded-full border border-emerald-700/60">
                    مفتوحة لجميع المجالات
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'automotive' as OpenMarketSectorId,
                      title: 'السيارات والمركبات',
                      subtitle: 'معارض، دفع رباعي، أداء',
                      icon: 'fa-car',
                      color: 'text-cyan-400',
                      activeCard: 'bg-cyan-950/70 border-cyan-400 shadow-lg shadow-cyan-500/20 scale-[1.02]',
                      hoverBorder: 'hover:border-cyan-500/50',
                      btnHover: 'hover:bg-cyan-500 hover:text-black',
                    },
                    {
                      id: 'electronics' as OpenMarketSectorId,
                      title: 'الإلكترونيات والاتصالات',
                      subtitle: 'هواتف، حواسيب، تقنيات',
                      icon: 'fa-microchip',
                      color: 'text-sky-400',
                      activeCard: 'bg-sky-950/70 border-sky-400 shadow-lg shadow-sky-500/20 scale-[1.02]',
                      hoverBorder: 'hover:border-sky-500/50',
                      btnHover: 'hover:bg-sky-500 hover:text-black',
                    },
                    {
                      id: 'parts_gear' as OpenMarketSectorId,
                      title: 'التجهيزات والقطع',
                      subtitle: 'إكسسوارات، تعديل، مستلزمات',
                      icon: 'fa-screwdriver-wrench',
                      color: 'text-indigo-400',
                      activeCard: 'bg-indigo-950/70 border-indigo-400 shadow-lg shadow-indigo-500/20 scale-[1.02]',
                      hoverBorder: 'hover:border-indigo-500/50',
                      btnHover: 'hover:bg-indigo-500 hover:text-white',
                    },
                    {
                      id: 'retail_stores' as OpenMarketSectorId,
                      title: 'المتاجر والمنتجات',
                      subtitle: 'عطور، أزياء، تجارة متنوعة',
                      icon: 'fa-bag-shopping',
                      color: 'text-pink-400',
                      activeCard: 'bg-pink-950/70 border-pink-400 shadow-lg shadow-pink-500/20 scale-[1.02]',
                      hoverBorder: 'hover:border-pink-500/50',
                      btnHover: 'hover:bg-pink-500 hover:text-white',
                    },
                    {
                      id: 'services_biz' as OpenMarketSectorId,
                      title: 'الخدمات والأعمال',
                      subtitle: 'عقارات، صيانة، مشاريع',
                      icon: 'fa-briefcase',
                      color: 'text-emerald-400',
                      activeCard: 'bg-emerald-950/70 border-emerald-400 shadow-lg shadow-emerald-500/20 scale-[1.02]',
                      hoverBorder: 'hover:border-emerald-500/50',
                      btnHover: 'hover:bg-emerald-500 hover:text-black',
                    },
                    {
                      id: 'custom' as OpenMarketSectorId,
                      title: 'مجال مخصص (اكتب نشاطك)',
                      subtitle: 'أي نشاط أو خدمة أخرى بالسوق',
                      icon: 'fa-pen-nib',
                      color: 'text-amber-400',
                      activeCard: 'bg-amber-950/70 border-amber-400 shadow-lg shadow-amber-500/20 scale-[1.02]',
                      hoverBorder: 'hover:border-amber-500/50',
                      btnHover: 'hover:bg-amber-500 hover:text-black',
                    },
                  ].map((cat) => (
                    <div
                      key={cat.id}
                      onClick={() => {
                        setApplication((prev) => ({ ...prev, brand: cat.id }));
                        audioService.playClickSound();
                        showToast(`تم اختيار (${cat.title}) في نموذج الاشتراك المفتوح`);
                      }}
                      className={`p-3 rounded-2xl border text-center flex flex-col items-center justify-between transition-all cursor-pointer select-none ${
                        application.brand === cat.id
                          ? cat.activeCard
                          : `bg-neutral-900 border-neutral-800 ${cat.hoverBorder}`
                      }`}
                    >
                      <div className="flex flex-col items-center w-full">
                        <div className="w-11 h-11 rounded-xl bg-neutral-950 flex items-center justify-center border border-neutral-800 mb-1.5 shadow-inner">
                          <i className={`fa-solid ${cat.icon} text-lg ${cat.color}`} />
                        </div>
                        <span className="text-xs font-black text-white">{cat.title}</span>
                        <span className={`text-[10px] font-bold ${cat.color} mt-0.5`}>{cat.subtitle}</span>
                        <span className="text-[9px] text-neutral-400 mt-0.5">متاح للاشتراك الفوري</span>
                      </div>

                      <div className="mt-2 pt-2 border-t border-neutral-800/80 w-full flex items-center justify-center gap-1">
                        {cat.id !== 'custom' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBrandFilter(cat.id);
                              setActiveTab('showcase');
                              audioService.playClickSound();
                            }}
                            className={`px-2 py-0.5 rounded-lg bg-neutral-800 ${cat.btnHover} text-[10px] text-neutral-300 transition-colors cursor-pointer`}
                          >
                            العروض 🛍️
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setApplication((prev) => ({ ...prev, brand: cat.id }));
                            audioService.playClickSound();
                          }}
                          className={`px-2 py-0.5 rounded-lg bg-neutral-800 ${cat.btnHover} text-[10px] text-neutral-200 transition-colors cursor-pointer`}
                        >
                          تحديد المجال ✓
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Open-Market Subscription Form */}
              <div className="p-4 sm:p-5 rounded-2xl bg-neutral-900/70 border border-purple-500/40 shadow-xl">
                <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
                  <div>
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <i className="fa-solid fa-file-contract text-purple-400" />
                      <span>نموذج اشتراك نشاط أو متجر في السوق المفتوح</span>
                    </h3>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      سجّل متجرك، معرضك، خدمتك، أو نشاطك في أي مجال للترويج والعرض داخل منصة ساري X
                    </p>
                  </div>
                  <span className="text-[10px] bg-purple-950 text-purple-300 px-2 py-0.5 rounded-full border border-purple-800">
                    جميع المجالات
                  </span>
                </div>

                {isSubmitted ? (
                  <div className="p-6 rounded-2xl bg-neutral-950 border border-emerald-500/60 text-center space-y-3 animate-in zoom-in-95">
                    <div className="w-12 h-12 rounded-full bg-emerald-950 border border-emerald-500 text-emerald-400 flex items-center justify-center text-xl mx-auto shadow-lg">
                      <i className="fa-solid fa-check" />
                    </div>
                    <h4 className="text-sm font-black text-white">تم تسجيل اشتراكك في السوق المفتوح بنجاح!</h4>
                    <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
                      شكراً لانضمامك إلى ساري X. تم حفظ طلب اشتراكك في بوابتك وإرساله للمراجعة الفورية عبر إدارة البوابة.
                    </p>
                    <div className="pt-2 flex items-center justify-center gap-3">
                      <a
                        href="https://wa.me/730344734"
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md"
                      >
                        <i className="fa-brands fa-whatsapp text-sm" />
                        <span>محادثة واتساب فورية للمتابعة</span>
                      </a>
                      <button
                        onClick={() => setIsSubmitted(false)}
                        className="px-4 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 hover:text-white cursor-pointer"
                      >
                        إضافة اشتراك آخر
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitApplication} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-bold text-neutral-300 block mb-1">اسم المتجر، المعرض، الخدمة، أو النشاط المستقل:</label>
                        <input
                          type="text"
                          required
                          value={application.companyName}
                          onChange={(e) => setApplication({ ...application, companyName: e.target.value })}
                          placeholder="مثال: متجر النخبة / معرض القمة / مركز صيانة..."
                          className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-purple-500 focus:outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-neutral-300 block mb-1">المجال العام للنشاط:</label>
                        <select
                          value={application.brand}
                          onChange={(e) => setApplication({ ...application, brand: e.target.value })}
                          className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-purple-500 focus:outline-hidden"
                        >
                          <option value="automotive">السيارات والمركبات</option>
                          <option value="electronics">الإلكترونيات والاتصالات</option>
                          <option value="parts_gear">التجهيزات والقطع والإكسسوارات</option>
                          <option value="retail_stores">المتاجر والمنتجات المتنوعة</option>
                          <option value="services_biz">الخدمات والأعمال والمشاريع</option>
                          <option value="creative_media">المحتوى والإبداع والفعاليات</option>
                          <option value="custom">مجال مخصص (اكتب نشاطك بحرية)</option>
                          <option value="all">نشاط متعدد المجالات</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="text-xs font-bold text-neutral-300 block mb-1">
                          {application.brand === 'custom'
                            ? 'اكتب اسم مجالك أو نشاطك المخصص (مطلوب):'
                            : 'تخصيص إضافي لاسم المجال أو النشاط (اختياري):'}
                        </label>
                        <input
                          type="text"
                          value={application.customSector}
                          onChange={(e) => setApplication({ ...application, customSector: e.target.value })}
                          placeholder="مثال: عقارات، عطور وبخور، مطاعم وكافيهات، برمجة وتصميم، قطع غيار..."
                          className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-amber-500 focus:outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-neutral-300 block mb-1">اسم مسؤول التواصل:</label>
                        <input
                          type="text"
                          required
                          value={application.contactPerson}
                          onChange={(e) => setApplication({ ...application, contactPerson: e.target.value })}
                          placeholder="الاسم الكامل لصاحب النشاط أو المسؤول..."
                          className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-purple-500 focus:outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-neutral-300 block mb-1">البريد الإلكتروني للعمل:</label>
                        <input
                          type="email"
                          required
                          value={application.email}
                          onChange={(e) => setApplication({ ...application, email: e.target.value })}
                          placeholder="contact@your-business.com"
                          className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-purple-500 focus:outline-hidden font-mono"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-neutral-300 block mb-1">رقم الهاتف / واتساب المباشر:</label>
                        <input
                          type="tel"
                          required
                          value={application.phone}
                          onChange={(e) => setApplication({ ...application, phone: e.target.value })}
                          placeholder="730344734 أو رقم النشاط"
                          className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-purple-500 focus:outline-hidden font-mono"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-neutral-300 block mb-1">باقة الاشتراك المناسبة:</label>
                        <select
                          value={application.tier}
                          onChange={(e) => setApplication({ ...application, tier: e.target.value as any })}
                          className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-purple-500 focus:outline-hidden font-bold"
                        >
                          <option value="starter">باقة الظهور الأساسي للأنشطة والمتاجر</option>
                          <option value="growth">باقة التوسع والترويج التجاري</option>
                          <option value="featured">باقة الظهور المميز المفتوحة في ساري X</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-neutral-300 block mb-1">المنتجات، الخدمات، أو العروض المراد نشرها:</label>
                      <input
                        type="text"
                        value={application.proposedVehicles}
                        onChange={(e) => setApplication({ ...application, proposedVehicles: e.target.value })}
                        placeholder="مثال: سيارات، أجهزة إلكترونية، منتجات متجر، خدمات صيانة أو تسويق..."
                        className="w-full bg-neutral-950 text-white text-xs rounded-xl px-3 py-2 border border-neutral-800 focus:border-purple-500 focus:outline-hidden"
                      />
                    </div>

                    <label className="flex items-start gap-2 text-[11px] text-neutral-300 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={agreedPortalNotice}
                        onChange={(e) => setAgreedPortalNotice(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        أقرّ باستقلالية نشاطي التجاري وتحمّل كامل المسؤولية عن عروضي ومحتواي في مجالي، وأن ساري X منصة عرض وتواصل مستقلة.
                      </span>
                    </label>

                    <div>
                      <a
                        href="https://sarix-dev.github.io/sari-x/privacy.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-cyan-400 hover:text-cyan-300 underline py-0.5"
                      >
                        <span>الاطلاع على ضوابط الإعلانات وسياسة الخصوصية</span>
                        <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" />
                      </a>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3 rounded-xl bg-linear-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-black text-xs shadow-lg transition-transform active:scale-98 cursor-pointer"
                    >
                      تأكيد وإرسال الاشتراك في السوق المفتوح
                    </button>
                  </form>
                )}

                {savedSubscriptions.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-black text-amber-300">
                        المشتركون والأنشطة المعتمدة ({savedSubscriptions.length}):
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('contact')}
                        className="text-[10px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                      >
                        عرض الدليل والإدارة ←
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {savedSubscriptions.slice(0, 6).map((sub) => (
                        <div
                          key={sub.id}
                          onClick={() => setActiveSubscriber(sub)}
                          className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-cyan-500/50 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1 min-w-0">
                              <span className="font-bold text-white text-xs truncate">{sub.companyName}</span>
                              {getStoreGps(sub.companyName) && (
                                <SariFieldVerifiedBadge compact gps={getStoreGps(sub.companyName)} />
                              )}
                            </div>
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                                sub.subscriptionStatus === 'نشط'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : sub.subscriptionStatus === 'قارب على الانتهاء'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {sub.subscriptionStatus}
                            </span>
                          </div>
                          <p className="text-[10px] text-cyan-300 truncate">{sub.sectorLabel}</p>
                          <p className="text-[10px] text-neutral-400 truncate">{sub.proposedOffers}</p>
                          <div className="flex items-center justify-between text-[9px] text-neutral-500 pt-0.5">
                            <span>{sub.trustBadge}</span>
                            <span className="text-cyan-400 font-bold">فتح الصفحة ↗</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 2: نافذة العروض والأنشطة في السوق المفتوح                         */}
          {/* ===================================================================== */}
          {activeTab === 'showcase' && (
            <div className="space-y-4">
              {/* Open Showcase Banner */}
              <div className="p-3.5 rounded-2xl bg-linear-to-r from-cyan-950/80 via-neutral-900 to-cyan-950/80 border border-cyan-500/60 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-cyan-950 border border-cyan-400 text-cyan-400 flex items-center justify-center text-sm shadow-md shrink-0">
                    <i className="fa-solid fa-store" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-white flex items-center gap-1.5">
                      <span>نافذة العروض والأنشطة المستقلة</span>
                      <span className="text-[9px] bg-cyan-900 text-cyan-300 px-1.5 py-0.2 rounded font-mono">
                        Open Market Hub
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-300 mt-0.5">
                      استعرض وأضف عروض المعارض والمتاجر والإلكترونيات والخدمات المستقلة داخل ساري X.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsAddCarModalOpen(true)}
                  className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs flex items-center gap-1.5 shrink-0 shadow-md cursor-pointer"
                >
                  <i className="fa-solid fa-plus text-xs" />
                  <span>إضافة عرض في السوق</span>
                </button>
              </div>

              {/* Instant Search & Sector Filter Bar */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-900/90 border border-neutral-800 focus-within:border-cyan-500 transition-colors">
                  <i className="fa-solid fa-magnifying-glass text-neutral-400 text-xs" />
                  <input
                    type="text"
                    value={showcaseSearchQuery}
                    onChange={(e) => setShowcaseSearchQuery(e.target.value)}
                    placeholder="بحث سريع في العروض حسب الفئة، النشاط، المواصفات، أو المدينة..."
                    className="w-full bg-transparent text-xs text-white placeholder-neutral-500 focus:outline-hidden"
                  />
                  {showcaseSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setShowcaseSearchQuery('')}
                      className="text-neutral-400 hover:text-white text-xs cursor-pointer px-1"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1.5 pt-0.5">
                  {[
                    { id: 'all', label: `جميع المجالات (${vehicles.length})`, icon: 'fa-globe', activeBg: 'bg-white text-black border-white shadow-white/20' },
                    { id: 'automotive', label: 'السيارات والمركبات', icon: 'fa-car', activeBg: 'bg-cyan-500 text-black border-cyan-400 shadow-cyan-500/30' },
                    { id: 'electronics', label: 'الإلكترونيات والاتصالات', icon: 'fa-microchip', activeBg: 'bg-sky-500 text-black border-sky-400 shadow-sky-500/30' },
                    { id: 'parts_gear', label: 'التجهيزات والقطع', icon: 'fa-screwdriver-wrench', activeBg: 'bg-indigo-600 text-white border-indigo-400 shadow-indigo-500/30' },
                    { id: 'retail_stores', label: 'المتاجر والمنتجات', icon: 'fa-bag-shopping', activeBg: 'bg-pink-600 text-white border-pink-400 shadow-pink-500/30' },
                    { id: 'services_biz', label: 'الخدمات والأعمال', icon: 'fa-briefcase', activeBg: 'bg-emerald-500 text-black border-emerald-400 shadow-emerald-500/30' },
                    { id: 'custom', label: 'مجالات مخصصة', icon: 'fa-pen-nib', activeBg: 'bg-amber-500 text-black border-amber-400 shadow-amber-500/30' },
                    ...customSectorLabels.map((customLabel) => ({
                      id: customLabel,
                      label: customLabel,
                      icon: 'fa-tag',
                      activeBg: 'bg-amber-400 text-black border-amber-300 shadow-amber-500/30',
                    })),
                  ].map((item) => {
                    const isSelected = brandFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setBrandFilter(item.id);
                          audioService.playClickSound();
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black border transition-all cursor-pointer shrink-0 flex items-center gap-2 shadow-md ${
                          isSelected
                            ? `${item.activeBg} scale-[1.03]`
                            : 'bg-neutral-900/90 text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white'
                        }`}
                      >
                        <i className={`fa-solid ${item.icon} text-xs`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Offers Grid */}
              {filteredVehicles.length === 0 ? (
                <div className="p-8 rounded-2xl bg-neutral-900/60 border border-neutral-800 text-center space-y-2">
                  <i className="fa-solid fa-magnifying-glass text-2xl text-neutral-600" />
                  <p className="text-xs font-bold text-neutral-300">لا توجد عروض مطابقة لبحثك الحالي</p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowcaseSearchQuery('');
                      setBrandFilter('all');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-xs font-bold cursor-pointer"
                  >
                    عرض جميع المجالات
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredVehicles.map((car) => (
                    <div
                      key={car.id}
                      className="p-3.5 rounded-2xl bg-neutral-900/80 border border-neutral-800 hover:border-cyan-500/50 transition-all flex flex-col justify-between group shadow-xl"
                    >
                      <div>
                        {/* Image & Featured Badge */}
                        <div className="relative aspect-16/9 rounded-xl overflow-hidden mb-3 border border-neutral-800">
                          <img
                            src={car.image}
                            alt={car.model}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500"
                          />
                          <span className="absolute top-2 right-2 bg-black/80 backdrop-blur-md px-2 py-0.5 rounded-md text-[10px] font-bold text-amber-300 border border-amber-500/40">
                            {car.featuredBadge}
                          </span>
                          <span className="absolute bottom-2 right-2 bg-black/80 px-2 py-0.5 rounded-md text-[10px] font-mono text-cyan-300">
                            {car.brandNameArabic}
                          </span>
                        </div>

                        {/* Title & Independent Entity */}
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-black text-white">{car.model}</h4>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] text-neutral-400 truncate">{car.dealerName}</span>
                              {(car.gpsVerification || getStoreGps(car.dealerName)) && (
                                <SariFieldVerifiedBadge
                                  compact
                                  gps={car.gpsVerification || getStoreGps(car.dealerName)}
                                />
                              )}
                            </div>
                          </div>
                          <div className="text-left font-mono shrink-0">
                            <span className="text-sm font-black text-cyan-400">
                              {car.priceSAR.toLocaleString()}
                            </span>
                            <span className="text-[9px] text-neutral-500 block">ريال سعودي</span>
                          </div>
                        </div>

                        {/* Specs Badges */}
                        <div className="grid grid-cols-2 gap-1.5 my-2.5 text-[10px]">
                          <div className="p-1.5 rounded-lg bg-neutral-950/80 border border-neutral-800/80">
                            <span className="text-neutral-500 block">المواصفات:</span>
                            <span className="font-bold text-neutral-200 truncate block">{car.engine}</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-neutral-950/80 border border-neutral-800/80">
                            <span className="text-neutral-500 block">القدرة / الميزة:</span>
                            <span className="font-bold text-amber-300 truncate block">{car.horsepower} ({car.acceleration})</span>
                          </div>
                        </div>
                      </div>

                      {/* Actions: Download Spec, Unified Subscriber Page, Direct Contact */}
                      <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadBrochure(car)}
                          className="flex-1 py-2 px-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-bold text-cyan-300 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          title="تنزيل بطاقة المواصفات"
                        >
                          <i className="fa-solid fa-file-arrow-down text-xs text-cyan-400" />
                          <span>بطاقة المواصفات</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenOfferSubscriber(car)}
                          className="py-2 px-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                          title="عرض صفحة المشترك الموحّدة"
                        >
                          <i className="fa-solid fa-id-card text-amber-400 text-[10px]" />
                          <span>صفحة النشاط</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            audioService.playClickSound();
                            handleOpenOfferSubscriber(car);
                            showToast(`تم فتح قناة التواصل المباشر مع (${car.dealerName.split('—')[0].trim()})`);
                          }}
                          className="py-2 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-[11px] flex items-center gap-1 cursor-pointer transition-transform active:scale-95 shadow-sm"
                        >
                          <i className="fa-solid fa-comments text-[10px]" />
                          <span>تواصل مباشر</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 4: بيانات التواصل المباشر (Direct Sponsor Contact & Support)      */}
          {/* ===================================================================== */}
          {activeTab === 'contact' && (
            <div className="space-y-4">
              {/* Gold Official Anchor Contact Card */}
              <div className="p-5 rounded-3xl bg-linear-to-br from-neutral-900 via-neutral-950 to-neutral-900 border-2 border-amber-500/70 shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-44 h-44 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

                <div className="flex items-center justify-between pb-3.5 border-b border-neutral-800 mb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src="/assets/aistudio/1795362299344_f7d49d07.jpg"
                      alt="ساري العتيبي"
                      className="w-12 h-12 rounded-full object-cover object-center bg-neutral-950 border-2 border-amber-400 shadow-lg"
                    />
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5">
                        <span>ساري العتيبي</span>
                        <i className="fa-solid fa-circle-check text-cyan-400 text-xs" />
                        <span className="text-[10px] bg-amber-950 text-amber-300 font-bold px-2 py-0.5 rounded-full border border-amber-700">
                          المؤسس والمدير التنفيذي
                        </span>
                      </h3>
                      <p className="text-xs text-neutral-400">
                        منسق بوابة اشتراكات السوق المفتوحة لجميع المجالات والأنشطة في ساري X
                      </p>
                    </div>
                  </div>
                  <SariXBrandEmblem size={32} glow={true} glowColor="cyan" />
                </div>

                {/* Direct Verified Contact Channels */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {/* Email Card */}
                  <div className="p-3.5 rounded-2xl bg-neutral-950/80 border border-neutral-800 flex flex-col justify-between">
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="w-8 h-8 rounded-xl bg-cyan-950 text-cyan-400 flex items-center justify-center text-xs">
                        <i className="fa-solid fa-envelope" />
                      </div>
                      <div>
                        <span className="text-[10px] text-neutral-400 block font-bold">البريد الإلكتروني المباشر:</span>
                        <span className="text-xs font-black text-white font-mono">bdalkrymsary165@gmail.com</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-neutral-800/80">
                      <a
                        href="mailto:bdalkrymsary165@gmail.com?subject=طلب اشتراك وترويج في بوابة السوق المفتوحة - ساري X"
                        className="flex-1 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-center font-black text-[11px] transition-colors cursor-pointer"
                      >
                        إرسال إيميل مباشر ✉️
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText('bdalkrymsary165@gmail.com');
                          showToast('تم نسخ البريد الإلكتروني إلى الحافظة!');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white text-xs border border-neutral-700 cursor-pointer"
                        title="نسخ البريد"
                      >
                        <i className="fa-solid fa-copy" />
                      </button>
                    </div>
                  </div>

                  {/* Phone / WhatsApp Card */}
                  <div className="p-3.5 rounded-2xl bg-neutral-950/80 border border-neutral-800 flex flex-col justify-between">
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="w-8 h-8 rounded-xl bg-emerald-950 text-emerald-400 flex items-center justify-center text-xs">
                        <i className="fa-brands fa-whatsapp text-sm" />
                      </div>
                      <div>
                        <span className="text-[10px] text-neutral-400 block font-bold">رقم التواصل المباشر / واتساب:</span>
                        <span className="text-xs font-black text-emerald-400 font-mono tracking-wider">730344734</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-neutral-800/80">
                      <a
                        href="https://wa.me/730344734"
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-center font-black text-[11px] transition-colors cursor-pointer"
                      >
                        محادثة واتساب فورية 💬
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText('730344734');
                          showToast('تم نسخ رقم الواتساب إلى الحافظة!');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white text-xs border border-neutral-700 cursor-pointer"
                        title="نسخ الرقم"
                      >
                        <i className="fa-solid fa-copy" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Open Market Scope Summary */}
                <div className="p-3.5 rounded-2xl bg-neutral-950/60 border border-neutral-800 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <i className="fa-solid fa-circle-info text-amber-400" />
                      <span>مزايا الاشتراك في بوابة السوق المفتوحة — ساري X:</span>
                    </div>
                    {onOpenLiveStream && (
                      <button
                        type="button"
                        onClick={() => {
                          handleModalClose();
                          onOpenLiveStream();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <i className="fa-solid fa-tower-broadcast text-red-500 animate-pulse" />
                        <span>البث المباشر</span>
                      </button>
                    )}
                  </div>
                  <ul className="space-y-1 text-neutral-300 text-[11px] list-disc list-inside leading-relaxed pr-1">
                    <li>الاشتراك متاح لجميع المجالات: المتاجر، المعارض، الإلكترونيات، الخدمات، وصنّاع المحتوى.</li>
                    <li>صفحة عرض موحّدة لكل مشترك تحتوي على نبذة النشاط، شارة الاعتماد، أبرز العروض، وزر التواصل المباشر.</li>
                    <li>إدارة داخلية لحالات الاشتراك (نشط، قارب على الانتهاء، معلّق) ورمز بوابة قابل للتحكم.</li>
                    <li>رقابة تلقائية على العناوين العامة لحماية المنصة واستقلالية المشتركين.</li>
                  </ul>
                </div>
              </div>

              {/* Subscriber Directory & Internal Badge/Subscription Management */}
              <div className="p-4 rounded-3xl bg-neutral-900/75 border border-neutral-800 space-y-3 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-800">
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                      <i className="fa-solid fa-users-gear text-cyan-400" />
                      <span>دليل المشتركين وإدارة الاشتراكات والشارات</span>
                    </h4>
                    <p className="text-[10px] text-neutral-400">
                      تصفّح الصفحات الموحدة للمشتركين أو تحكّم في حالة الاشتراك ورمز البوابة والشارة
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenAdvertiseMerchant && (
                      <button
                        type="button"
                        onClick={() => onOpenAdvertiseMerchant('orders_admin')}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors"
                      >
                        طلبات الإعلانات والتفعيل
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsAdminSubMode((prev) => !prev)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-black border cursor-pointer transition-all ${
                        isAdminSubMode
                          ? 'bg-amber-500 text-black border-amber-400'
                          : 'bg-neutral-950 text-amber-300 border-amber-500/40 hover:border-amber-400'
                      }`}
                    >
                      <i className="fa-solid fa-sliders ml-1" />
                      <span>{isAdminSubMode ? 'إنهاء وضع الإدارة' : 'إدارة الاشتراكات والشارات'}</span>
                    </button>
                  </div>
                </div>

                {/* Fast Search & Sector Filter for Directory */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2 flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 focus-within:border-cyan-500">
                    <i className="fa-solid fa-magnifying-glass text-neutral-400 text-xs" />
                    <input
                      type="text"
                      value={directorySearchQuery}
                      onChange={(e) => setDirectorySearchQuery(e.target.value)}
                      placeholder="ابحث باسم المشترك، المجال، العروض، أو رمز البوابة..."
                      className="w-full bg-transparent text-xs text-white placeholder-neutral-500 focus:outline-hidden"
                    />
                  </div>
                  <select
                    value={directorySectorFilter}
                    onChange={(e) => setDirectorySectorFilter(e.target.value as 'all' | OpenMarketSectorId)}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white font-bold"
                  >
                    <option value="all">جميع المجالات ({savedSubscriptions.length})</option>
                    <option value="automotive">السيارات والمركبات</option>
                    <option value="electronics">الإلكترونيات والاتصالات</option>
                    <option value="parts_gear">التجهيزات والقطع</option>
                    <option value="retail_stores">المتاجر والمنتجات</option>
                    <option value="services_biz">الخدمات والأعمال</option>
                    <option value="custom">مجالات مخصصة</option>
                  </select>
                </div>

                {/* Subscriber List */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {filteredSubscribers.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-3 rounded-2xl bg-neutral-950/90 border border-neutral-800 hover:border-cyan-500/40 transition-all space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h5 className="text-xs font-black text-white">{sub.companyName}</h5>
                            {getStoreGps(sub.companyName) && (
                              <SariFieldVerifiedBadge compact gps={getStoreGps(sub.companyName)} />
                            )}
                          </div>
                          <span className="text-[10px] text-cyan-300 font-bold block">{sub.sectorLabel}</span>
                        </div>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold border shrink-0 ${
                            sub.subscriptionStatus === 'نشط'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : sub.subscriptionStatus === 'قارب على الانتهاء'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {sub.subscriptionStatus}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="bg-emerald-950/70 text-emerald-300 border border-emerald-700/50 px-2 py-0.5 rounded-full">
                          {sub.trustBadge}
                        </span>
                        <span className="bg-neutral-900 text-amber-300 border border-neutral-700 px-2 py-0.5 rounded-full font-mono">
                          رمز البوابة: {sub.gateCode}
                        </span>
                      </div>

                      <p className="text-[11px] text-neutral-400 line-clamp-2">{sub.bio}</p>

                      {isAdminSubMode && (
                        <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2">
                          <div className="flex items-center justify-between gap-1 text-[10px]">
                            <span className="text-neutral-400 font-bold">الحالة:</span>
                            <div className="flex items-center gap-1">
                              {(['نشط', 'قارب على الانتهاء', 'معلّق'] as SubscriptionStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => handleUpdateSubscriberStatus(sub.id, st)}
                                  className={`px-2 py-0.5 rounded-md font-bold cursor-pointer border ${
                                    sub.subscriptionStatus === st
                                      ? 'bg-cyan-500 text-black border-cyan-400'
                                      : 'bg-neutral-950 text-neutral-300 border-neutral-700'
                                  }`}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>
                          </div>

                          {editingSubId === sub.id ? (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={adminGateCodeInput}
                                onChange={(e) => setAdminGateCodeInput(e.target.value)}
                                placeholder={`رمز البوابة (${sub.gateCode})`}
                                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-[11px] text-white font-mono"
                              />
                              <input
                                type="text"
                                value={adminBadgeInput}
                                onChange={(e) => setAdminBadgeInput(e.target.value)}
                                placeholder={sub.trustBadge}
                                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-[11px] text-white"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleSaveAdminSubscriberMeta(sub.id)}
                                  className="flex-1 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  حفظ مع الفحص ✓
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSubId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-neutral-800 text-neutral-300 text-[10px] cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubId(sub.id);
                                setAdminGateCodeInput(sub.gateCode);
                                setAdminBadgeInput(sub.trustBadge);
                              }}
                              className="w-full py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-amber-300 text-[10px] font-bold cursor-pointer"
                            >
                              تعديل رمز البوابة أو شارة الاعتماد ✏️
                            </button>
                          )}
                        </div>
                      )}

                      <div className="pt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveSubscriber(sub)}
                          className="flex-1 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-[11px] cursor-pointer"
                        >
                          عرض الصفحة الموحّدة ↗
                        </button>
                        <a
                          href={`https://wa.me/${sub.phone.replace(/[^0-9]/g, '') || '730344734'}`}
                          target="_blank"
                          rel="noreferrer"
                          className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                        >
                          تواصل 💬
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 5: بوابات السوق المفتوحة والالتزام                                */}
          {/* ===================================================================== */}
          {activeTab === 'restricted_gates' && (
            <div className="py-1 space-y-3">
              <div className="max-w-xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-1 bg-zinc-900 p-1.5 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setGateSuiteMode('zero_ban')}
                  className={`py-2 px-1.5 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                    gateSuiteMode === 'zero_ban'
                      ? 'bg-emerald-500 text-black'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  درع الحماية والرقابة
                </button>
                <button
                  type="button"
                  onClick={() => setGateSuiteMode('safe_partners')}
                  className={`py-2 px-1.5 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                    gateSuiteMode === 'safe_partners'
                      ? 'bg-amber-500 text-black'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  اشتراك وبوابات السوق
                </button>
                <button
                  type="button"
                  onClick={() => setGateSuiteMode('compliant_five')}
                  className={`py-2 px-1.5 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                    gateSuiteMode === 'compliant_five'
                      ? 'bg-amber-500 text-black'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  بوابات القطاعات الموثّقة
                </button>
                <button
                  type="button"
                  onClick={() => setGateSuiteMode('quick_two')}
                  className={`py-2 px-1.5 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                    gateSuiteMode === 'quick_two'
                      ? 'bg-amber-500 text-black'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  بوابات سريعة (1-2)
                </button>
              </div>

              {gateSuiteMode === 'zero_ban' ? (
                <SariZeroBanEngine initialMode="publish" onNotify={showToast} />
              ) : gateSuiteMode === 'safe_partners' ? (
                <SariSafePartnershipAndGates initialTab="apply" showOwnerReview={false} onNotify={showToast} />
              ) : gateSuiteMode === 'compliant_five' ? (
                <SariCompliantAutoGates showOwnerControls={true} onNotify={showToast} />
              ) : (
                <SariRestrictedGateManager showOwnerControls={true} onNotify={showToast} />
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 bg-neutral-950 border-t border-neutral-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span>تنسيق اشتراكات السوق المفتوحة:</span>
            <a
              href="mailto:bdalkrymsary165@gmail.com?subject=تواصل اشتراك السوق المفتوحة - بوابة ساري X"
              className="text-white hover:text-cyan-400 font-mono font-bold transition-colors"
            >
              bdalkrymsary165@gmail.com
            </a>
            <span>•</span>
            <a
              href="https://wa.me/730344734"
              target="_blank"
              rel="noreferrer"
              className="text-emerald-400 hover:text-emerald-300 font-mono font-bold flex items-center gap-1 transition-colors"
            >
              <i className="fa-brands fa-whatsapp" />
              <span>واتساب: 730344734</span>
            </a>
          </div>
          <button
            onClick={handleModalClose}
            className="px-4 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-bold cursor-pointer"
          >
            إغلاق البوابة
          </button>
        </div>
      </div>

      {/* Modal for adding any open-market offer with GPS Field Verification */}
      <SariMerchantOfferModal
        isOpen={isAddCarModalOpen}
        onClose={() => setIsAddCarModalOpen(false)}
        onPublished={handleMerchantOfferPublished}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Unified Subscriber Display Page Modal */}
      {activeSubscriber && (
        <div className="fixed inset-0 z-80 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 animate-in fade-in">
          <div className="w-full max-w-2xl max-h-[88vh] bg-neutral-950 border border-cyan-500/50 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-right">
            {/* Storefront Header */}
            <div className="p-4 bg-linear-to-r from-neutral-900 via-cyan-950/30 to-neutral-900 border-b border-neutral-800 flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-neutral-950 border border-cyan-500/40 flex items-center justify-center shrink-0">
                  <SariXBrandEmblem size={26} glow={true} glowColor="cyan" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm sm:text-base font-black text-white">
                      {activeSubscriber.companyName}
                    </h3>
                    {getStoreGps(activeSubscriber.companyName) && (
                      <SariFieldVerifiedBadge gps={getStoreGps(activeSubscriber.companyName)} />
                    )}
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                        activeSubscriber.subscriptionStatus === 'نشط'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : activeSubscriber.subscriptionStatus === 'قارب على الانتهاء'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {activeSubscriber.subscriptionStatus}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="bg-cyan-950 text-cyan-300 border border-cyan-800 px-2 py-0.5 rounded-full font-bold">
                      {activeSubscriber.sectorLabel}
                    </span>
                    <span className="bg-emerald-950/70 text-emerald-300 border border-emerald-700/60 px-2 py-0.5 rounded-full">
                      {activeSubscriber.trustBadge}
                    </span>
                    <span className="bg-neutral-900 text-amber-300 border border-neutral-700 px-2 py-0.5 rounded-full font-mono">
                      رمز البوابة: {activeSubscriber.gateCode}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveSubscriber(null)}
                className="w-8 h-8 rounded-full bg-neutral-900 border border-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            {/* Storefront Body */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
              {/* Business Bio */}
              <div className="p-3.5 rounded-2xl bg-neutral-900/75 border border-neutral-800 space-y-1.5">
                <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <i className="fa-solid fa-circle-info" />
                  <span>نبذة النشاط والتعريف</span>
                </span>
                <p className="text-xs text-neutral-200 leading-relaxed">{activeSubscriber.bio}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-neutral-400">
                  <span>
                    <i className="fa-solid fa-location-dot text-cyan-400 ml-1" />
                    {activeSubscriber.location}
                  </span>
                  <span>
                    <i className="fa-solid fa-layer-group text-purple-400 ml-1" />
                    {activeSubscriber.tierLabel}
                  </span>
                </div>
              </div>

              {/* Featured Offers for Subscriber */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white flex items-center gap-1.5">
                    <i className="fa-solid fa-tags text-cyan-400" />
                    <span>أبرز العروض والخدمات المرتبطة</span>
                  </span>
                  <span className="text-[10px] text-neutral-400">{activeSubscriber.sectorLabel}</span>
                </div>

                {(() => {
                  const subscriberOffers = vehicles.filter(
                    (v) =>
                      v.subscriberId === activeSubscriber.id ||
                      v.dealerName.includes(activeSubscriber.companyName) ||
                      v.marketSector === activeSubscriber.sectorId
                  );
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {subscriberOffers.slice(0, 4).map((offer) => (
                        <div
                          key={offer.id}
                          className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-black text-white">{offer.model}</span>
                            <span className="text-xs font-black text-cyan-400 font-mono shrink-0">
                              {offer.priceSAR.toLocaleString()} ر.س
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-400">{offer.engine}</p>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px] text-amber-300">{offer.featuredBadge}</span>
                            <button
                              type="button"
                              onClick={() => handleDownloadBrochure(offer)}
                              className="text-[10px] text-cyan-300 hover:text-white font-bold cursor-pointer"
                            >
                              بطاقة المواصفات 📥
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {activeSubscriber.proposedOffers && (
                  <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-300">
                    <strong className="text-amber-300">ملخص المنتجات/الخدمات المسجلة: </strong>
                    {activeSubscriber.proposedOffers}
                  </div>
                )}
              </div>

              {/* Direct Contact Actions */}
              <div className="p-3.5 rounded-2xl bg-emerald-950/25 border border-emerald-500/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-300">
                    التواصل المباشر مع {activeSubscriber.companyName}
                  </span>
                  <span className="text-[10px] text-neutral-400">{activeSubscriber.contactPerson}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <a
                    href={`https://wa.me/${activeSubscriber.phone.replace(/[^0-9]/g, '') || '730344734'}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs text-center flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i className="fa-brands fa-whatsapp" />
                    <span>تواصل مباشر واتساب</span>
                  </a>
                  <a
                    href={`mailto:${activeSubscriber.email}?subject=استفسار عرض عبر ساري X - ${activeSubscriber.companyName}`}
                    className="py-2 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs text-center flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i className="fa-solid fa-envelope" />
                    <span>إرسال بريد إلكتروني</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeSubscriber.phone);
                      showToast(`تم نسخ رقم التواصل (${activeSubscriber.phone}) ✓`);
                    }}
                    className="py-2 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i className="fa-solid fa-phone text-amber-400" />
                    <span>نسخ الرقم ({activeSubscriber.phone})</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
