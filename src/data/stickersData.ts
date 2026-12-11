export type StickerCategory =
  | 'all'
  | 'cars'
  | 'luxury'
  | 'reactions'
  | 'market'
  | 'custom';

export interface StickerItem {
  id: string;
  name: string;
  category: Exclude<StickerCategory, 'all'>;
  icon: string;
  badge: string;
  color: string;
  imageUrl?: string;
  emoji?: string;
  bgHex?: string;
}

export const CUSTOM_STICKERS_STORAGE_KEY = 'sari_x_custom_stickers_v1';

export const CAR_STICKERS: StickerItem[] = [
  { id: 'stk-1', name: 'شعار ساري X الذهبي', category: 'luxury', icon: 'fa-star', badge: 'Sari X Star', color: 'text-amber-300' },
  { id: 'stk-2', name: 'قوة الأداء العالي', category: 'cars', icon: 'fa-gauge-high', badge: 'High Power', color: 'text-rose-400' },
  { id: 'stk-3', name: 'تدفق الطاقة المضاعف', category: 'cars', icon: 'fa-wind', badge: 'Turbo Boost', color: 'text-sky-400' },
  { id: 'stk-4', name: 'شعلة الحماس التفاعلية', category: 'reactions', icon: 'fa-fire', badge: 'Hot Spark', color: 'text-amber-500' },
  { id: 'stk-5', name: 'التاج الملكي الذهبي', category: 'luxury', icon: 'fa-crown', badge: 'Royal Crown', color: 'text-yellow-300' },
  { id: 'stk-6', name: 'عضوية ساري VIP', category: 'luxury', icon: 'fa-gem', badge: 'VIP Member', color: 'text-cyan-300' },
  { id: 'stk-7', name: 'شارة الأداء الرياضي', category: 'cars', icon: 'fa-trophy', badge: 'Pro Trophy', color: 'text-amber-400' },
  { id: 'stk-8', name: 'إصدار العاصمة المميز', category: 'luxury', icon: 'fa-flag', badge: 'Capital Edition', color: 'text-emerald-400' },
  { id: 'stk-9', name: 'تحدي المسار الليلي', category: 'cars', icon: 'fa-bolt', badge: 'Night Speed', color: 'text-purple-400' },
  { id: 'stk-10', name: 'درع الحماية الماسي', category: 'luxury', icon: 'fa-shield-halved', badge: 'Diamond Shield', color: 'text-blue-400' },
  { id: 'stk-11', name: 'تصفيق وإعجاب قوي', category: 'reactions', icon: 'fa-hands-clapping', badge: 'Bravo!', color: 'text-emerald-300' },
  { id: 'stk-12', name: 'محتوى نار 100%', category: 'reactions', icon: 'fa-heart', badge: 'Pure Love', color: 'text-pink-400' },
  { id: 'stk-13', name: 'ضحكة وتفاعل سريع', category: 'reactions', icon: 'fa-face-laugh-beam', badge: 'Haha Vibes', color: 'text-yellow-300' },
  { id: 'stk-14', name: 'تقييم 5 نجوم', category: 'reactions', icon: 'fa-award', badge: '5 Stars', color: 'text-amber-300' },
  { id: 'stk-15', name: 'فرصة عقارية ذهبية', category: 'market', icon: 'fa-building', badge: 'Real Estate', color: 'text-cyan-400' },
  { id: 'stk-16', name: 'متجر موثق في ساري', category: 'market', icon: 'fa-store', badge: 'Verified Shop', color: 'text-emerald-400' },
  { id: 'stk-17', name: 'عرض خاص لفترة محدودة', category: 'market', icon: 'fa-tag', badge: 'Hot Deal', color: 'text-rose-400' },
  { id: 'stk-18', name: 'موثوق ميدانياً GPS', category: 'market', icon: 'fa-location-dot', badge: 'GPS Verified', color: 'text-amber-300' },
];

export const FULL_EMOJI_LIST: string[] = [
  '🔥', '🏎️', '💨', '🖤', '👑', '⚡', '💎', '🏁',
  '🏆', '💯', '🤩', '🚀', '🇾🇪', '🇸🇦', '🇦🇪', '🦾',
  '💫', '💥', '🚘', '✨', '👏', '🤍', '❤️', '🩵',
  '😎', '🦁', '🦅', '🎯', '🥇', '🌪️', '🏠', '🏢',
  '🌴', '🪙', '🛍️', '📸', '🎬', '🎧', '🎤', '🌟',
  '🎉', '🥳', '🤝', '🙌', '👌', '👍', '💪', '🛡️',
  '🧭', '⚙️', '⌚', '📱', '💼', '📈', '🔔', '💬',
];

export function readCustomStickers(): StickerItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_STICKERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StickerItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string')
    );
  } catch {
    return [];
  }
}

export function saveCustomSticker(sticker: StickerItem): StickerItem[] {
  const existing = readCustomStickers();
  const next = [sticker, ...existing.filter((item) => item.id !== sticker.id)].slice(0, 40);
  try {
    localStorage.setItem(CUSTOM_STICKERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function deleteCustomSticker(id: string): StickerItem[] {
  const next = readCustomStickers().filter((item) => item.id !== id);
  try {
    localStorage.setItem(CUSTOM_STICKERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}
