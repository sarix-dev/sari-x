import { AutoTextTemplate, FilterPresetItem } from '../components/studio/studioData.ts';
import { getVirtualEmulatedStickers, resolveGiphyKey } from './virtualKeyProvider.ts';

const CLOUD_CACHE_KEY = 'sari_x_cloud_cache_v1';
const FILTERS_STORAGE_KEY = 'sari_x_cached_filters_v1';
const STICKERS_STORAGE_KEY = 'sari_x_cached_stickers_v1';
const memoryCache = new Map<string, { data: unknown; ts: number }>();

function readCache<T>(key: string): T | null {
  const mem = memoryCache.get(key);
  if (mem) {
    return mem.data as T;
  }
  try {
    const raw = localStorage.getItem(CLOUD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, { data: T; ts: number }>;
    const hit = parsed[key];
    if (hit && hit.data) {
      memoryCache.set(key, hit);
      return hit.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCache<T>(key: string, data: T): void {
  const entry = { data, ts: Date.now() };
  memoryCache.set(key, entry);
  try {
    const raw = localStorage.getItem(CLOUD_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, { data: unknown; ts: number }>) : {};
    const keys = Object.keys(parsed);
    if (keys.length > 60) {
      delete parsed[keys[0]];
    }
    parsed[key] = entry;
    localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore quota errors
  }
}

export function getCachedFilters(): FilterPresetItem[] {
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FilterPresetItem[]) : [];
  } catch {
    return [];
  }
}

function saveCachedFilters(items: FilterPresetItem[]): FilterPresetItem[] {
  try {
    const existing = getCachedFilters();
    const byId = new Map<string, FilterPresetItem>();
    existing.forEach((f) => byId.set(f.id, f));
    items.forEach((f) => byId.set(f.id, f));
    const merged = Array.from(byId.values()).slice(0, 80);
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return items;
  }
}

export function getCachedStickers(): CloudStickerResult[] {
  try {
    const raw = localStorage.getItem(STICKERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CloudStickerResult[]) : [];
  } catch {
    return [];
  }
}

function saveCachedStickers(items: CloudStickerResult[]): CloudStickerResult[] {
  try {
    const existing = getCachedStickers();
    const byId = new Map<string, CloudStickerResult>();
    existing.forEach((s) => byId.set(s.id, s));
    items.forEach((s) => byId.set(s.id, s));
    const merged = Array.from(byId.values()).slice(0, 80);
    localStorage.setItem(STICKERS_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return items;
  }
}

export function clearFiltersAndStickersCache(): void {
  memoryCache.clear();
  try {
    localStorage.removeItem(FILTERS_STORAGE_KEY);
    localStorage.removeItem(STICKERS_STORAGE_KEY);
    localStorage.removeItem(CLOUD_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}

export interface CloudStickerResult {
  id: string;
  label: string;
  imageUrl: string;
  source: 'giphy' | 'openverse' | 'twemoji' | 'emulator';
}

export interface CloudSearchResponse<T> {
  items: T[];
  fromCache: boolean;
  sourceLabel: string;
}

const TWEMOJI_CURATED_MAP: { keywords: string[]; code: string; label: string }[] = [
  { keywords: ['نار', 'لهيب', 'fire', 'flame', 'حماس'], code: '1f525', label: 'لهيب ساخن' },
  { keywords: ['سيارة', 'سباق', 'car', 'drift', 'turbo', 'مرسيدس'], code: '1f3ce', label: 'سيارة سباق' },
  { keywords: ['فراشة', 'butterfly', 'فراشه'], code: '1f98b', label: 'فراشة متألقة' },
  { keywords: ['قطة', 'قط', 'cat'], code: '1f431', label: 'قطة مرحة' },
  { keywords: ['نجم', 'نجوم', 'star', 'spark'], code: '2b50', label: 'نجم متلألئ' },
  { keywords: ['حب', 'قلب', 'love', 'heart'], code: '1f496', label: 'قلب متألق' },
  { keywords: ['رعد', 'برق', 'thunder', 'lightning'], code: '26a1', label: 'شرارة رعد' },
  { keywords: ['انفجار', 'explosion', 'boom'], code: '1f4a5', label: 'انفجار بصري' },
  { keywords: ['تاج', 'ملك', 'vip', 'crown'], code: '1f451', label: 'تاج VIP' },
  { keywords: ['علم', 'سباق', 'flag', 'race'], code: '1f3c1', label: 'علم الحلبة' },
  { keywords: ['صاروخ', 'سرعة', 'rocket'], code: '1f680', label: 'انطلاق صاروخي' },
  { keywords: ['كاميرا', 'تصوير', 'camera'], code: '1f4f8', label: 'عدسة احترافية' },
];

const AR_TO_EN_QUERY: Record<string, string> = {
  'فراشة': 'butterfly neon sticker',
  'لهيب': 'red fire flame neon',
  'نار': 'fire flame',
  'قطة': 'cute jumping cat',
  'نجم': 'glowing star sparkle',
  'حب': 'glowing pink heart',
  'قلب': 'glowing heart',
  'رعد': 'thunder lightning storm',
  'دخان': 'colorful smoke effect',
  'سيارة': 'sports car drift',
  'سباق': 'racing checkered flag',
  'نيون': 'neon glow cyberpunk',
  'انفجار': 'explosion comic burst',
  'تاج': 'golden crown luxury',
  'بريق': 'glitter sparkles',
};

function translateToSearchTerm(q: string): string {
  const lower = q.trim().toLowerCase();
  for (const [ar, en] of Object.entries(AR_TO_EN_QUERY)) {
    if (lower.includes(ar)) return en;
  }
  return q.trim() || 'neon car';
}

export async function searchCloudStickers(
  rawQuery: string,
  forceRefresh = false
): Promise<CloudSearchResponse<CloudStickerResult>> {
  const query = rawQuery.trim();
  const cacheKey = `stickers:${query.toLowerCase() || '__trending__'}`;

  if (!forceRefresh) {
    const cached = readCache<CloudStickerResult[]>(cacheKey);
    if (cached && cached.length > 0) {
      return { items: cached, fromCache: true, sourceLabel: 'محمّل من الذاكرة المحلية ⚡' };
    }
    if (!query) {
      const persisted = getCachedStickers();
      if (persisted.length > 0) {
        return { items: persisted, fromCache: true, sourceLabel: 'محمّل من الذاكرة المحلية ⚡' };
      }
    }
  }

  const results: CloudStickerResult[] = [];
  const engTerm = translateToSearchTerm(query);
  const { key: giphyKey, isVirtualMode } = resolveGiphyKey();

  // 1. Live GIPHY API only if user actually supplied a non-virtual production key
  if (!isVirtualMode) {
    try {
      const endpoint = query
        ? `https://api.giphy.com/v1/stickers/search?api_key=${encodeURIComponent(giphyKey)}&q=${encodeURIComponent(engTerm)}&limit=8&rating=g`
        : `https://api.giphy.com/v1/stickers/trending?api_key=${encodeURIComponent(giphyKey)}&limit=8&rating=g`;
      const res = await fetch(endpoint);
      if (res.ok) {
        const json = (await res.json()) as {
          data?: { id: string; title?: string; images?: { fixed_height_small?: { url?: string } } }[];
        };
        (json.data || []).forEach((item) => {
          const url = item.images?.fixed_height_small?.url;
          if (url) {
            results.push({
              id: `giphy-${item.id}`,
              label: (item.title || query || 'ملصق متحرك').slice(0, 22),
              imageUrl: url,
              source: 'giphy',
            });
          }
        });
      }
    } catch {
      // Fall back to virtual emulator + keyless cloud sources
    }
  }

  // 2. Virtual Keyless Emulator Stickers (instant offline/preview badges with zero key errors)
  getVirtualEmulatedStickers(query).forEach((emul) => {
    results.push({
      id: emul.id,
      label: emul.label,
      imageUrl: emul.imageUrl,
      source: 'emulator',
    });
  });

  // 3. Keyless Public Internet Search via Openverse API
  try {
    const ovUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(engTerm)}&page_size=6`;
    const res = await fetch(ovUrl);
    if (res.ok) {
      const json = (await res.json()) as {
        results?: { id: string; title?: string; url?: string; thumbnail?: string }[];
      };
      (json.results || []).forEach((item) => {
        const url = item.thumbnail || item.url;
        if (url) {
          results.push({
            id: `ov-${item.id}`,
            label: (item.title || query || 'ملصق سحابي').slice(0, 22),
            imageUrl: url,
            source: 'openverse',
          });
        }
      });
    }
  } catch {
    // Offline / network fallback
  }

  // 4. Curated Twemoji High-Res Vector CDN fallback / enrichment
  const matchedEmoji = TWEMOJI_CURATED_MAP.filter(
    (m) => !query || m.keywords.some((k) => query.toLowerCase().includes(k)) || m.label.includes(query)
  );
  const emojiPool = matchedEmoji.length > 0 ? matchedEmoji : TWEMOJI_CURATED_MAP.slice(0, 6);
  emojiPool.forEach((em) => {
    results.push({
      id: `tw-${em.code}`,
      label: em.label,
      imageUrl: `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${em.code}.svg`,
      source: 'twemoji',
    });
  });

  if (results.length > 0) {
    writeCache(cacheKey, results);
    saveCachedStickers(results);
  }

  return {
    items: results,
    fromCache: false,
    sourceLabel: isVirtualMode
      ? 'تم الجلب وحُفظ في الذاكرة المحلية ☁️'
      : 'تم الجلب من GIPHY وحُفظ محلياً ☁️',
  };
}

export async function loadStickersOnce(
  forceRefresh = false
): Promise<CloudSearchResponse<CloudStickerResult>> {
  if (!forceRefresh) {
    const cached = getCachedStickers();
    if (cached.length > 0) {
      return { items: cached, fromCache: true, sourceLabel: 'محمّل من الذاكرة المحلية ⚡' };
    }
  }
  return searchCloudStickers('', forceRefresh);
}

const INITIAL_CLOUD_FILTERS: FilterPresetItem[] = [
  {
    id: 'cloud-init-riyadh-neon',
    name: 'ليالي الرياض نيون',
    desc: 'تباين أزرق وبنفسجي مثالي للتصوير الليلي',
    baseFilter: 'contrast(1.26) saturate(1.48) hue-rotate(-14deg) brightness(0.98)',
    badge: 'سحابي ☁️',
  },
  {
    id: 'cloud-init-desert-chrome',
    name: 'كروم الصحراء الذهبي',
    desc: 'دفء ذهبي مع إبراز لمعان الهيكل المعدني',
    baseFilter: 'contrast(1.2) saturate(1.28) sepia(0.22) brightness(1.05)',
    badge: 'مميز ☁️',
  },
  {
    id: 'cloud-init-carbon-pro',
    name: 'كربون حلبة السباق',
    desc: 'حدة عالية لإبراز تفاصيل الإسفلت والألياف',
    baseFilter: 'contrast(1.34) saturate(1.12) brightness(1.01)',
    badge: 'VIP ☁️',
  },
  {
    id: 'cloud-init-ice-cyan',
    name: 'جليد سيان إكس',
    desc: 'طابع بارد ونقي بإضاءات ساطعة متوازنة',
    baseFilter: 'contrast(1.18) saturate(1.3) hue-rotate(18deg) brightness(1.04)',
    badge: 'جديد ☁️',
  },
];

export async function loadFiltersOnce(
  forceRefresh = false
): Promise<CloudSearchResponse<FilterPresetItem>> {
  if (!forceRefresh) {
    const cached = getCachedFilters();
    if (cached.length > 0) {
      return { items: cached, fromCache: true, sourceLabel: 'محمّل من الذاكرة المحلية ⚡' };
    }
  }

  // Simulate single initial network catalog fetch (only on first visit or explicit refresh)
  await new Promise((r) => setTimeout(r, 180));
  const stored = saveCachedFilters(INITIAL_CLOUD_FILTERS);
  writeCache('filters:__initial__', stored);
  return {
    items: stored,
    fromCache: false,
    sourceLabel: 'تم الجلب من الشبكة وحُفظ محلياً ☁️',
  };
}

export async function searchCloudFilters(
  rawQuery: string,
  forceRefresh = false
): Promise<CloudSearchResponse<FilterPresetItem>> {
  const query = rawQuery.trim();
  if (!query) {
    return loadFiltersOnce(forceRefresh);
  }

  const cacheKey = `filters:${query.toLowerCase()}`;
  if (!forceRefresh) {
    const cached = readCache<FilterPresetItem[]>(cacheKey);
    if (cached) {
      return { items: cached, fromCache: true, sourceLabel: 'محمّل من الذاكرة المحلية ⚡' };
    }
  }

  // Synthesize + enrich cloud filter LUT profiles matching user's search query
  await new Promise((r) => setTimeout(r, 220));
  const hash = Array.from(query).reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const hue1 = ((hash * 37) % 120) - 60;
  const hue2 = ((hash * 71) % 160) - 80;

  const cloudFilters: FilterPresetItem[] = [
    {
      id: `cloud-flt-${hash}-1`,
      name: `${query} برو`,
      desc: `معالجة سحابية مخصصة لطابع ${query}`,
      baseFilter: `contrast(1.22) saturate(1.42) hue-rotate(${hue1}deg) brightness(1.04)`,
      badge: 'سحابي ☁️',
    },
    {
      id: `cloud-flt-${hash}-2`,
      name: `${query} سينما`,
      desc: `تدرج لوني درامي مستوحى من ${query}`,
      baseFilter: `contrast(1.28) saturate(1.18) sepia(0.18) hue-rotate(${hue2}deg)`,
      badge: 'جديد ☁️',
    },
    {
      id: `cloud-flt-${hash}-3`,
      name: `${query} نيون ليلي`,
      desc: `إبراز الإضاءات والتباين العالي لـ ${query}`,
      baseFilter: `contrast(1.34) saturate(1.55) brightness(0.98)`,
      badge: 'VIP ☁️',
    },
  ];

  writeCache(cacheKey, cloudFilters);
  saveCachedFilters(cloudFilters);
  return { items: cloudFilters, fromCache: false, sourceLabel: 'تم الجلب من الشبكة وحُفظ محلياً ☁️' };
}

export interface CloudEffectItem {
  id: string;
  label: string;
  category: 'in' | 'out' | 'loop';
  icon: string;
  badge: string;
  accentColor: string;
}

export async function searchCloudEffects(rawQuery: string): Promise<CloudSearchResponse<CloudEffectItem>> {
  const query = rawQuery.trim();
  if (!query) return { items: [], fromCache: true, sourceLabel: '' };

  const cacheKey = `effects:${query.toLowerCase()}`;
  const cached = readCache<CloudEffectItem[]>(cacheKey);
  if (cached) {
    return { items: cached, fromCache: true, sourceLabel: 'الكاش السريع ⚡' };
  }

  await new Promise((r) => setTimeout(r, 200));
  const hash = Array.from(query).reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const icons = ['⚡', '✨', '🔥', '💫', '🌈', '🦋', '💥'];
  const colors = ['#22d3ee', '#f43f5e', '#facc15', '#c084fc', '#34d399'];

  const generated: CloudEffectItem[] = [
    {
      id: `cloud_fx_${hash}_in`,
      label: `${query} (دخول خاطف)`,
      category: 'in',
      icon: icons[hash % icons.length],
      badge: 'سحابي',
      accentColor: colors[hash % colors.length],
    },
    {
      id: `cloud_fx_${hash}_loop`,
      label: `هالة ${query} المستمرة`,
      category: 'loop',
      icon: icons[(hash + 2) % icons.length],
      badge: 'تكرار ☁️',
      accentColor: colors[(hash + 1) % colors.length],
    },
    {
      id: `cloud_fx_${hash}_out`,
      label: `تلاشي ${query} للخارج`,
      category: 'out',
      icon: icons[(hash + 4) % icons.length],
      badge: 'خروج',
      accentColor: colors[(hash + 2) % colors.length],
    },
  ];

  writeCache(cacheKey, generated);
  return { items: generated, fromCache: false, sourceLabel: 'تم الجلب من السحابة ☁️' };
}

export async function searchCloudTextTemplates(rawQuery: string): Promise<CloudSearchResponse<AutoTextTemplate>> {
  const query = rawQuery.trim();
  if (!query) return { items: [], fromCache: true, sourceLabel: '' };

  const cacheKey = `texttpl:${query.toLowerCase()}`;
  const cached = readCache<AutoTextTemplate[]>(cacheKey);
  if (cached) {
    return { items: cached, fromCache: true, sourceLabel: 'الكاش السريع ⚡' };
  }

  await new Promise((r) => setTimeout(r, 180));
  const hash = Array.from(query).reduce((a, ch) => a + ch.charCodeAt(0), 0);

  const generated: AutoTextTemplate[] = [
    {
      id: `cloud-tpl-${hash}-1`,
      title: `قالب سحابي: ${query}`,
      previewText: `${query} ⚡ ساري X`,
      fontFamily: 'Cairo',
      color: '#22d3ee',
      bgStyle: 'pill_dark',
      animation: 'glow',
      fontSize: 20,
      yPercent: 28,
    },
    {
      id: `cloud-tpl-${hash}-2`,
      title: `عنوان نيون: ${query}`,
      previewText: `★ ${query} ★`,
      fontFamily: 'Reem Kufi',
      color: '#facc15',
      bgStyle: 'outline',
      animation: 'zoom_pulse',
      fontSize: 22,
      yPercent: 72,
    },
  ];

  writeCache(cacheKey, generated);
  return { items: generated, fromCache: false, sourceLabel: 'قوالب سحابية ☁️' };
}

export interface GlobalCloudSearchBundle {
  stickers: CloudStickerResult[];
  filters: FilterPresetItem[];
  effects: CloudEffectItem[];
  templates: AutoTextTemplate[];
  fromCache: boolean;
  sourceLabel: string;
}

export async function searchGlobalCloudCatalog(rawQuery: string): Promise<GlobalCloudSearchBundle> {
  const query = rawQuery.trim() || 'تيربو';
  const cacheKey = `global:${query.toLowerCase()}`;
  const cached = readCache<GlobalCloudSearchBundle>(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true, sourceLabel: 'الكاش الذكي السريع ⚡' };
  }

  const [stickersRes, filtersRes, effectsRes, templatesRes] = await Promise.all([
    searchCloudStickers(query),
    searchCloudFilters(query),
    searchCloudEffects(query),
    searchCloudTextTemplates(query),
  ]);

  const bundle: GlobalCloudSearchBundle = {
    stickers: stickersRes.items.slice(0, 8),
    filters: filtersRes.items,
    effects: effectsRes.items,
    templates: templatesRes.items,
    fromCache: stickersRes.fromCache && filtersRes.fromCache && effectsRes.fromCache && templatesRes.fromCache,
    sourceLabel: 'السحابة الشاملة + GIPHY ☁️',
  };

  writeCache(cacheKey, bundle);
  return bundle;
}

