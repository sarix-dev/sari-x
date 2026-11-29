export interface StickerItem {
  id: string;
  name: string;
  category: 'cars' | 'tuning' | 'luxury' | 'saudi';
  icon: string;
  badge: string;
  color: string;
}

export const CAR_STICKERS: StickerItem[] = [
  { id: 'stk-1', name: 'شعار ساري X الفضي', category: 'cars', icon: 'fa-star', badge: 'Sari X Star', color: 'text-cyan-400' },
  { id: 'stk-2', name: 'قوة الأداء العالي', category: 'tuning', icon: 'fa-gauge-high', badge: 'High Power', color: 'text-red-500' },
  { id: 'stk-3', name: 'تدفق الطاقة المضاعف', category: 'tuning', icon: 'fa-wind', badge: 'Turbo Boost', color: 'text-sky-400' },
  { id: 'stk-4', name: 'شعلة الحماس التفاعلية', category: 'tuning', icon: 'fa-fire', badge: 'Hot Spark', color: 'text-amber-500' },
  { id: 'stk-5', name: 'التاج الملكي الذهبي', category: 'luxury', icon: 'fa-crown', badge: 'Royal Crown', color: 'text-yellow-300' },
  { id: 'stk-6', name: 'عضوية ساري VIP', category: 'luxury', icon: 'fa-gem', badge: 'VIP Member', color: 'text-cyan-300' },
  { id: 'stk-7', name: 'شارة الأداء الرياضي', category: 'cars', icon: 'fa-trophy', badge: 'High Performance', color: 'text-amber-400' },
  { id: 'stk-8', name: 'علم المملكة والعاصمة', category: 'saudi', icon: 'fa-flag', badge: 'Riyadh Edition', color: 'text-emerald-400' },
  { id: 'stk-9', name: 'تفحيط ودريفت ليلي', category: 'cars', icon: 'fa-bolt', badge: 'Night Drift', color: 'text-purple-400' },
  { id: 'stk-10', name: 'درع الحماية السيراميك', category: 'luxury', icon: 'fa-shield-halved', badge: 'Nano Ceramic', color: 'text-blue-400' },
];

export const FULL_EMOJI_LIST: string[] = [
  '🔥', '🏎️', '💨', '🖤', '👑', '⚡', '💎', '🏁',
  '🏆', '💯', '🤩', '🚀', '🇸🇦', '🦾', '💣', '💫',
  '💥', '🛑', '⛽', '🚘', '👀', '✨', '👏', '🤍',
  '😎', '😈', '🦁', '🦅', '🎯', '🥇', '🚨', '🌪️'
];
