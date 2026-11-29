import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { GpsStoreVerification, ProductItem } from '../types.ts';
import { isStoreFieldVerified, normalizeStoreLookupKey } from '../data/marketUserOffers.ts';
import { SariFieldVerifiedBadge } from './SariFieldVerifiedBadge.tsx';
import { audioService } from '../services/audioService.ts';

interface VerifiedMapStore {
  key: string;
  name: string;
  city: string;
  rating: number;
  phone: string;
  verifiedBadge?: string;
  gps: GpsStoreVerification;
  offers: ProductItem[];
  categories: string[];
}

interface SariFieldVerifiedMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: ProductItem[];
  initialStoreName?: string | null;
  onSelectProduct: (product: ProductItem) => void;
  onAddToCart: (product: ProductItem) => void;
  onOpenTrustPassport: (product: ProductItem) => void;
  onNotify?: (msg: string) => void;
}

function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const SariFieldVerifiedMapModal: React.FC<SariFieldVerifiedMapModalProps> = ({
  isOpen,
  onClose,
  products,
  initialStoreName = null,
  onSelectProduct,
  onAddToCart,
  onOpenTrustPassport,
  onNotify,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStoreKey, setSelectedStoreKey] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocatingUser, setIsLocatingUser] = useState(false);
  const [tileStatus, setTileStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');

  // Group all Field-Verified products by store lookup key
  const verifiedStores = useMemo<VerifiedMapStore[]>(() => {
    const storeMap = new Map<string, VerifiedMapStore>();

    products.forEach((item) => {
      if (!isStoreFieldVerified(item.seller) || !item.seller.gpsVerification) return;
      const key = normalizeStoreLookupKey(item.seller.name);
      if (!key) return;

      const existing = storeMap.get(key);
      if (existing) {
        existing.offers.push(item);
        if (!existing.categories.includes(item.categoryLabel)) {
          existing.categories.push(item.categoryLabel);
        }
        if (item.seller.rating > existing.rating) {
          existing.rating = item.seller.rating;
        }
      } else {
        storeMap.set(key, {
          key,
          name: item.seller.name,
          city: item.city,
          rating: item.seller.rating,
          phone: item.seller.phone,
          verifiedBadge: item.seller.verifiedBadge,
          gps: item.seller.gpsVerification,
          offers: [item],
          categories: [item.categoryLabel],
        });
      }
    });

    return Array.from(storeMap.values());
  }, [products]);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return verifiedStores;
    return verifiedStores.filter(
      (store) =>
        store.name.toLowerCase().includes(q) ||
        store.city.toLowerCase().includes(q) ||
        store.categories.some((c) => c.toLowerCase().includes(q)) ||
        store.offers.some((o) => o.title.toLowerCase().includes(q))
    );
  }, [verifiedStores, searchQuery]);

  const selectedStore = useMemo(() => {
    if (!selectedStoreKey) return null;
    return verifiedStores.find((s) => s.key === selectedStoreKey) || null;
  }, [verifiedStores, selectedStoreKey]);

  // Select initial store when opening from Trust Passport or first verified store
  useEffect(() => {
    if (!isOpen) return;
    if (initialStoreName) {
      const targetKey = normalizeStoreLookupKey(initialStoreName);
      if (verifiedStores.some((s) => s.key === targetKey)) {
        setSelectedStoreKey(targetKey);
        return;
      }
    }
    if (!selectedStoreKey && verifiedStores.length > 0) {
      setSelectedStoreKey(verifiedStores[0].key);
    }
  }, [isOpen, initialStoreName, verifiedStores, selectedStoreKey]);

  // Initialize Leaflet map when modal opens
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const defaultCenter: [number, number] =
      verifiedStores.length > 0
        ? [verifiedStores[0].gps.lat, verifiedStores[0].gps.lng]
        : [24.7136, 46.6753];

    const map = L.map(mapContainerRef.current, {
      center: defaultCenter,
      zoom: 12,
      zoomControl: false,
      attributionControl: false,
    });

    const tileLayer = L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      {
        subdomains: 'abcd',
        maxZoom: 19,
      }
    );

    let tileLoadedOnce = false;
    tileLayer.on('load', () => {
      tileLoadedOnce = true;
      setTileStatus('ready');
    });
    tileLayer.on('tileerror', () => {
      if (!tileLoadedOnce) {
        setTileStatus('fallback');
      }
    });
    tileLayer.addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    markersLayerRef.current = markersLayer;
    userLayerRef.current = userLayer;

    // Fit bounds cleanly if multiple stores exist and no specific initialStoreName is forced
    if (verifiedStores.length > 1 && !initialStoreName) {
      const bounds = L.latLngBounds(
        verifiedStores.map((s) => [s.gps.lat, s.gps.lng] as [number, number])
      );
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 13 });
    }

    // Ensure proper canvas measurement inside animated modal
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      userLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Render Field-Verified store markers + GPS perimeter circle
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!isOpen || !map || !markersLayer) return;

    markersLayer.clearLayers();

    filteredStores.forEach((store) => {
      const isSelected = store.key === selectedStoreKey;
      const safeName = escapeHtml(store.name);
      const offersLabel =
        store.offers.length === 1 ? 'عرض واحد' : `${store.offers.length} عروض`;

      if (isSelected) {
        L.circle([store.gps.lat, store.gps.lng], {
          radius: Math.max(120, store.gps.accuracyMeters * 8),
          color: '#22d3ee',
          weight: 1.5,
          opacity: 0.75,
          fillColor: '#06b6d4',
          fillOpacity: 0.14,
        }).addTo(markersLayer);
      }

      const icon = L.divIcon({
        className: 'sari-field-map-pin-wrapper',
        iconSize: [168, 46],
        iconAnchor: [84, 42],
        html: `
          <div style="direction:rtl;display:flex;flex-direction:column;align-items:center;pointer-events:auto;cursor:pointer;">
            <div style="
              display:inline-flex;
              align-items:center;
              gap:6px;
              padding:5px 10px;
              border-radius:14px;
              background:${isSelected ? 'linear-gradient(135deg,#083344,#0a0a0a)' : 'rgba(10,10,12,0.92)'};
              border:${isSelected ? '1.5px solid #fbbf24' : '1px solid rgba(34,211,238,0.55)'};
              box-shadow:${isSelected ? '0 0 22px rgba(251,191,36,0.45), 0 8px 18px rgba(0,0,0,0.85)' : '0 4px 14px rgba(0,0,0,0.75)'};
              color:#ffffff;
              font-family:Cairo,sans-serif;
              white-space:nowrap;
              transform:${isSelected ? 'scale(1.07)' : 'scale(1)'};
              transition:transform 0.18s ease;
            ">
              <span style="
                width:18px;
                height:18px;
                border-radius:6px;
                background:${isSelected ? 'rgba(251,191,36,0.22)' : 'rgba(34,211,238,0.16)'};
                border:1px solid ${isSelected ? 'rgba(251,191,36,0.7)' : 'rgba(34,211,238,0.5)'};
                display:inline-flex;
                align-items:center;
                justify-content:center;
                color:${isSelected ? '#fbbf24' : '#22d3ee'};
                font-size:10px;
                flex-shrink:0;
              ">✓</span>
              <span style="font-size:10px;font-weight:900;max-width:104px;overflow:hidden;text-overflow:ellipsis;">${safeName}</span>
              <span style="
                font-size:8px;
                font-weight:800;
                padding:1px 5px;
                border-radius:6px;
                background:${isSelected ? '#fbbf24' : 'rgba(34,211,238,0.2)'};
                color:${isSelected ? '#000000' : '#67e8f9'};
              ">${offersLabel}</span>
            </div>
            <div style="
              width:8px;
              height:8px;
              transform:rotate(45deg);
              margin-top:-4px;
              background:${isSelected ? '#fbbf24' : '#22d3ee'};
              box-shadow:0 0 10px ${isSelected ? 'rgba(251,191,36,0.75)' : 'rgba(34,211,238,0.75)'};
            "></div>
          </div>
        `,
      });

      const marker = L.marker([store.gps.lat, store.gps.lng], {
        icon,
        zIndexOffset: isSelected ? 500 : 100,
      });

      marker.on('click', () => {
        audioService.playClickSound();
        setSelectedStoreKey(store.key);
        map.flyTo([store.gps.lat, store.gps.lng], Math.max(map.getZoom(), 13), {
          duration: 0.5,
        });
      });

      marker.addTo(markersLayer);
    });
  }, [isOpen, filteredStores, selectedStoreKey]);

  // Render user GPS location marker if active
  useEffect(() => {
    const userLayer = userLayerRef.current;
    if (!isOpen || !userLayer) return;
    userLayer.clearLayers();
    if (!userCoords) return;

    const userIcon = L.divIcon({
      className: 'sari-user-location-pin',
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      html: `
        <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(34,211,238,0.35);"></span>
          <span style="width:12px;height:12px;border-radius:9999px;background:#22d3ee;border:2px solid #ffffff;box-shadow:0 0 12px rgba(34,211,238,0.9);"></span>
        </div>
      `,
    });

    L.marker([userCoords.lat, userCoords.lng], { icon: userIcon, zIndexOffset: 700 }).addTo(
      userLayer
    );
  }, [isOpen, userCoords]);

  const handleFocusStore = (store: VerifiedMapStore) => {
    audioService.playClickSound();
    setSelectedStoreKey(store.key);
    const map = mapInstanceRef.current;
    if (map) {
      map.flyTo([store.gps.lat, store.gps.lng], 13, { duration: 0.55 });
    }
  };

  const handleFitAllStores = () => {
    audioService.playClickSound();
    const map = mapInstanceRef.current;
    if (!map || filteredStores.length === 0) return;
    if (filteredStores.length === 1) {
      map.flyTo([filteredStores[0].gps.lat, filteredStores[0].gps.lng], 13, {
        duration: 0.5,
      });
      return;
    }
    const bounds = L.latLngBounds(
      filteredStores.map((s) => [s.gps.lat, s.gps.lng] as [number, number])
    );
    map.fitBounds(bounds, { padding: [46, 46], maxZoom: 13 });
  };

  const handleLocateUser = () => {
    audioService.playClickSound();
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      onNotify?.('تحديد الموقع الجغرافي غير متاح في هذا المتصفح.');
      return;
    }
    setIsLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setUserCoords(coords);
        setIsLocatingUser(false);
        mapInstanceRef.current?.flyTo([coords.lat, coords.lng], 12, { duration: 0.6 });
        onNotify?.('تم تحديد موقعك الحالي على خريطة المتاجر ✓');
      },
      () => {
        setIsLocatingUser(false);
        onNotify?.('تعذر الحصول على موقعك الحالي. تحقق من إذن الموقع في المتصفح.');
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    );
  };

  if (!isOpen) return null;

  const distanceToSelected =
    userCoords && selectedStore
      ? calculateDistanceKm(
          userCoords.lat,
          userCoords.lng,
          selectedStore.gps.lat,
          selectedStore.gps.lng
        )
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-0 sm:p-4 animate-in fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full h-full sm:h-[92vh] max-w-[460px] bg-neutral-950 sm:rounded-3xl border border-neutral-800 shadow-2xl flex flex-col overflow-hidden text-right select-none"
      >
        {/* Top Bar */}
        <div className="shrink-0 z-20 bg-neutral-950/95 backdrop-blur-md px-3.5 py-3 border-b border-neutral-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="py-1 px-2.5 rounded-lg bg-neutral-900 border border-neutral-700 hover:border-cyan-400 text-xs text-white flex items-center gap-1 font-bold cursor-pointer shrink-0"
            >
              <i className="fa-solid fa-arrow-right text-[10px] text-cyan-400" />
              <span>رجوع</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-black text-white truncate">
                خريطة المتاجر الموثقة ميدانياً
              </h2>
              <span className="text-[10px] text-cyan-300 font-bold block truncate">
                {verifiedStores.length} متاجر مستقلة مربوطة بإحداثيات GPS
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFitAllStores}
            className="px-2.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-[10px] font-black text-cyan-300 flex items-center gap-1 cursor-pointer shrink-0"
            title="عرض جميع المتاجر الموثقة"
          >
            <i className="fa-solid fa-expand text-[10px]" />
            <span>الكل</span>
          </button>
        </div>

        {/* Search + Verified Stores Quick Selector Strip */}
        <div className="shrink-0 z-20 px-3 py-2 bg-neutral-900/75 border-b border-neutral-800 space-y-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 focus-within:border-cyan-500">
            <i className="fa-solid fa-magnifying-glass text-neutral-500 text-[11px]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن متجر موثّق، مدينة، أو منتج..."
              className="w-full bg-transparent text-xs text-white placeholder-neutral-500 focus:outline-hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-neutral-500 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {filteredStores.map((store) => {
              const active = store.key === selectedStoreKey;
              return (
                <button
                  key={store.key}
                  type="button"
                  onClick={() => handleFocusStore(store)}
                  className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition-all ${
                    active
                      ? 'bg-amber-400/15 border-amber-400 text-amber-200 shadow-sm'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-cyan-500/50'
                  }`}
                >
                  <i
                    className={`fa-solid fa-location-crosshairs text-[9px] ${
                      active ? 'text-amber-300' : 'text-cyan-400'
                    }`}
                  />
                  <span className="max-w-[130px] truncate">{store.name}</span>
                  <span className="text-[9px] font-mono text-cyan-300">
                    ({store.offers.length})
                  </span>
                </button>
              );
            })}
            {filteredStores.length === 0 && (
              <span className="text-[11px] text-neutral-400 py-1">
                لا توجد متاجر موثقة ميدانياً مطابقة للبحث.
              </span>
            )}
          </div>
        </div>

        {/* Interactive Map Stage */}
        <div className="relative flex-1 min-h-[260px] bg-[#06090e] overflow-hidden">
          {/* Resilient coordinate radar grid backdrop if tile server is unreachable */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-45"
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 45%, rgba(34,211,238,0.14), transparent 62%), linear-gradient(to right, rgba(34,211,238,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.06) 1px, transparent 1px)',
              backgroundSize: '100% 100%, 36px 36px, 36px 36px',
            }}
          />

          <div
            ref={mapContainerRef}
            dir="ltr"
            className="w-full h-full z-10"
            style={{ background: 'transparent' }}
          />

          {/* Floating Map Controls (Zoom + My Location) */}
          <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={handleLocateUser}
              disabled={isLocatingUser}
              className="w-9 h-9 rounded-xl bg-neutral-950/90 hover:bg-neutral-900 border border-cyan-500/50 text-cyan-300 flex items-center justify-center shadow-lg cursor-pointer disabled:opacity-60"
              title="تحديد موقعي الحالي"
            >
              <i
                className={`fa-solid ${
                  isLocatingUser ? 'fa-spinner fa-spin' : 'fa-crosshairs'
                } text-sm`}
              />
            </button>
            <button
              type="button"
              onClick={() => mapInstanceRef.current?.zoomIn()}
              className="w-9 h-9 rounded-xl bg-neutral-950/90 hover:bg-neutral-900 border border-neutral-700 text-white flex items-center justify-center shadow-lg cursor-pointer text-xs font-black"
              title="تكبير الخريطة"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => mapInstanceRef.current?.zoomOut()}
              className="w-9 h-9 rounded-xl bg-neutral-950/90 hover:bg-neutral-900 border border-neutral-700 text-white flex items-center justify-center shadow-lg cursor-pointer text-xs font-black"
              title="تصغير الخريطة"
            >
              −
            </button>
          </div>

          {tileStatus === 'fallback' && (
            <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-lg bg-neutral-950/90 border border-amber-500/40 text-[9px] text-amber-300 font-bold pointer-events-none">
              وضع الإحداثيات الشبكي نشط
            </div>
          )}
        </div>

        {/* Selected Store Details & Quick Offers Sheet */}
        {selectedStore && (
          <div className="shrink-0 z-20 bg-neutral-950 border-t border-cyan-500/40 p-3.5 space-y-2.5 shadow-[0_-12px_32px_rgba(0,0,0,0.85)] max-h-[44%] overflow-y-auto no-scrollbar">
            {/* Store Header & Trust Metrics */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-xs sm:text-sm font-black text-white truncate">
                    {selectedStore.name}
                  </h3>
                  <SariFieldVerifiedBadge compact gps={selectedStore.gps} />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10px] text-neutral-400">
                  <span className="inline-flex items-center gap-1 text-neutral-300">
                    <i className="fa-solid fa-location-dot text-cyan-400 text-[9px]" />
                    {selectedStore.city}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 text-amber-400 font-bold">
                    <i className="fa-solid fa-star text-[9px]" />
                    {selectedStore.rating}
                  </span>
                  {distanceToSelected !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-cyan-300 font-bold font-mono tabular-nums">
                        يبعد {distanceToSelected} كم
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    audioService.playClickSound();
                    onClose();
                    onOpenTrustPassport(selectedStore.offers[0]);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/45 text-[10px] font-black text-emerald-300 flex items-center gap-1 cursor-pointer transition-colors"
                  title="جواز الثقة الفوري للمتجر"
                >
                  <i className="fa-solid fa-shield-halved text-[10px]" />
                  <span>الموثوقية</span>
                </button>
                <a
                  href={`https://wa.me/${selectedStore.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`مرحباً، أود الاستفسار عن عروض ${selectedStore.name} عبر خريطة ساري X`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center text-xs shadow-md"
                  title="تواصل مباشر عبر واتساب"
                >
                  <i className="fa-brands fa-whatsapp" />
                </a>
              </div>
            </div>

            {/* GPS Verification Coordinates Proof Strip */}
            <div className="px-2.5 py-1.5 rounded-xl bg-neutral-900/90 border border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span className="font-mono text-cyan-300 tabular-nums" dir="ltr">
                GPS: {selectedStore.gps.lat.toFixed(5)}, {selectedStore.gps.lng.toFixed(5)}
              </span>
              <span className="text-neutral-400">
                دقة ±{selectedStore.gps.accuracyMeters}م · {selectedStore.gps.verifiedAt}
              </span>
            </div>

            {/* Store Offers List */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-black text-neutral-300">
                  عروض المتجر المتاحة ({selectedStore.offers.length})
                </span>
                <span className="text-neutral-500">اضغط على أي عرض للتفاصيل الفورية</span>
              </div>

              <div className="space-y-1.5">
                {selectedStore.offers.map((offer) => (
                  <div
                    key={offer.id}
                    className="p-2 rounded-2xl bg-neutral-900/80 border border-neutral-800 hover:border-cyan-500/45 flex items-center gap-2.5 transition-colors"
                  >
                    <img
                      src={offer.image}
                      alt={offer.title}
                      referrerPolicy="no-referrer"
                      onClick={() => {
                        audioService.playClickSound();
                        onClose();
                        onSelectProduct(offer);
                      }}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-neutral-700 cursor-pointer"
                    />
                    <div
                      onClick={() => {
                        audioService.playClickSound();
                        onClose();
                        onSelectProduct(offer);
                      }}
                      className="flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-[11px] font-bold text-white line-clamp-1 hover:text-cyan-300 transition-colors">
                        {offer.title}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px]">
                        <span className="font-black text-amber-300 font-mono tabular-nums">
                          {offer.price.toLocaleString()} {offer.currency}
                        </span>
                        <span className="text-neutral-500">·</span>
                        <span className="text-emerald-300 font-bold">{offer.availabilityStatus}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          audioService.playClickSound();
                          onClose();
                          onSelectProduct(offer);
                        }}
                        className="px-2 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-bold cursor-pointer"
                      >
                        تفاصيل
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddToCart(offer)}
                        className="px-2 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-[10px] font-black cursor-pointer"
                        title="إضافة للسلة"
                      >
                        + السلة
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
