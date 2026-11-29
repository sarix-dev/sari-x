export const VIRTUAL_KEY_PLACEHOLDER = 'SARI_X_VIRTUAL_KEYLESS_EMULATOR';

export interface VirtualKeyResolution {
  key: string;
  isVirtualMode: boolean;
}

/**
 * Resolves VITE_GIPHY_API_KEY safely without throwing errors when no external
 * production key is configured, falling back to the built-in virtual emulator.
 */
export function resolveGiphyKey(): VirtualKeyResolution {
  const raw =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GIPHY_API_KEY) ||
    VIRTUAL_KEY_PLACEHOLDER;
  const trimmed = raw.trim();
  const isVirtualMode =
    !trimmed ||
    trimmed === VIRTUAL_KEY_PLACEHOLDER ||
    trimmed.startsWith('MY_') ||
    trimmed.startsWith('virtual_');

  return {
    key: trimmed || VIRTUAL_KEY_PLACEHOLDER,
    isVirtualMode,
  };
}

export interface EmulatedStickerEntry {
  id: string;
  label: string;
  keywords: string[];
  svgMarkup: string;
}

const EMULATED_SVG_BADGES: EmulatedStickerEntry[] = [
  {
    id: 'emul-turbo-boost',
    label: 'تيربو خارق ⚡',
    keywords: ['تيربو', 'turbo', 'سرعة', 'speed', 'سباق', 'سيارة', 'car'],
    svgMarkup:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#0ea5e9"/></linearGradient></defs><rect x="8" y="28" width="104" height="64" rx="18" fill="#09090b" stroke="url(#g1)" stroke-width="5"/><text x="60" y="56" font-family="sans-serif" font-weight="900" font-size="20" fill="#22d3ee" text-anchor="middle">TURBO</text><text x="60" y="78" font-family="sans-serif" font-weight="800" font-size="13" fill="#ffffff" text-anchor="middle">BOOST VIP</text></svg>',
  },
  {
    id: 'emul-drift-king',
    label: 'ملك الدريفت 🏁',
    keywords: ['دريفت', 'درفت', 'drift', 'سباق', 'سيارة', 'car', 'حلبة'],
    svgMarkup:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect x="8" y="28" width="104" height="64" rx="18" fill="#18181b" stroke="#facc15" stroke-width="5"/><text x="60" y="57" font-family="sans-serif" font-weight="900" font-size="19" fill="#facc15" text-anchor="middle">DRIFT</text><text x="60" y="79" font-family="sans-serif" font-weight="800" font-size="13" fill="#fde047" text-anchor="middle">PRO 100%</text></svg>',
  },
  {
    id: 'emul-neon-flame',
    label: 'لهيب نيون 🔥',
    keywords: ['نار', 'لهيب', 'fire', 'flame', 'حماس', 'انفجار'],
    svgMarkup:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g2" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#ef4444"/><stop offset="100%" stop-color="#facc15"/></linearGradient></defs><circle cx="60" cy="60" r="48" fill="#09090b" stroke="url(#g2)" stroke-width="6"/><path d="M60 22 C74 42 86 54 80 74 C76 88 62 96 48 90 C34 84 36 62 48 50 C48 60 54 64 56 54 C58 42 54 32 60 22 Z" fill="url(#g2)"/></svg>',
  },
  {
    id: 'emul-vip-crown',
    label: 'تاج الفخامة 👑',
    keywords: ['تاج', 'ملك', 'vip', 'crown', 'فخامة', 'بورش', 'مرسيدس'],
    svgMarkup:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" fill="#09090b" stroke="#facc15" stroke-width="5"/><path d="M26 78 L34 42 L50 60 L60 36 L70 60 L86 42 L94 78 Z" fill="#facc15"/><rect x="26" y="82" width="68" height="8" rx="4" fill="#fde047"/></svg>',
  },
  {
    id: 'emul-neon-spark',
    label: 'شرارة رعد ⚡',
    keywords: ['رعد', 'برق', 'thunder', 'lightning', 'بريق', 'نجم', 'نجوم'],
    svgMarkup:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" fill="#0f172a" stroke="#38bdf8" stroke-width="5"/><polygon points="66,22 36,64 58,64 50,98 84,54 62,54" fill="#22d3ee"/></svg>',
  },
  {
    id: 'emul-sari-badge',
    label: 'ساري X الحصري',
    keywords: ['ساري', 'sari', 'شعار', 'نيون', 'neon', 'فراشة', 'قلب'],
    svgMarkup:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect x="10" y="24" width="100" height="72" rx="20" fill="#020617" stroke="#22d3ee" stroke-width="5"/><text x="60" y="68" font-family="sans-serif" font-weight="900" font-size="24" fill="#ffffff" text-anchor="middle">SARI <tspan fill="#22d3ee">X</tspan></text></svg>',
  },
];

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getVirtualEmulatedStickers(query: string): {
  id: string;
  label: string;
  imageUrl: string;
}[] {
  const q = query.trim().toLowerCase();
  const matched = q
    ? EMULATED_SVG_BADGES.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.keywords.some((kw) => q.includes(kw.toLowerCase()) || kw.toLowerCase().includes(q))
      )
    : EMULATED_SVG_BADGES;

  const pool = matched.length > 0 ? matched : EMULATED_SVG_BADGES.slice(0, 4);
  return pool.map((entry) => ({
    id: entry.id,
    label: entry.label,
    imageUrl: encodeSvgDataUri(entry.svgMarkup),
  }));
}
