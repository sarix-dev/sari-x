export interface AppLanguageEntry {
  id: string;
  nativeName: string;
  arabicName: string;
  dir: 'rtl' | 'ltr';
  region: 'arab' | 'global' | 'asia' | 'europe' | 'africa' | 'custom';
  code: string;
  isCustom?: boolean;
  packSizeKb?: number;
}

export const LANGUAGE_STORAGE_KEY = 'sari_x_active_language_v1';
export const CUSTOM_LANGUAGES_STORAGE_KEY = 'sari_x_custom_languages_v1';
export const LANGUAGE_CHANGED_EVENT = 'sari_x_language_changed';

export const BUILTIN_APP_LANGUAGES: AppLanguageEntry[] = [
  { id: 'ar', nativeName: 'العربية', arabicName: 'العربية (الرسمية)', dir: 'rtl', region: 'arab', code: 'AR' },
  { id: 'en', nativeName: 'English', arabicName: 'الإنجليزية (العالمية)', dir: 'ltr', region: 'global', code: 'EN' },
  { id: 'fr', nativeName: 'Français', arabicName: 'الفرنسية', dir: 'ltr', region: 'europe', code: 'FR' },
  { id: 'tr', nativeName: 'Türkçe', arabicName: 'التركية', dir: 'ltr', region: 'asia', code: 'TR' },
  { id: 'es', nativeName: 'Español', arabicName: 'الإسبانية', dir: 'ltr', region: 'europe', code: 'ES' },
  { id: 'de', nativeName: 'Deutsch', arabicName: 'الألمانية', dir: 'ltr', region: 'europe', code: 'DE' },
  { id: 'it', nativeName: 'Italiano', arabicName: 'الإيطالية', dir: 'ltr', region: 'europe', code: 'IT' },
  { id: 'pt', nativeName: 'Português', arabicName: 'البرتغالية', dir: 'ltr', region: 'europe', code: 'PT' },
  { id: 'ru', nativeName: 'Русский', arabicName: 'الروسية', dir: 'ltr', region: 'europe', code: 'RU' },
  { id: 'zh', nativeName: '中文 (简体)', arabicName: 'الصينية المبسطة', dir: 'ltr', region: 'asia', code: 'ZH' },
  { id: 'ja', nativeName: '日本語', arabicName: 'اليابانية', dir: 'ltr', region: 'asia', code: 'JA' },
  { id: 'ko', nativeName: '한국어', arabicName: 'الكورية', dir: 'ltr', region: 'asia', code: 'KO' },
  { id: 'hi', nativeName: 'हिन्दी', arabicName: 'الهندية', dir: 'ltr', region: 'asia', code: 'HI' },
  { id: 'ur', nativeName: 'اردو', arabicName: 'الأردية', dir: 'rtl', region: 'asia', code: 'UR' },
  { id: 'fa', nativeName: 'فارسی', arabicName: 'الفارسية', dir: 'rtl', region: 'asia', code: 'FA' },
  { id: 'id', nativeName: 'Bahasa Indonesia', arabicName: 'الإندونيسية', dir: 'ltr', region: 'asia', code: 'ID' },
  { id: 'ms', nativeName: 'Bahasa Melayu', arabicName: 'الملايوية', dir: 'ltr', region: 'asia', code: 'MS' },
  { id: 'sw', nativeName: 'Kiswahili', arabicName: 'السواحلية', dir: 'ltr', region: 'africa', code: 'SW' },
  { id: 'nl', nativeName: 'Nederlands', arabicName: 'الهولندية', dir: 'ltr', region: 'europe', code: 'NL' },
  { id: 'el', nativeName: 'Ελληνικά', arabicName: 'اليونانية', dir: 'ltr', region: 'europe', code: 'EL' },
  { id: 'bn', nativeName: 'বাংলা', arabicName: 'البنغالية', dir: 'ltr', region: 'asia', code: 'BN' },
  { id: 'ku', nativeName: 'کوردی', arabicName: 'الكردية', dir: 'rtl', region: 'arab', code: 'KU' },
];

export const DOWNLOADABLE_LANGUAGE_PACKS: AppLanguageEntry[] = [
  { id: 'th', nativeName: 'ภาษาไทย', arabicName: 'التايلاندية', dir: 'ltr', region: 'asia', code: 'TH', packSizeKb: 240 },
  { id: 'vi', nativeName: 'Tiếng Việt', arabicName: 'الفيتنامية', dir: 'ltr', region: 'asia', code: 'VI', packSizeKb: 220 },
  { id: 'pl', nativeName: 'Polski', arabicName: 'البولندية', dir: 'ltr', region: 'europe', code: 'PL', packSizeKb: 210 },
  { id: 'sv', nativeName: 'Svenska', arabicName: 'السويدية', dir: 'ltr', region: 'europe', code: 'SV', packSizeKb: 195 },
  { id: 'am', nativeName: 'አማርኛ', arabicName: 'الأمهرية', dir: 'ltr', region: 'africa', code: 'AM', packSizeKb: 230 },
  { id: 'tl', nativeName: 'Tagalog', arabicName: 'الفلبينية (تاغالوغ)', dir: 'ltr', region: 'asia', code: 'TL', packSizeKb: 190 },
  { id: 'ps', nativeName: 'پښتو', arabicName: 'البشتوية', dir: 'rtl', region: 'asia', code: 'PS', packSizeKb: 215 },
];

export function readCustomAppLanguages(): AppLanguageEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LANGUAGES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AppLanguageEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.nativeName === 'string')
    );
  } catch {
    return [];
  }
}

export function saveCustomAppLanguages(langs: AppLanguageEntry[]): void {
  try {
    localStorage.setItem(CUSTOM_LANGUAGES_STORAGE_KEY, JSON.stringify(langs));
  } catch {
    // Ignore storage error
  }
}

export function getAllAvailableAppLanguages(): AppLanguageEntry[] {
  const custom = readCustomAppLanguages();
  const seen = new Set<string>();
  const combined: AppLanguageEntry[] = [];
  for (const item of [...BUILTIN_APP_LANGUAGES, ...custom]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      combined.push(item);
    }
  }
  return combined;
}

export function resolveLanguageEntry(langId: string): AppLanguageEntry {
  const all = getAllAvailableAppLanguages();
  const found = all.find((item) => item.id === langId);
  if (found) return found;
  const isRtlFallback = /^(ar|fa|ur|ku|ps)/i.test(langId);
  return {
    id: langId || 'ar',
    nativeName: langId || 'العربية',
    arabicName: langId || 'العربية',
    dir: isRtlFallback ? 'rtl' : 'ltr',
    region: 'custom',
    code: (langId || 'AR').slice(0, 2).toUpperCase(),
  };
}

export function readStoredAppLanguage(): string {
  try {
    const direct = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (direct) return direct;
    const prefsRaw = localStorage.getItem('sari_x_settings_prefs_v1');
    if (prefsRaw) {
      const parsed = JSON.parse(prefsRaw);
      if (parsed?.currentLang && typeof parsed.currentLang === 'string') {
        return parsed.currentLang;
      }
    }
  } catch {
    // Ignore storage error
  }
  return 'ar';
}

export function applyDocumentLanguageDirection(langId: string): AppLanguageEntry {
  const entry = resolveLanguageEntry(langId);
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, entry.id);
  } catch {
    // Ignore storage error
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = entry.id;
    document.documentElement.dir = entry.dir;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LANGUAGE_CHANGED_EVENT, { detail: entry }));
  }
  return entry;
}
