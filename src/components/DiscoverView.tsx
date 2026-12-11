import React, { useEffect, useMemo, useRef, useState } from 'react';
import { VideoPost, ProductItem, ProductCategory, RealEstateSubCategory, GpsStoreVerification } from '../types.ts';
import { formatCompactNumber } from '../data/initialVideos.ts';
import { MARKET_PRODUCTS } from '../data/marketProducts.ts';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { audioService } from '../services/audioService.ts';
import {
  SARI_PLATFORM_CATEGORIES,
  SariPlatformCategoryId,
  getCategoryMeta,
} from '../config/sariPlatformConfig.ts';
import { SariMarketPerformanceDashboard } from './SariMarketPerformanceDashboard.tsx';
import {
  SARI_MARKET_OFFERS_UPDATED_EVENT,
  isStoreFieldVerified,
  normalizeStoreLookupKey,
  readPublishedMarketOffers,
  readVerifiedStoreLocations,
  saveVerifiedStoreLocation,
} from '../data/marketUserOffers.ts';
import { SariFieldVerifiedBadge } from './SariFieldVerifiedBadge.tsx';
import { SariMerchantOfferModal } from './SariMerchantOfferModal.tsx';
import { SariFieldVerifiedMapModal } from './SariFieldVerifiedMapModal.tsx';

interface DiscoverViewProps {
  videos: VideoPost[];
  onSelectVideo: (id: string) => void;
  onOpenSearch?: () => void;
  onOpenSponsorsPortal?: (tab?: 'onboarding' | 'showcase' | 'contact') => void;
  onOpenAdvertiseMerchant?: (tab?: 'order' | 'orders_admin') => void;
}

interface MarketImageProps {
  src: string;
  alt: string;
  className?: string;
}

