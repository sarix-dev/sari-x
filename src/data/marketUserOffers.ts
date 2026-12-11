import { GpsStoreVerification, ProductCategory, ProductItem } from '../types.ts';

export const PUBLISHED_MARKET_OFFERS_KEY = 'sari_x_published_market_offers_v1';
export const STORE_GPS_REGISTRY_KEY = 'sari_x_store_gps_registry_v1';
export const SARI_MARKET_OFFERS_UPDATED_EVENT = 'sari_market_offers_updated';

export type MerchantOfferSectorId =
  | 'automotive'
  | 'realestate'
  | 'electronics'
  | 'medical'
  | 'parts_gear'
  | 'retail_stores'
  | 'services_biz'
  | 'creative_media'
  | 'custom';

export const SECTOR_TO_PRODUCT_CATEGORY: Record<
  MerchantOfferSectorId,
  { category: ProductCategory; label: string; image: string }
> = {
  automotive: {
    category: 'cars',
    label: 'السيارات والمركبات',
    image: '/src/assets/images/modern_neutral_suv_1797015458219.jpg',
  },
  realestate: {
    category: 'realestate',
    label: 'العقارات',
    image: '/src/assets/images/realestate_villa_house_1797015459833.jpg',
  },
  electronics: {
    category: 'electronics',
    label: 'الإلكترونيات وتقنية',
    image: '/src/assets/images/clean_tech_smartphone_1795292280893.jpg',
  },
  medical: {
    category: 'medical',
    label: 'أجهزة طبية',
    image: '/src/assets/images/medical_bp_monitor_1796819536493.jpg',
  },
  parts_gear: {
    category: 'parts',
    label: 'قطع وإكسسوارات',
    image: '/src/assets/images/clean_forged_wheel_exhaust_1795292280600.jpg',
  },
  retail_stores: {
    category: 'fashion',
    label: 'أزياء وعطور',
    image: '/src/assets/images/clean_oud_perfume_1795292281468.jpg',
  },
  services_biz: {
    category: 'services',
    label: 'خدمات ومعدات',
    image: '/src/assets/images/clean_media_studio_1795292281651.jpg',
  },
  creative_media: {
    category: 'services',
    label: 'خدمات ومعدات',
    image: '/src/assets/images/clean_media_studio_1795292281651.jpg',
  },
  custom: {
    category: 'lifestyle',
    label: 'سلع تجارية عامة',
    image: '/src/assets/images/clean_solar_appliance_1795292280820.jpg',
  },
};

export function normalizeStoreLookupKey(storeName: string): string {
  return storeName.split('—')[0].trim().toLowerCase();
}

export function isStoreFieldVerified(seller: {
  fieldVerified?: boolean;
  gpsVerification?: GpsStoreVerification;
}): boolean {
  return Boolean(
    seller.fieldVerified &&
      seller.gpsVerification &&
      Number.isFinite(seller.gpsVerification.lat) &&
      Number.isFinite(seller.gpsVerification.lng)
  );
}

export function readVerifiedStoreLocations(): Record<string, GpsStoreVerification> {
  try {
    const raw = localStorage.getItem(STORE_GPS_REGISTRY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, GpsStoreVerification>;
  } catch {
    return {};
  }
}

export function saveVerifiedStoreLocation(
  storeName: string,
  gps: GpsStoreVerification
): Record<string, GpsStoreVerification> {
  const key = normalizeStoreLookupKey(storeName);
  const current = readVerifiedStoreLocations();
  const next = key ? { ...current, [key]: gps } : current;
  try {
    localStorage.setItem(STORE_GPS_REGISTRY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SARI_MARKET_OFFERS_UPDATED_EVENT));
  }
  return next;
}

export function readPublishedMarketOffers(): ProductItem[] {
  try {
    const raw = localStorage.getItem(PUBLISHED_MARKET_OFFERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ProductItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string' && item.seller)
    );
  } catch {
    return [];
  }
}

export function savePublishedMarketOffer(offer: ProductItem): ProductItem[] {
  const existing = readPublishedMarketOffers();
  const next = [offer, ...existing.filter((item) => item.id !== offer.id)];
  try {
    localStorage.setItem(PUBLISHED_MARKET_OFFERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  if (offer.seller.fieldVerified && offer.seller.gpsVerification) {
    saveVerifiedStoreLocation(offer.seller.name, offer.seller.gpsVerification);
  } else if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SARI_MARKET_OFFERS_UPDATED_EVENT));
  }
  return next;
}