const MarketImage: React.FC<MarketImageProps> = ({ src, alt, className = '' }) => {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [src]);

  return (
    <div className="relative w-full h-full bg-neutral-900 overflow-hidden">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-br from-neutral-900 via-neutral-800/80 to-neutral-900 animate-pulse flex items-center justify-center"
        >
          <div className="w-7 h-7 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
        </div>
      )}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`${className} transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};

const MarketPulseBanner: React.FC<{
  activeCatLabel: string;
  totalCount: number;
  messages: string[];
}> = React.memo(({ activeCatLabel, totalCount, messages }) => {
  const [pulseIndex, setPulseIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setPulseIndex((prev) => (prev + 1) % 3);
    }, 3800);
    return () => clearInterval(interval);
  }, []);

  const headline = messages[pulseIndex % Math.max(1, messages.length)] || '';

  return (
    <div className="px-3">
      <div className="px-3 py-2 rounded-2xl bg-neutral-900/85 border border-cyan-500/30 shadow-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="font-black text-cyan-300 shrink-0">نبض السوق الفوري</span>
              <span className="text-neutral-600">·</span>
              <span className="text-amber-300 font-bold truncate">
                {activeCatLabel}
              </span>
            </div>
            <p className="text-[10px] text-neutral-300 truncate mt-0.5 transition-all">
              {headline}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-left">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-950/70 border border-cyan-500/30 text-[9px] font-black text-cyan-300 font-mono">
            {totalCount} عرض
          </span>
        </div>
      </div>
    </div>
  );
});

const ProductCardSkeleton: React.FC = () => (
  <div className="rounded-2xl bg-neutral-900/80 border border-neutral-800/80 overflow-hidden flex flex-col justify-between animate-pulse">
    <div className="relative aspect-4/3 bg-neutral-800/90">
      <div className="absolute top-2 right-2 w-16 h-4 rounded-md bg-neutral-700/80" />
      <div className="absolute top-2 left-2 w-14 h-4 rounded-md bg-neutral-700/70" />
    </div>
    <div className="p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="h-3.5 w-24 rounded-md bg-neutral-800" />
        <div className="h-3 w-8 rounded-md bg-neutral-800" />
      </div>
      <div className="space-y-1.5">
        <div className="h-3 w-full rounded bg-neutral-800" />
        <div className="h-3 w-3/4 rounded bg-neutral-800" />
      </div>
      <div className="h-2.5 w-2/3 rounded bg-neutral-800/80" />
      <div className="pt-1 flex items-center justify-between">
        <div className="h-4 w-20 rounded bg-neutral-700" />
      </div>
      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
        <div className="h-6 rounded-xl bg-neutral-800" />
        <div className="h-6 rounded-xl bg-cyan-900/50" />
      </div>
    </div>
  </div>
);

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  videos,
  onSelectVideo,
  onOpenSponsorsPortal,
  onOpenAdvertiseMerchant,
}) => {
  // Tabs: 'market' (جميع السلع والمنتجات التجارية) vs 'videos' (الفيديوهات والتحديات)
  const [activeTabMode, setActiveTabMode] = useState<'market' | 'videos'>('market');

  // Search, Filter & Sort state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('all');
  const [selectedRealEstateSub, setSelectedRealEstateSub] = useState<RealEstateSubCategory>('all');
  const [selectedCondition, setSelectedCondition] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'default' | 'rating' | 'newest' | 'price_asc'>('default');
  const [selectedVideoCategory, setSelectedVideoCategory] = useState<'all' | SariPlatformCategoryId>('all');

  // Smooth Skeleton state for fast navigation / rapid scroll protection
  const [isGridLoading, setIsGridLoading] = useState(false);
  const [isFastScrolling, setIsFastScrolling] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lastScrollTopRef = useRef(0);
  const lastScrollTimeRef = useRef(Date.now());
  const scrollIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gridTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Product Details Modal & Interactive Features
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [previewMode, setPreviewMode] = useState<'standard' | 'realistic'>('standard');
  const [previewTilt, setPreviewTilt] = useState(0);
  const [previewZoom, setPreviewZoom] = useState<1 | 1.25 | 1.5>(1);
  const [previewLighting, setPreviewLighting] = useState<'studio' | 'cyber' | 'dimensions'>('dimensions');
  const [isAdvisorOpen, setIsAdvisorOpen] = useState(false);
  const dragStartXRef = useRef<number | null>(null);

  // Store Trust Passport Popover Modal
  const [trustPassportProduct, setTrustPassportProduct] = useState<ProductItem | null>(null);

  // Cart state
  const [cartItems, setCartItems] = useState<{ product: ProductItem; quantity: number }[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Market New Offers Corner Bell state
  const [isOffersBellOpen, setIsOffersBellOpen] = useState(false);
  const [seenBellCategories, setSeenBellCategories] = useState<Record<string, boolean>>({});

  // Merchant-published offers & GPS store verification map synced via localStorage + custom event
  const [publishedOffers, setPublishedOffers] = useState<ProductItem[]>(() =>
    readPublishedMarketOffers()
  );
  const [verifiedStoreGpsMap, setVerifiedStoreGpsMap] = useState<
    Record<string, GpsStoreVerification>
  >(() => readVerifiedStoreLocations());
  const [onlyFieldVerified, setOnlyFieldVerified] = useState(false);
  const [isAddOfferModalOpen, setIsAddOfferModalOpen] = useState(false);
  const [isVerifiedMapOpen, setIsVerifiedMapOpen] = useState(false);
  const [mapFocusStoreName, setMapFocusStoreName] = useState<string | null>(null);

  const openVerifiedStoreMap = (storeName?: string | null) => {
    audioService.playClickSound();
    setMapFocusStoreName(storeName || null);
    setIsVerifiedMapOpen(true);
  };

  const categories = [
    { id: 'all', name: 'الكل', icon: 'fa-solid fa-border-all' },
    { id: 'cars', name: 'السيارات والمركبات', icon: 'fa-solid fa-car-side' },
    { id: 'realestate', name: 'العقارات', icon: 'fa-solid fa-building' },
    { id: 'electronics', name: 'الإلكترونيات وتقنية', icon: 'fa-solid fa-mobile-screen-button' },
    { id: 'medical', name: 'أجهزة طبية', icon: 'fa-solid fa-kit-medical' },
    { id: 'watches', name: 'ساعات ومجوهرات', icon: 'fa-solid fa-clock' },
    { id: 'fashion', name: 'أزياء وعطور', icon: 'fa-solid fa-shirt' },
    { id: 'parts', name: 'قطع وإكسسوارات', icon: 'fa-solid fa-gears' },
    { id: 'services', name: 'خدمات ومعدات', icon: 'fa-solid fa-wrench' },
    { id: 'appliances', name: 'أجهزة وطاقة', icon: 'fa-solid fa-solar-panel' },
    { id: 'lifestyle', name: 'سلع تجارية عامة', icon: 'fa-solid fa-bag-shopping' },
  ];

  const triggerGridTransition = (ms = 180) => {
    if (gridTransitionTimerRef.current) {
      clearTimeout(gridTransitionTimerRef.current);
    }
    setIsGridLoading(true);
    gridTransitionTimerRef.current = setTimeout(() => {
      setIsGridLoading(false);
    }, ms);
  };

  useEffect(() => {
    const syncOffers = () => {
      setPublishedOffers(readPublishedMarketOffers());
      setVerifiedStoreGpsMap(readVerifiedStoreLocations());
    };
    window.addEventListener(SARI_MARKET_OFFERS_UPDATED_EVENT, syncOffers);
    window.addEventListener('storage', syncOffers);

    return () => {
      window.removeEventListener(SARI_MARKET_OFFERS_UPDATED_EVENT, syncOffers);
      window.removeEventListener('storage', syncOffers);
      if (scrollIdleTimerRef.current) clearTimeout(scrollIdleTimerRef.current);
      if (gridTransitionTimerRef.current) clearTimeout(gridTransitionTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onHardwareBack = (e: Event) => {
      if (isVerifiedMapOpen) {
        e.preventDefault();
        setIsVerifiedMapOpen(false);
        return;
      }
      if (isAddOfferModalOpen) {
        e.preventDefault();
        setIsAddOfferModalOpen(false);
        return;
      }
      if (trustPassportProduct) {
        e.preventDefault();
        setTrustPassportProduct(null);
        return;
      }
      if (isAdvisorOpen) {
        e.preventDefault();
        setIsAdvisorOpen(false);
        return;
      }
      if (selectedProduct) {
        e.preventDefault();
        setSelectedProduct(null);
        return;
      }
      if (isCartOpen) {
        e.preventDefault();
        setIsCartOpen(false);
        return;
      }
      if (isOffersBellOpen) {
        e.preventDefault();
        setIsOffersBellOpen(false);
        return;
      }
      if (activeTabMode !== 'market') {
        e.preventDefault();
        setActiveTabMode('market');
      }
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [
    isVerifiedMapOpen,
    isAddOfferModalOpen,
    trustPassportProduct,
    isAdvisorOpen,
    selectedProduct,
    isCartOpen,
    isOffersBellOpen,
    activeTabMode,
  ]);

  const handleFeedScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const now = Date.now();
    const dt = Math.max(16, now - lastScrollTimeRef.current);
    const dy = Math.abs(el.scrollTop - lastScrollTopRef.current);
    const velocity = dy / dt; // px per ms

    lastScrollTopRef.current = el.scrollTop;
    lastScrollTimeRef.current = now;

    if (velocity > 2.4) {
      setIsFastScrolling(true);
      if (scrollIdleTimerRef.current) clearTimeout(scrollIdleTimerRef.current);
      scrollIdleTimerRef.current = setTimeout(() => {
        setIsFastScrolling(false);
      }, 150);
    }
  };

  const openProductModal = (prod: ProductItem) => {
    setSelectedProduct(prod);
    setPreviewMode('standard');
    setPreviewTilt(0);
    setPreviewZoom(1);
    setPreviewLighting('dimensions');
    setIsAdvisorOpen(false);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // State updater invoked when a merchant adds a new offer with GPS store coordinates
  const handleLinkStoreGpsOnNewOffer = (product: ProductItem) => {
    if (product.seller.gpsVerification) {
      const nextGpsMap = saveVerifiedStoreLocation(
        product.seller.name,
        product.seller.gpsVerification
      );
      setVerifiedStoreGpsMap(nextGpsMap);
    }
    setPublishedOffers(readPublishedMarketOffers());
    setSortBy('newest');
    triggerGridTransition(160);
  };

  const allMarketProducts = useMemo(() => {
    return [...publishedOffers, ...MARKET_PRODUCTS].map((item) => {
      const storeKey = normalizeStoreLookupKey(item.seller.name);
      const linkedGps = verifiedStoreGpsMap[storeKey];
      if (!linkedGps || isStoreFieldVerified(item.seller)) {
        return item;
      }
      return {
        ...item,
        seller: {
          ...item.seller,
          fieldVerified: true,
          gpsVerification: linkedGps,
        },
      };
    });
  }, [publishedOffers, verifiedStoreGpsMap]);

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allMarketProducts.filter((item) => {
      const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
      const matchesRealEstateSub =
        selectedCategory !== 'realestate' ||
        selectedRealEstateSub === 'all' ||
        item.subCategory === selectedRealEstateSub;
      const matchesCondition =
        selectedCondition === 'all' || item.condition.includes(selectedCondition);
      const matchesFieldVerified = !onlyFieldVerified || isStoreFieldVerified(item.seller);
      const specsMatch = item.specs
        ? Object.entries(item.specs).some(
            ([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q)
          )
        : false;
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.seller.name.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        specsMatch;
      return matchesCategory && matchesRealEstateSub && matchesCondition && matchesFieldVerified && matchesSearch;
    });

    if (sortBy === 'rating') {
      return [...list].sort((a, b) => b.seller.rating - a.seller.rating);
    }
    if (sortBy === 'newest') {
      return [...list].sort((a, b) => b.sortOrder - a.sortOrder);
    }
    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    return list;
  }, [allMarketProducts, selectedCategory, selectedRealEstateSub, selectedCondition, onlyFieldVerified, searchQuery, sortBy]);

  // Live Market Pulse metrics derived from active category
  const marketPulse = useMemo(() => {
    const activeCatObj = categories.find((c) => c.id === selectedCategory);
    const activeCatLabel = activeCatObj ? activeCatObj.name : 'الكل';
    const sourceList =
      filteredProducts.length > 0
        ? filteredProducts
        : allMarketProducts.filter(
            (p) => selectedCategory === 'all' || p.category === selectedCategory
          );
    const availableCount = sourceList.filter((p) => p.availabilityStatus === 'متوفر الآن').length;
    const limitedCount = sourceList.filter((p) => p.availabilityStatus === 'كمية محدودة').length;
    const minPrice = sourceList.length > 0 ? Math.min(...sourceList.map((p) => p.price)) : 0;
    const topRating = sourceList.length > 0 ? Math.max(...sourceList.map((p) => p.seller.rating)) : 5.0;
    const cities = Array.from(new Set(sourceList.map((p) => p.city))).slice(0, 2).join(' · ');

    const messages = [
      `نشاط مرتفع في ${cities || 'جميع المدن'} · تقييمات تصل إلى ★ ${topRating}`,
      `${availableCount} عرض متوفر فوراً من متاجر ساري X الموثّقة`,
      limitedCount > 0
        ? `${limitedCount} عروض بكمية محدودة · أسعار تبدأ من ${minPrice.toLocaleString()} ر.س`
        : `تحديث فوري للأسعار · تبدأ من ${minPrice.toLocaleString()} ر.س`,
    ];

    return {
      activeCatLabel,
      totalCount: sourceList.length,
      availableCount,
      minPrice,
      messages,
    };
  }, [allMarketProducts, filteredProducts, selectedCategory]);

  // Products pool for active category & latest 3 offers
  const activeCategoryProducts = useMemo(() => {
    return selectedCategory === 'all'
      ? allMarketProducts
      : allMarketProducts.filter((item) => item.category === selectedCategory);
  }, [allMarketProducts, selectedCategory]);

  const latestThreeOffers = useMemo(() => {
    return [...activeCategoryProducts]
      .sort((a, b) => b.sortOrder - a.sortOrder)
      .slice(0, 3);
  }, [activeCategoryProducts]);

  // Smart Comparison & Alternatives for selectedProduct
  const smartConsultation = useMemo(() => {
    if (!selectedProduct) return null;

    const specsEntries = Object.entries(selectedProduct.specs || {});
    const discountPct =
      selectedProduct.originalPrice && selectedProduct.originalPrice > selectedProduct.price
        ? Math.round(
            ((selectedProduct.originalPrice - selectedProduct.price) /
              selectedProduct.originalPrice) *
              100
          )
        : 0;

    const highlights: string[] = [];
    if (specsEntries.length > 0) {
      highlights.push(`أبرز ميزة تقنية: ${specsEntries[0][0]} (${specsEntries[0][1]})`);
    }
    if (discountPct > 0) {
      highlights.push(
        `قيمة توفير فورية بنسبة ${discountPct}% (${(
          selectedProduct.originalPrice! - selectedProduct.price
        ).toLocaleString()} ${selectedProduct.currency})`
      );
    } else {
      highlights.push(
        `تصنيف موثوق: ${selectedProduct.condition} · تقييم المتجر ★ ${selectedProduct.seller.rating}`
      );
    }
    highlights.push(
      `التواجد والتسليم: ${selectedProduct.availabilityStatus} في ${selectedProduct.city}`
    );

    const alternatives = allMarketProducts.filter((p) => p.id !== selectedProduct.id)
      .map((candidate) => {
        const sameCategoryBonus = candidate.category === selectedProduct.category ? 0 : 10000000;
        const priceDistance = Math.abs(candidate.price - selectedProduct.price);
        return {
          product: candidate,
          score: sameCategoryBonus + priceDistance,
        };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, 3)
      .map((entry) => entry.product);

    return {
      highlights,
      alternatives,
      fitTag: `خيار مثالي لقطاع ${selectedProduct.categoryLabel} · موثوقية عالية`,
    };
  }, [allMarketProducts, selectedProduct]);

  const filteredVideos = useMemo(() => {
    return videos.filter((vid) => {
      const resolvedCategory =
        vid.category || (vid.isPartnerHub === false ? 'general_feed' : 'exclusive_partner_hub');
      const matchesCat =
        selectedVideoCategory === 'all' || resolvedCategory === selectedVideoCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (vid.postTitle || vid.carSpecs.model).toLowerCase().includes(q) ||
        vid.caption.toLowerCase().includes(q) ||
        vid.creator.handle.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [videos, selectedVideoCategory, searchQuery]);

  // Cart Handlers
  const handleAddToCart = (product: ProductItem) => {
    audioService.playClickSound();
    setCartItems((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    showToast(`تمت إضافة "${product.title.slice(0, 24)}..." إلى سلة التسوق! 🛍️`);
  };

  const handleRemoveFromCart = (productId: string) => {
    setCartItems((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const cartTotal = cartItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const handleCheckout = () => {
    audioService.playCelebrationSound();
    showToast('تم إتمام الطلب بنجاح! سيتواصل معك فريق مبيعات ساري X فوراً 🚀');
    setCartItems([]);
    setIsCartOpen(false);
  };

  const getProductDimensionsSummary = (prod: ProductItem) => {
    const entries = Object.entries(prod.specs || {}).slice(0, 2);
    return {
      primary: entries[0] ? `${entries[0][0]}: ${entries[0][1]}` : prod.categoryLabel,
      secondary: entries[1] ? `${entries[1][0]}: ${entries[1][1]}` : `${prod.city} · ${prod.condition}`,
    };
  };

  return (
    <div className="relative w-full h-full bg-neutral-950 text-white select-none text-right overflow-hidden">
      <div
        ref={scrollContainerRef}
        onScroll={handleFeedScroll}
        className="w-full h-full overflow-y-auto no-scrollbar pb-24"
      >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="sticky top-14 left-4 right-4 z-50 mx-4 p-2.5 bg-neutral-900/95 border border-cyan-400 rounded-xl text-center text-xs font-bold text-cyan-300 shadow-2xl animate-in fade-in">
          {toastMessage}
        </div>
      )}

      {/* Top Header */}
      <div className="sticky top-0 z-30 bg-neutral-950/90 backdrop-blur-md px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SariXBrandEmblem size={22} />
          <div>
            <h2 className="text-sm font-black tracking-wide text-white">سوق وسلع ساري X</h2>
            <span className="text-[10px] text-cyan-400 font-bold block">
              منصة ساري X الشاملة · إبداع، محتوى، ومتاجر
            </span>
          </div>
        </div>

        {/* Cart & Independent Partners Portal Buttons */}
        <div className="flex items-center gap-2">
          {onOpenSponsorsPortal && (
            <button
              onClick={() => onOpenSponsorsPortal('onboarding')}
              className="px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-500/60 text-amber-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:border-amber-400"
              title="بوابة الشركاء والموزعين المستقلين"
            >
              <i className="fa-solid fa-handshake text-amber-400 text-[10px]" />
              <span>الشركاء المستقلون</span>
            </button>
          )}

          <button
            onClick={() => setIsCartOpen(true)}
            className="relative w-9 h-9 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xs text-white cursor-pointer transition-transform active:scale-95"
            title="سلة المشتريات"
          >
            <i className="fa-solid fa-cart-shopping text-cyan-400" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center animate-pulse">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Search Bar with Instant Query */}
      <div className="p-3 bg-neutral-900/60 border-b border-neutral-800">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 focus-within:border-cyan-500 transition-colors">
          <i className="fa-solid fa-magnifying-glass text-neutral-400 text-xs" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث بالاسم، الفئة، المدينة، المتجر، أو المواصفات..."
            className="w-full bg-transparent text-xs text-white placeholder-neutral-500 focus:outline-hidden"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-neutral-500 hover:text-white text-xs cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher: 'market' (السوق التجاري) vs 'videos' (مقاطع واستعراضات) */}
      <div className="grid grid-cols-2 p-1.5 mx-3 my-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold">
        <button
          onClick={() => {
            setActiveTabMode('market');
            triggerGridTransition(160);
            audioService.playClickSound();
          }}
          className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTabMode === 'market'
              ? 'bg-cyan-500 text-black font-black shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-bag-shopping text-xs" />
          <span>سوق السلع والمنتجات ({filteredProducts.length})</span>
        </button>

        <button
          onClick={() => {
            setActiveTabMode('videos');
            triggerGridTransition(160);
            audioService.playClickSound();
          }}
          className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            activeTabMode === 'videos'
              ? 'bg-cyan-500 text-black font-black shadow-md'
              : 'text-neutral-400 hover:text-white'
          }`}
        >
          <i className="fa-solid fa-play text-xs" />
          <span>مقاطع وإبداعات ({filteredVideos.length})</span>
        </button>
      </div>

      {/* COMPACT OPEN MARKET SUBSCRIPTIONS BANNER */}
      <div className="px-3 mb-2">
        <div className="p-2.5 rounded-xl bg-linear-to-r from-amber-950/35 via-neutral-900 to-cyan-950/25 border border-amber-500/40 shadow-md">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[9px] font-black bg-amber-400 text-black px-1.5 py-0.5 rounded-sm shrink-0">
                متاحة للجميع
              </span>
              <span className="text-[11px] font-black text-amber-300 truncate">
                بوابة اشتراكات السوق المفتوحة — ساري X
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <SariXBrandEmblem size={15} glow={true} glowColor="amber" />
              <span className="w-4 h-4 rounded bg-neutral-900 border border-amber-500/40 text-amber-300 flex items-center justify-center text-[9px]">
                <i className="fa-solid fa-store" />
              </span>
            </div>
          </div>
          <p className="text-[10px] text-neutral-300 leading-snug mb-2 truncate">
            منصة عرض وتواصل مفتوحة لجميع المتاجر والخدمات والعقارات والمركبات.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => onOpenSponsorsPortal?.('onboarding')}
              className="py-1 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-black text-[11px] flex items-center gap-1 cursor-pointer transition-all active:scale-95"
            >
              <span>دخول الاشتراكات</span>
              <i className="fa-solid fa-arrow-left text-[8px]" />
            </button>
            {onOpenAdvertiseMerchant && (
              <button
                type="button"
                onClick={() => {
                  audioService.playClickSound();
                  onOpenAdvertiseMerchant('order');
                }}
                className="py-1 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-black text-[11px] flex items-center gap-1 cursor-pointer transition-all active:scale-95"
              >
                <i className="fa-solid fa-bullhorn text-[9px]" />
                <span>أعلن معنا / اشترك كتاجر</span>
              </button>
            )}
            <button
              onClick={() => onOpenSponsorsPortal?.('showcase')}
              className="py-1 px-2 rounded-lg bg-neutral-900 border border-cyan-500/45 text-cyan-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-neutral-800"
            >
              <i className="fa-solid fa-store text-[9px]" />
              <span>العروض</span>
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.playClickSound();
                setIsAddOfferModalOpen(true);
              }}
              className="py-1 px-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-[11px] font-black flex items-center gap-1 cursor-pointer transition-colors"
              title="إضافة عرض تاجر وربط GPS الميداني"
            >
              <i className="fa-solid fa-location-crosshairs text-amber-300 text-[9px]" />
              <span>نشر عرض</span>
            </button>
            <button
              type="button"
              onClick={() => openVerifiedStoreMap(null)}
              className="py-1 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-emerald-500/45 text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              title="عرض المتاجر الموثقة ميدانياً على الخريطة التفاعلية"
            >
              <i className="fa-solid fa-map-location-dot text-cyan-300 text-[9px]" />
              <span>الخريطة</span>
            </button>
          </div>
        </div>
      </div>

      {/* MARKETPLACE MODE */}
      {activeTabMode === 'market' && (
        <div className="space-y-2.5">
          {/* Category Filter Tabs */}
          <div className="px-3 space-y-1.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              {categories.map((cat) => {
                const isCompactLifestyle = cat.id === 'lifestyle';
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => {
                      const nextCat = cat.id as ProductCategory;
                      setSelectedCategory(nextCat);
                      if (nextCat !== 'realestate') {
                        setSelectedRealEstateSub('all');
                      }
                      triggerGridTransition(170);
                      audioService.playClickSound();
                    }}
                    className={`${
                      isCompactLifestyle
                        ? 'px-2 py-1 rounded-lg text-[10px] font-bold'
                        : 'px-2.5 py-1.5 rounded-xl text-xs font-bold'
                    } whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-cyan-500 text-black shadow-md font-black'
                        : 'bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300'
                    }`}
                  >
                    <i className={`${cat.icon} text-[10px]`} />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>

            {selectedCategory === 'realestate' && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 animate-in fade-in">
                <span className="text-[10px] font-bold text-amber-300 shrink-0">قسم العقارات:</span>
                {[
                  { id: 'all', label: 'الكل', icon: 'fa-solid fa-layer-group' },
                  { id: 'houses', label: 'بيوت', icon: 'fa-solid fa-house' },
                  { id: 'land', label: 'أراضي', icon: 'fa-solid fa-map' },
                  { id: 'apartments', label: 'شقق', icon: 'fa-solid fa-building-user' },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setSelectedRealEstateSub(sub.id as RealEstateSubCategory);
                      triggerGridTransition(150);
                      audioService.playClickSound();
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer shrink-0 border ${
                      selectedRealEstateSub === sub.id
                        ? 'bg-amber-400 text-black border-amber-300 font-black'
                        : 'bg-neutral-900 text-neutral-300 border-neutral-800 hover:text-white'
                    }`}
                  >
                    <i className={`${sub.icon} text-[9px]`} />
                    <span>{sub.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Instant Market Pulse Indicator (Isolated Ticker) */}
          <MarketPulseBanner
            activeCatLabel={marketPulse.activeCatLabel}
            totalCount={marketPulse.totalCount}
            messages={marketPulse.messages}
          />

          {/* Condition & Sort Filter Bar */}
          <div className="px-3 space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[10px]">
              <span className="text-neutral-500 font-bold shrink-0">الحالة:</span>
              {['all', 'جديد', 'مستعمل فاخر', 'VIP'].map((cond) => (
                <button
                  key={cond}
                  onClick={() => {
                    setSelectedCondition(cond);
                    triggerGridTransition(150);
                  }}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    selectedCondition === cond
                      ? 'bg-neutral-800 text-cyan-400 font-bold border border-cyan-500/50'
                      : 'bg-neutral-900/60 text-neutral-400 border border-neutral-800 hover:text-white'
                  }`}
                >
                  {cond === 'all' ? 'جميع الحالات' : cond === 'VIP' ? 'إصدار محدود VIP' : cond}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setOnlyFieldVerified((prev) => !prev);
                  triggerGridTransition(150);
                  audioService.playClickSound();
                }}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                  onlyFieldVerified
                    ? 'bg-cyan-950/90 text-cyan-200 font-black border border-cyan-400/70'
                    : 'bg-neutral-900/60 text-neutral-400 border border-neutral-800 hover:text-cyan-200'
                }`}
              >
                <i className="fa-solid fa-location-crosshairs text-amber-300 text-[9px]" />
                <span>موثّق ميدانياً (GPS)</span>
              </button>
              <button
                type="button"
                onClick={() => openVerifiedStoreMap(null)}
                className="px-2.5 py-1 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 bg-emerald-950/65 hover:bg-emerald-900/80 text-emerald-300 font-bold border border-emerald-500/45"
              >
                <i className="fa-solid fa-map-location-dot text-cyan-300 text-[9px]" />
                <span>عرض الخريطة</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[10px]">
              <span className="text-neutral-500 font-bold shrink-0">ترتيب:</span>
              {[
                { id: 'default', label: 'المميز' },
                { id: 'rating', label: 'الأعلى تقييماً' },
                { id: 'newest', label: 'الأحدث' },
                { id: 'price_asc', label: 'الأقل سعراً' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setSortBy(opt.id as 'default' | 'rating' | 'newest' | 'price_asc');
                    triggerGridTransition(150);
                    audioService.playClickSound();
                  }}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    sortBy === opt.id
                      ? 'bg-cyan-500/15 text-cyan-300 font-bold border border-cyan-500/60'
                      : 'bg-neutral-900/60 text-neutral-400 border border-neutral-800 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Products Grid with Smooth Skeleton Guard */}
          {isGridLoading || isFastScrolling ? (
            <div className="px-3 grid grid-cols-2 gap-2.5">
              {Array.from({ length: Math.max(4, Math.min(6, filteredProducts.length || 4)) }).map(
                (_, idx) => (
                  <ProductCardSkeleton key={`sk-${idx}`} />
                )
              )}
            </div>
          ) : (
            <div className="px-3 grid grid-cols-2 gap-2.5">
              {filteredProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="rounded-2xl bg-neutral-900/80 border border-neutral-800/80 overflow-hidden flex flex-col justify-between hover:border-cyan-500/50 transition-all shadow-md group"
                >
                  {/* Product Image */}
                  <div
                    onClick={() => openProductModal(prod)}
                    className="relative aspect-4/3 overflow-hidden cursor-pointer bg-neutral-950"
                  >
                    <MarketImage
                      src={prod.image}
                      alt={prod.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-[9px] font-bold text-cyan-300 border border-neutral-700">
                      {prod.categoryLabel}
                    </div>
                    <div
                      className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[8px] font-black backdrop-blur-md border ${
                        prod.availabilityStatus === 'متوفر الآن'
                          ? 'bg-emerald-950/85 text-emerald-300 border-emerald-500/40'
                          : 'bg-amber-950/85 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      {prod.availabilityStatus}
                    </div>
                    {prod.originalPrice && (
                      <div className="absolute bottom-1.5 left-1.5 px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9px] font-black">
                        خصم خاص
                      </div>
                    )}
                  </div>

                  {/* Details */}
                  <div className="p-2.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        {prod.seller.verified && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              audioService.playClickSound();
                              setTrustPassportProduct(prod);
                            }}
                            title="عرض جواز الثقة الفوري للمتجر"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-950/70 hover:bg-emerald-900/90 border border-emerald-500/35 hover:border-cyan-400/70 text-[8px] font-bold text-emerald-300 truncate cursor-pointer transition-colors"
                          >
                            <i className="fa-solid fa-shield-halved text-[8px] text-emerald-400" />
                            <span className="truncate">
                              {prod.seller.verifiedBadge || 'متجر موثّق في ساري X'}
                            </span>
                          </button>
                        )}
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-400 shrink-0">
                          <i className="fa-solid fa-star text-[8px]" />
                          <span>{prod.seller.rating}</span>
                        </span>
                      </div>

                      <h4
                        onClick={() => openProductModal(prod)}
                        className="text-xs font-bold text-white line-clamp-2 cursor-pointer hover:text-cyan-400 transition-colors leading-snug mb-1"
                      >
                        {prod.title}
                      </h4>

                      <div className="flex flex-wrap items-center gap-1 min-w-0 mb-0.5">
                        <span className="text-[10px] font-medium text-neutral-300 truncate max-w-full">
                          {prod.seller.name}
                        </span>
                        {isStoreFieldVerified(prod.seller) && (
                          <SariFieldVerifiedBadge
                            compact
                            gps={prod.seller.gpsVerification}
                            onClick={(e) => {
                              e.stopPropagation();
                              audioService.playClickSound();
                              setTrustPassportProduct(prod);
                            }}
                          />
                        )}
                      </div>
                      <div className="text-[9px] text-neutral-500 flex items-center gap-1 mt-0.5 mb-2">
                        <i className="fa-solid fa-location-dot text-cyan-500 text-[8px]" />
                        <span className="truncate">{prod.city}</span>
                      </div>
                    </div>

                    <div>
                      {/* Price */}
                      <div className="flex items-baseline gap-1 mb-2">
                        <span className="text-sm font-black text-white font-mono">
                          {prod.price.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-cyan-400 font-bold">{prod.currency}</span>
                        {prod.originalPrice && (
                          <span className="text-[10px] text-neutral-500 line-through mr-1 font-mono">
                            {prod.originalPrice.toLocaleString()}
                          </span>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          onClick={() => openProductModal(prod)}
                          className="py-1 px-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-bold cursor-pointer text-center transition-colors"
                        >
                          تفاصيل
                        </button>
                        <button
                          onClick={() => handleAddToCart(prod)}
                          className="py-1 px-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-black cursor-pointer text-center transition-transform active:scale-95 shadow-sm"
                          title="إضافة للسلة"
                        >
                          + السلة
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!isGridLoading && !isFastScrolling && filteredProducts.length === 0 && (
            <div className="p-12 text-center text-xs text-neutral-500 space-y-2">
              <i className="fa-solid fa-box-open text-3xl text-neutral-600 block mb-2" />
              <span>لا توجد منتجات مطابقة لبحثك في هذا القسم حالياً.</span>
            </div>
          )}
        </div>
      )}

      {/* VIDEOS MODE */}
      {activeTabMode === 'videos' && (
        <div className="px-3 space-y-3">
          {/* Super Platform Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            <button
              type="button"
              onClick={() => {
                setSelectedVideoCategory('all');
                triggerGridTransition(150);
                audioService.playClickSound();
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                selectedVideoCategory === 'all'
                  ? 'bg-cyan-500 text-black shadow-md font-black'
                  : 'bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300'
              }`}
            >
              <i className="fa-solid fa-layer-group text-[10px]" />
              <span>الكل ({videos.length})</span>
            </button>
            {SARI_PLATFORM_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedVideoCategory(cat.id);
                  triggerGridTransition(150);
                  audioService.playClickSound();
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  selectedVideoCategory === cat.id
                    ? cat.isPartnerHub
                      ? 'bg-amber-400 text-black shadow-md font-black'
                      : 'bg-cyan-500 text-black shadow-md font-black'
                    : 'bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300'
                }`}
              >
                <i className={`${cat.icon} text-[10px]`} />
                <span>{cat.shortLabel}</span>
              </button>
            ))}
          </div>

          {isGridLoading || isFastScrolling ? (
            <div className="grid grid-cols-2 gap-2.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={`vsk-${idx}`}
                  className="aspect-9/16 rounded-xl bg-neutral-900 border border-neutral-800 animate-pulse p-3 flex flex-col justify-between"
                >
                  <div className="h-4 w-16 rounded bg-neutral-800 self-start" />
                  <div className="space-y-1.5">
                    <div className="h-3 w-4/5 rounded bg-neutral-800" />
                    <div className="h-2.5 w-1/2 rounded bg-neutral-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {filteredVideos.map((vid) => {
                const isPartner = vid.isPartnerHub !== false;
                const catMeta = getCategoryMeta(vid.category);
                const titleText = vid.postTitle || vid.carSpecs.model;
                const linkedVidGps =
                  vid.gpsVerification ||
                  (vid.storeName
                    ? verifiedStoreGpsMap[normalizeStoreLookupKey(vid.storeName)]
                    : undefined) ||
                  verifiedStoreGpsMap[normalizeStoreLookupKey(vid.creator.name)];
                const isVidFieldVerified = Boolean(
                  (vid.fieldVerified && vid.gpsVerification) || linkedVidGps
                );
                return (
                  <div
                    key={vid.id}
                    onClick={() => onSelectVideo(vid.id)}
                    className="relative aspect-9/16 rounded-xl overflow-hidden bg-neutral-900 cursor-pointer group border border-neutral-800 shadow-md"
                  >
                    {vid.mediaUrl ? (
                      <MarketImage
                        src={vid.mediaUrl}
                        alt={titleText}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : null}
                    <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
                    <div className="absolute top-2 right-2 flex flex-col items-start gap-1">
                      {isPartner ? (
                        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/75 border border-amber-500/60">
                          <SariXBrandEmblem size={14} glow={false} />
                          <span className="text-[9px] font-black text-amber-300">VIP</span>
                        </div>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9px] font-black backdrop-blur-md ${catMeta.accentClass}`}
                        >
                          <i className={`${catMeta.icon} text-[8px]`} />
                          <span>{catMeta.shortLabel}</span>
                        </span>
                      )}
                      {isVidFieldVerified && (
                        <SariFieldVerifiedBadge compact gps={linkedVidGps} />
                      )}
                    </div>
                    <div className="absolute bottom-2.5 right-2 left-2 text-right pointer-events-none">
                      <div className="text-[11px] font-bold text-white truncate">
                        {titleText}
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-neutral-300 mt-1">
                        <span className="truncate">
                          {vid.storeName || `@${vid.creator.handle}`}
                        </span>
                        <span className="flex items-center gap-1 text-red-400 font-bold shrink-0">
                          <i className="fa-solid fa-heart text-[9px]" />
                          {formatCompactNumber(vid.likes)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!isGridLoading && !isFastScrolling && filteredVideos.length === 0 && (
            <div className="p-10 text-center text-xs text-neutral-500 space-y-2">
              <i className="fa-solid fa-film text-2xl text-neutral-600 block mb-1" />
              <span>لا توجد منشورات في هذا التصنيف حالياً. كن أول من ينشر!</span>
            </div>
          )}
        </div>
      )}

      {/* PRODUCT DETAILS MODAL */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="w-full max-w-[430px] max-h-[90vh] bg-neutral-950 border-t sm:border border-neutral-800 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Back Button */}
            <div className="p-3.5 border-b border-neutral-800 flex items-center justify-between">
              <button
                onClick={() => setSelectedProduct(null)}
                className="py-1 px-2.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs text-white flex items-center gap-1 font-bold cursor-pointer"
              >
                <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
                <span>رجوع للمتجر</span>
              </button>
              <h3 className="text-xs font-black text-white truncate max-w-[200px]">
                {selectedProduct.title}
              </h3>
              <button
                onClick={() => setSelectedProduct(null)}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            {/* Scrollable Product Details */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
              {/* Preview Mode Switcher + Interactive Realistic / Dimensions Stage */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-900 border border-neutral-800 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode('standard');
                      setPreviewTilt(0);
                      setPreviewZoom(1);
                    }}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      previewMode === 'standard'
                        ? 'bg-neutral-800 text-white border border-neutral-700'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <i className="fa-solid fa-image text-[10px] text-cyan-400" />
                    <span>العرض القياسي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode('realistic');
                      audioService.playClickSound();
                    }}
                    className={`py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      previewMode === 'realistic'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 font-black'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <i className="fa-solid fa-cube text-[10px]" />
                    <span>معاينة واقعية / أبعاد وتصور</span>
                  </button>
                </div>

                {previewMode === 'standard' ? (
                  <div className="relative aspect-16/10 rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900">
                    <MarketImage
                      src={selectedProduct.image}
                      alt={selectedProduct.title}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/80 text-[10px] font-bold text-cyan-400 border border-cyan-500/50">
                      {selectedProduct.condition}
                    </span>
                    <span
                      className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-black border ${
                        selectedProduct.availabilityStatus === 'متوفر الآن'
                          ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40'
                          : 'bg-amber-950/90 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      {selectedProduct.availabilityStatus}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-cyan-500/40 bg-linear-to-b from-neutral-900 via-neutral-950 to-black p-2.5 space-y-2.5 shadow-inner">
                    {/* Interactive Perspective & Dimension Stage */}
                    <div
                      onPointerDown={(e) => {
                        dragStartXRef.current = e.clientX;
                      }}
                      onPointerMove={(e) => {
                        if (dragStartXRef.current === null) return;
                        const dx = e.clientX - dragStartXRef.current;
                        setPreviewTilt(Math.max(-20, Math.min(20, Math.round(dx * 0.25))));
                      }}
                      onPointerUp={() => {
                        dragStartXRef.current = null;
                      }}
                      onPointerLeave={() => {
                        dragStartXRef.current = null;
                      }}
                      className="relative aspect-16/10 rounded-xl overflow-hidden bg-neutral-950 border border-neutral-800 cursor-grab active:cursor-grabbing flex items-center justify-center"
                    >
                      <div
                        className="w-full h-full transition-transform duration-150 ease-out"
                        style={{
                          transform: `perspective(900px) rotateY(${previewTilt}deg) scale(${previewZoom})`,
                        }}
                      >
                        <MarketImage
                          src={selectedProduct.image}
                          alt={selectedProduct.title}
                          className={`w-full h-full object-cover ${
                            previewLighting === 'cyber'
                              ? 'contrast-115 saturate-115'
                              : previewLighting === 'studio'
                              ? 'brightness-110 contrast-105'
                              : ''
                          }`}
                        />
                      </div>

                      {/* Subtle Blueprint & Dimension Callouts */}
                      {previewLighting === 'dimensions' && (
                        <div className="absolute inset-0 pointer-events-none p-2 flex flex-col justify-between">
                          <div className="flex items-center justify-between text-[9px] font-mono">
                            <span className="px-1.5 py-0.5 rounded bg-black/75 border border-cyan-500/50 text-cyan-300">
                              زاوية العرض: {previewTilt > 0 ? `+${previewTilt}°` : `${previewTilt}°`}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-black/75 border border-amber-500/40 text-amber-300">
                              تكبير: {previewZoom}x
                            </span>
                          </div>
                          <div className="border-t border-b border-dashed border-cyan-400/40 py-1 px-2 bg-black/60 backdrop-blur-xs rounded-lg flex items-center justify-between gap-2 text-[9px]">
                            <span className="text-cyan-300 font-bold truncate">
                              {getProductDimensionsSummary(selectedProduct).primary}
                            </span>
                            <span className="text-neutral-300 truncate shrink-0">
                              {getProductDimensionsSummary(selectedProduct).secondary}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Studio Controls: Angle Slider, Lighting, Zoom */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="text-neutral-400 font-bold shrink-0">تدوير المنظور:</span>
                        <input
                          type="range"
                          min={-20}
                          max={20}
                          value={previewTilt}
                          onChange={(e) => setPreviewTilt(Number(e.target.value))}
                          className="flex-1 accent-cyan-400 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewTilt(0);
                            setPreviewZoom(1);
                          }}
                          className="text-[9px] text-cyan-400 hover:text-cyan-300 font-bold cursor-pointer shrink-0"
                        >
                          ضبط
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 text-[9px]">
                        <div className="flex items-center gap-1">
                          {[
                            { id: 'dimensions', label: 'أبعاد وتصور' },
                            { id: 'studio', label: 'إضاءة استوديو' },
                            { id: 'cyber', label: 'تباين ليلي' },
                          ].map((lt) => (
                            <button
                              key={lt.id}
                              type="button"
                              onClick={() =>
                                setPreviewLighting(lt.id as 'studio' | 'cyber' | 'dimensions')
                              }
                              className={`px-2 py-1 rounded-lg font-bold cursor-pointer border ${
                                previewLighting === lt.id
                                  ? 'bg-cyan-500 text-black border-cyan-400'
                                  : 'bg-neutral-900 text-neutral-300 border-neutral-800'
                              }`}
                            >
                              {lt.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1">
                          {([1, 1.25, 1.5] as const).map((z) => (
                            <button
                              key={z}
                              type="button"
                              onClick={() => setPreviewZoom(z)}
                              className={`px-1.5 py-1 rounded-lg font-mono font-bold cursor-pointer border ${
                                previewZoom === z
                                  ? 'bg-amber-400 text-black border-amber-300'
                                  : 'bg-neutral-900 text-neutral-400 border-neutral-800'
                              }`}
                            >
                              {z}x
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  {selectedProduct.seller.verified && (
                    <button
                      type="button"
                      onClick={() => {
                        audioService.playClickSound();
                        setTrustPassportProduct(selectedProduct);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-500/40 hover:border-cyan-400 text-[10px] font-bold text-emerald-300 cursor-pointer transition-colors"
                    >
                      <i className="fa-solid fa-shield-halved text-emerald-400 text-[10px]" />
                      <span>{selectedProduct.seller.verifiedBadge || 'متجر موثّق في ساري X'}</span>
                      <i className="fa-solid fa-circle-info text-[9px] text-cyan-300" />
                    </button>
                  )}
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-900 border border-neutral-700 text-[10px] font-bold text-neutral-300">
                    <i className="fa-solid fa-location-dot text-cyan-400 text-[9px]" />
                    <span>{selectedProduct.city}</span>
                  </span>
                </div>

                <h2 className="text-base font-black text-white mb-1">{selectedProduct.title}</h2>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-2xl font-black text-cyan-400 font-mono">
                    {selectedProduct.price.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-white">{selectedProduct.currency}</span>
                  {selectedProduct.originalPrice && (
                    <span className="text-xs text-neutral-500 line-through font-mono">
                      {selectedProduct.originalPrice.toLocaleString()} {selectedProduct.currency}
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  {selectedProduct.description}
                </p>
              </div>

              {/* Smart Advisory & Alternative Comparison Trigger */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdvisorOpen((prev) => !prev);
                    audioService.playClickSound();
                  }}
                  className="w-full py-2.5 px-3 rounded-2xl bg-linear-to-r from-cyan-950/90 via-neutral-900 to-amber-950/60 border border-cyan-500/50 hover:border-cyan-400 text-xs font-black text-white flex items-center justify-between cursor-pointer shadow-lg transition-all"
                >
                  <span className="flex items-center gap-2">
                    <i className="fa-solid fa-wand-magic-sparkles text-amber-400" />
                    <span>استشارة ساري X الذكية (ملخص المزايا والبدائل)</span>
                  </span>
                  <i
                    className={`fa-solid ${
                      isAdvisorOpen ? 'fa-chevron-up text-cyan-400' : 'fa-chevron-down text-neutral-400'
                    } text-[10px]`}
                  />
                </button>

                {isAdvisorOpen && smartConsultation && (
                  <div className="p-3.5 rounded-2xl bg-neutral-900/95 border border-cyan-500/40 space-y-3 animate-in fade-in">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-cyan-300 flex items-center gap-1.5">
                        <i className="fa-solid fa-sparkles text-amber-400" />
                        <span>التحليل الفوري للمنتج</span>
                      </span>
                      <span className="text-[9px] bg-cyan-950 text-cyan-300 border border-cyan-700/60 px-2 py-0.5 rounded-full font-bold">
                        {smartConsultation.fitTag}
                      </span>
                    </div>

                    <ul className="space-y-1.5 text-[11px] text-neutral-200">
                      {smartConsultation.highlights.map((pt, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <i className="fa-solid fa-check-circle text-emerald-400 text-[10px] mt-1 shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>

                    {smartConsultation.alternatives.length > 0 && (
                      <div className="pt-2 border-t border-neutral-800 space-y-2">
                        <div className="text-[11px] font-black text-amber-300">
                          خيارات بديلة مطابقة لاحتياجك:
                        </div>
                        <div className="space-y-1.5">
                          {smartConsultation.alternatives.map((alt) => {
                            const priceDiff = alt.price - selectedProduct.price;
                            return (
                              <div
                                key={alt.id}
                                className="p-2 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-cyan-500/40 flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <img
                                    src={alt.image}
                                    alt={alt.title}
                                    referrerPolicy="no-referrer"
                                    className="w-10 h-10 rounded-lg object-cover border border-neutral-800 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-bold text-white truncate">
                                      {alt.title}
                                    </div>
                                    <div className="flex items-center gap-2 text-[10px] font-mono">
                                      <span className="text-cyan-400 font-bold">
                                        {alt.price.toLocaleString()} {alt.currency}
                                      </span>
                                      <span
                                        className={
                                          priceDiff < 0
                                            ? 'text-emerald-400'
                                            : priceDiff > 0
                                            ? 'text-amber-300'
                                            : 'text-neutral-400'
                                        }
                                      >
                                        {priceDiff < 0
                                          ? `أوفر بـ ${Math.abs(priceDiff).toLocaleString()}`
                                          : priceDiff > 0
                                          ? `+${priceDiff.toLocaleString()}`
                                          : 'نفس السعر'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openProductModal(alt)}
                                  className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-black cursor-pointer shrink-0"
                                >
                                  معاينة البديل
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Technical Specifications */}
              {selectedProduct.specs && (
                <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-1.5">
                  <div className="text-[11px] font-bold text-cyan-400 mb-1">المواصفات الفنية:</div>
                  {Object.entries(selectedProduct.specs).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-xs py-0.5 border-b border-neutral-800/50">
                      <span className="text-neutral-400">{k}:</span>
                      <span className="font-bold text-white font-mono text-left">{v}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Seller Information & Direct Contact */}
              <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white flex flex-wrap items-center gap-1.5">
                      <span>{selectedProduct.seller.name}</span>
                      {selectedProduct.seller.verified && (
                        <i className="fa-solid fa-circle-check text-cyan-400 text-[10px]" />
                      )}
                      {isStoreFieldVerified(selectedProduct.seller) && (
                        <SariFieldVerifiedBadge
                          compact
                          gps={selectedProduct.seller.gpsVerification}
                          onClick={() => setTrustPassportProduct(selectedProduct)}
                        />
                      )}
                    </div>
                    <div className="text-[10px] text-amber-400 mt-0.5">
                      تقييم المتجر: ★ {selectedProduct.seller.rating} / 5.0 · {selectedProduct.city}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTrustPassportProduct(selectedProduct)}
                    className="text-[9px] font-bold text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/50 px-2 py-0.5 rounded-full shrink-0 cursor-pointer"
                  >
                    جواز الثقة ✓
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`https://wa.me/${selectedProduct.seller.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`مرحباً، أستفسر عن: ${selectedProduct.title} عبر سوق ساري X`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <i className="fa-brands fa-whatsapp text-sm" />
                    <span>تواصل مباشر مع المتجر / البائع</span>
                  </a>
                  <a
                    href={`tel:${selectedProduct.seller.phone}`}
                    className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-cyan-500/30 text-[11px] font-bold flex items-center justify-center gap-1.5"
                  >
                    <i className="fa-solid fa-phone text-[10px]" />
                    <span>اتصال مباشر ({selectedProduct.seller.phone})</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Bottom Sticky Action Bar */}
            <div className="p-3 border-t border-neutral-800 bg-neutral-950 flex items-center gap-2">
              <button
                onClick={() => {
                  handleAddToCart(selectedProduct);
                  setSelectedProduct(null);
                  setIsCartOpen(true);
                }}
                className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-black cursor-pointer shadow-lg transition-transform active:scale-95"
              >
                شراء فوري عبر ساري X 💳
              </button>
              <button
                onClick={() => {
                  handleAddToCart(selectedProduct);
                }}
                className="py-2.5 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-white cursor-pointer"
                title="إضافة للسلة"
              >
                <i className="fa-solid fa-cart-plus" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STORE INSTANT TRUST PASSPORT MODAL (جواز الثقة الفوري للمتجر) */}
      {trustPassportProduct && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in"
          onClick={() => setTrustPassportProduct(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-neutral-950 border border-emerald-500/50 p-4 space-y-3 shadow-2xl text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-950 border border-emerald-500/60 text-emerald-400 flex items-center justify-center">
                  <i className="fa-solid fa-shield-halved text-base" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-emerald-300 block">
                    جواز الثقة الفوري للمتجر
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-xs font-black text-white">
                      {trustPassportProduct.seller.name}
                    </h4>
                    {isStoreFieldVerified(trustPassportProduct.seller) && (
                      <SariFieldVerifiedBadge
                        compact
                        gps={trustPassportProduct.seller.gpsVerification}
                      />
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTrustPassportProduct(null)}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800">
                <span className="text-[9px] text-neutral-400 block">مؤشر الموثوقية</span>
                <span className="text-sm font-black text-emerald-400 font-mono">
                  {Math.min(99, Math.round(trustPassportProduct.seller.rating * 19.6))}%
                </span>
                <span className="text-[9px] text-amber-400 block">
                  ★ {trustPassportProduct.seller.rating} / 5.0
                </span>
              </div>
              <div className="p-2.5 rounded-2xl bg-neutral-900 border border-neutral-800">
                <span className="text-[9px] text-neutral-400 block">سرعة التواصل</span>
                <span className="text-xs font-black text-cyan-300 block mt-0.5">
                  استجابة فورية
                </span>
                <span className="text-[9px] text-neutral-400 block">خلال 5 - 15 دقيقة</span>
              </div>
            </div>

            {/* GPS Field Verification Status */}
            {isStoreFieldVerified(trustPassportProduct.seller) &&
            trustPassportProduct.seller.gpsVerification ? (
              <div className="p-2.5 rounded-xl bg-cyan-950/35 border border-cyan-500/40 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-black text-cyan-200 flex items-center gap-1.5">
                    <i className="fa-solid fa-location-crosshairs text-amber-300" />
                    <span>توثيق الموقع الميداني (GPS)</span>
                  </span>
                  <span className="text-amber-300 font-mono tabular-nums">
                    {trustPassportProduct.seller.gpsVerification.verifiedAt}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-neutral-300">
                  <span dir="ltr" className="text-cyan-300">
                    {trustPassportProduct.seller.gpsVerification.lat.toFixed(5)},{' '}
                    {trustPassportProduct.seller.gpsVerification.lng.toFixed(5)}
                  </span>
                  <span className="text-neutral-400">
                    نطاق الدقة: ±{trustPassportProduct.seller.gpsVerification.accuracyMeters}م
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const targetStoreName = trustPassportProduct.seller.name;
                    setTrustPassportProduct(null);
                    openVerifiedStoreMap(targetStoreName);
                  }}
                  className="w-full py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/45 text-[10px] font-black text-cyan-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <i className="fa-solid fa-map-location-dot text-amber-300 text-[10px]" />
                  <span>عرض موقع المتجر على الخريطة التفاعلية</span>
                </button>
              </div>
            ) : (
              <div className="p-2.5 rounded-xl bg-neutral-900/80 border border-neutral-800 text-[10px] text-neutral-400 flex items-center gap-1.5">
                <i className="fa-solid fa-location-dot text-neutral-500" />
                <span>لم يتم ربط إحداثيات GPS ميدانية لهذا العرض (عرض متاح عن بُعد أو بدون ربط موقع).</span>
              </div>
            )}

            <div className="p-2.5 rounded-xl bg-emerald-950/25 border border-emerald-500/30 text-[10px] text-neutral-300 leading-relaxed">
              <strong className="text-emerald-300">إقرار الاستقلالية: </strong>
              هذا المتجر مستقل وموثّق في منصة ساري X، ويدير عروضه وضماناته وخدمة ما بعد البيع باستقلالية تامة دون تبعية أو تمثيل لأي شركة مصنّعة.
            </div>

            <div className="flex items-center gap-2 pt-1">
              <a
                href={`https://wa.me/${trustPassportProduct.seller.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`مرحباً، أود التواصل مع ${trustPassportProduct.seller.name} عبر ساري X`)}`}
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5"
              >
                <i className="fa-brands fa-whatsapp" />
                <span>تواصل مباشر</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  const target = trustPassportProduct;
                  setTrustPassportProduct(null);
                  openProductModal(target);
                }}
                className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-cyan-300 cursor-pointer"
              >
                عرض السلعة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHOPPING CART DRAWER */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setIsCartOpen(false)}
        >
          <div
            className="w-full max-w-[430px] max-h-[85vh] bg-neutral-950 border-t sm:border border-neutral-800 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cart Header */}
            <div className="p-3.5 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsCartOpen(false)}
                  className="py-1 px-2.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs text-white flex items-center gap-1 font-bold cursor-pointer"
                >
                  <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
                  <span>رجوع</span>
                </button>
                <h3 className="text-sm font-black text-white">
                  سلة المشتريات ({cartCount})
                </h3>
              </div>
              <button
                onClick={() => setIsCartOpen(false)}
                className="w-7 h-7 rounded-full bg-neutral-900 text-neutral-400 hover:text-white flex items-center justify-center text-xs"
              >
                ✕
              </button>
            </div>

            {/* Cart Items List */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-2.5">
              {cartItems.length === 0 ? (
                <div className="p-12 text-center text-xs text-neutral-500 space-y-2">
                  <i className="fa-solid fa-cart-shopping text-3xl text-neutral-700 block mb-2" />
                  <span>سلة المشتريات فارغة حالياً. تصفح سلع ساري X وأضف طلباتك!</span>
                </div>
              ) : (
                cartItems.map(({ product, quantity }) => (
                  <div
                    key={product.id}
                    className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2"
                  >
                    <img
                      src={product.image}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover border border-neutral-700"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-white truncate">{product.title}</h4>
                      <div className="text-[10px] text-cyan-400 font-mono">
                        {product.price.toLocaleString()} {product.currency} × {quantity}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemoveFromCart(product.id)}
                      className="w-7 h-7 rounded-lg bg-neutral-800 hover:bg-red-950/60 text-neutral-400 hover:text-red-400 flex items-center justify-center text-xs cursor-pointer"
                      title="حذف من السلة"
                    >
                      <i className="fa-solid fa-trash-can" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Checkout Footer */}
            {cartItems.length > 0 && (
              <div className="p-3 border-t border-neutral-800 bg-neutral-900/90 space-y-2.5">
                <div className="flex justify-between items-center text-xs font-bold">
                  <span className="text-neutral-400">الإجمالي النهائي:</span>
                  <span className="text-base font-black text-cyan-400 font-mono">
                    {cartTotal.toLocaleString()} ر.س
                  </span>
                </div>
                <button
                  onClick={handleCheckout}
                  className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg transition-transform active:scale-95"
                >
                  <i className="fa-solid fa-lock text-[10px]" />
                  <span>تأكيد وشراء الطلب الآن</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      </div>

      {/* Live Performance Dashboard (Recharts) above the Market Corner Bell */}
      {activeTabMode === 'market' && activeCategoryProducts.length > 0 && (
        <SariMarketPerformanceDashboard
          selectedCategory={selectedCategory}
          categoryLabel={marketPulse.activeCatLabel}
          products={activeCategoryProducts}
          suppressed={isOffersBellOpen}
        />
      )}

      {/* Corner Bell Trigger for New Offers in Active Market Category */}
      {activeTabMode === 'market' && latestThreeOffers.length > 0 && (
        <>
          {isOffersBellOpen && (
            <div
              onClick={() => setIsOffersBellOpen(false)}
              className="absolute inset-0 z-35 bg-black/40 backdrop-blur-[1px]"
            />
          )}

          {isOffersBellOpen && (
            <div
              role="dialog"
              aria-label="أحدث 3 عروض في الفئة النشطة"
              className="absolute bottom-15 left-3 z-40 w-76 max-w-[calc(100%-1.5rem)] rounded-2xl bg-neutral-950/95 backdrop-blur-xl border border-cyan-500/45 shadow-[0_12px_36px_rgba(0,0,0,0.85)] overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200"
            >
              <div className="px-3 py-2.5 border-b border-neutral-800/90 flex items-center justify-between gap-2 bg-linear-to-l from-cyan-950/40 via-neutral-950 to-amber-950/30">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center text-[11px] shrink-0">
                    <i className="fa-solid fa-bell" />
                  </span>
                  <div className="min-w-0">
                    <span className="text-[11px] font-black text-white block leading-tight">
                      أحدث 3 عروض جديدة
                    </span>
                    <span className="text-[9px] font-bold text-cyan-300 truncate block">
                      {marketPulse.activeCatLabel}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOffersBellOpen(false)}
                  className="w-6 h-6 rounded-full bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-white flex items-center justify-center text-[10px] cursor-pointer shrink-0"
                  aria-label="إغلاق قائمة أحدث العروض"
                >
                  ✕
                </button>
              </div>

              <div className="p-2 space-y-1.5">
                {latestThreeOffers.map((offer, idx) => (
                  <button
                    key={offer.id}
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      setIsOffersBellOpen(false);
                      openProductModal(offer);
                    }}
                    className="w-full p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800/90 border border-neutral-800 hover:border-cyan-500/50 flex items-center gap-2.5 text-right transition-all cursor-pointer group"
                  >
                    <div className="relative w-11 h-11 rounded-lg overflow-hidden bg-neutral-950 border border-neutral-800 shrink-0">
                      <img
                        src={offer.image}
                        alt={offer.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-0.5 right-0.5 px-1 rounded bg-cyan-500 text-black text-[8px] font-black leading-tight">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-white line-clamp-1 group-hover:text-cyan-300 transition-colors">
                        {offer.title}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                        <span className="text-[9px] text-neutral-400 truncate">
                          {offer.seller.name} · {offer.city}
                        </span>
                        {isStoreFieldVerified(offer.seller) && (
                          <SariFieldVerifiedBadge compact gps={offer.seller.gpsVerification} />
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-[10px] font-black text-amber-300 font-mono">
                          {offer.price.toLocaleString()} {offer.currency}
                        </span>
                        <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300">
                          جديد
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="px-2.5 pb-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    setSortBy('newest');
                    setIsOffersBellOpen(false);
                    triggerGridTransition(150);
                    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-[10px] font-bold text-cyan-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <i className="fa-solid fa-arrow-up-wide-short text-[9px]" />
                  <span>ترتيب السوق حسب الأحدث</span>
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setSeenBellCategories((prev) => ({ ...prev, [selectedCategory]: true }));
              setIsOffersBellOpen((prev) => !prev);
            }}
            aria-label={`عروض جديدة في ${marketPulse.activeCatLabel}`}
            aria-expanded={isOffersBellOpen}
            title={`أحدث ${latestThreeOffers.length} عروض في ${marketPulse.activeCatLabel}`}
            className={`group absolute bottom-3 left-3 z-40 w-10 h-10 rounded-2xl backdrop-blur-xl border flex items-center justify-center transition-all duration-300 active:scale-90 cursor-pointer ${
              isOffersBellOpen
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 shadow-[0_0_20px_rgba(34,211,238,0.4)]'
                : 'bg-neutral-950/90 border-amber-400/50 hover:border-cyan-400/80 text-amber-300 shadow-[0_4px_18px_rgba(0,0,0,0.75)]'
            }`}
          >
            {/* Gentle Pulse Halo */}
            {!isOffersBellOpen && (
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-2xl border pointer-events-none ${
                  !seenBellCategories[selectedCategory]
                    ? 'border-amber-400/65 animate-pulse'
                    : 'border-cyan-400/35 animate-pulse'
                }`}
              />
            )}
            <i className={`fa-solid fa-bell text-sm transition-transform duration-300 ${isOffersBellOpen ? 'scale-110' : 'group-hover:rotate-12'}`} />
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center">
              {!seenBellCategories[selectedCategory] && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-65" />
              )}
              <span className="relative inline-flex items-center justify-center rounded-full h-3.5 w-3.5 bg-linear-to-tr from-amber-400 to-cyan-400 text-[8px] font-black text-black leading-none">
                {latestThreeOffers.length}
              </span>
            </span>
          </button>
        </>
      )}

      {/* Merchant Offer Publishing Modal with GPS Store Linking */}
      <SariMerchantOfferModal
        isOpen={isAddOfferModalOpen}
        onClose={() => setIsAddOfferModalOpen(false)}
        onPublished={(product) => handleLinkStoreGpsOnNewOffer(product)}
        onNotify={(msg) => showToast(msg)}
      />

      {/* Interactive Map Modal for Field-Verified Stores */}
      <SariFieldVerifiedMapModal
        isOpen={isVerifiedMapOpen}
        onClose={() => setIsVerifiedMapOpen(false)}
        products={allMarketProducts}
        initialStoreName={mapFocusStoreName}
        onSelectProduct={(prod) => openProductModal(prod)}
        onAddToCart={(prod) => handleAddToCart(prod)}
        onOpenTrustPassport={(prod) => setTrustPassportProduct(prod)}
        onNotify={(msg) => showToast(msg)}
      />
    </div>
  );
};
