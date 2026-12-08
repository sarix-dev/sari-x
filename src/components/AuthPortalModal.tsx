import React, { useEffect, useState } from 'react';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import { audioService } from '../services/audioService.ts';

export interface SariAuthSession {
  phone: string;
  countryCode: string;
  email: string;
  displayName: string;
  handle: string;
  completedAt: number;
}

export const SARI_AUTH_STORAGE_KEY = 'sari_x_auth_session_v1';

const COUNTRY_PRESETS = [
  { code: '+967', label: 'اليمن', flag: '🇾🇪' },
  { code: '+966', label: 'السعودية', flag: '🇸🇦' },
  { code: '+971', label: 'الإمارات', flag: '🇦🇪' },
  { code: '+965', label: 'الكويت', flag: '🇰🇼' },
  { code: '+20', label: 'مصر', flag: '🇪🇬' },
  { code: '+', label: 'دولي', flag: '🌐' },
];

export function readAuthSession(): SariAuthSession | null {
  try {
    const raw = localStorage.getItem(SARI_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SariAuthSession>;
    if (
      typeof parsed.phone === 'string' &&
      parsed.phone.trim().length >= 8 &&
      typeof parsed.email === 'string' &&
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(parsed.email.trim())
    ) {
      return {
        phone: parsed.phone.trim(),
        countryCode: typeof parsed.countryCode === 'string' ? parsed.countryCode : '+967',
        email: parsed.email.trim().toLowerCase(),
        displayName:
          typeof parsed.displayName === 'string' && parsed.displayName.trim()
            ? parsed.displayName.trim()
            : 'عضو ساري X',
        handle:
          typeof parsed.handle === 'string' && parsed.handle.trim()
            ? parsed.handle.trim()
            : `SariX_${parsed.phone.replace(/\D/g, '').slice(-4) || 'User'}`,
        completedAt: typeof parsed.completedAt === 'number' ? parsed.completedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: SariAuthSession): void {
  try {
    localStorage.setItem(SARI_AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem(SARI_AUTH_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

interface AuthPortalModalProps {
  isOpen: boolean;
  isRequired: boolean;
  initialSession?: SariAuthSession | null;
  onAuthenticated: (session: SariAuthSession) => void;
  onClose?: () => void;
}

function normalizePhoneDigits(raw: string): string {
  // Convert Arabic-Indic / Eastern Arabic digits to ASCII first
  const ascii = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  return ascii.replace(/[^\d+]/g, '');
}

function formatFullPhone(countryCode: string, localInput: string): string {
  const cleaned = normalizePhoneDigits(localInput);
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  const strippedLeadingZero = cleaned.replace(/^0+/, '');
  if (countryCode === '+') {
    return `+${cleaned}`;
  }
  return `${countryCode} ${strippedLeadingZero || cleaned}`;
}

export const AuthPortalModal: React.FC<AuthPortalModalProps> = ({
  isOpen,
  isRequired,
  initialSession,
  onAuthenticated,
  onClose,
}) => {
  const [step, setStep] = useState<'phone' | 'email'>('phone');
  const [countryCode, setCountryCode] = useState(initialSession?.countryCode || '+967');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState(initialSession?.email || '');
  const [displayName, setDisplayName] = useState(initialSession?.displayName || '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep('phone');
    setErrorMsg(null);
    setIsSubmitting(false);
    if (initialSession) {
      setCountryCode(initialSession.countryCode || '+967');
      const localPart = initialSession.phone.replace(initialSession.countryCode, '').trim();
      setPhoneInput(localPart || initialSession.phone);
      setEmailInput(initialSession.email || '');
      setDisplayName(initialSession.displayName || '');
    }
  }, [isOpen, initialSession]);

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      if (step === 'email') {
        e.preventDefault();
        setErrorMsg(null);
        setStep('phone');
      } else if (!isRequired && onClose) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('sari:hardware-back', onHardwareBack);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack);
  }, [isOpen, step, isRequired, onClose]);

  if (!isOpen) return null;

  const scrollFieldIntoView = (el: HTMLElement | null) => {
    if (!el) return;
    window.setTimeout(() => {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 180);
  };

  const handlePhoneStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const digitsOnly = normalizePhoneDigits(phoneInput).replace(/\D/g, '');
    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
      setErrorMsg('يرجى إدخال رقم هاتف صحيح (7 أرقام محلية على الأقل أو رقم دولي).');
      return;
    }
    audioService.playClickSound();
    setStep('email');
  };

  const handleEmailStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const cleanedEmail = emailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      setErrorMsg('يرجى إدخال بريد إلكتروني صحيح مثل: name@example.com');
      return;
    }

    const fullPhone = formatFullPhone(countryCode, phoneInput);
    const phoneDigits = fullPhone.replace(/\D/g, '');
    if (phoneDigits.length < 8) {
      setErrorMsg('رقم الهاتف غير مكتمل، يرجى التحقق منه.');
      setStep('phone');
      return;
    }

    setIsSubmitting(true);
    audioService.playCelebrationSound();

    const emailPrefix = cleanedEmail.split('@')[0]?.replace(/[^a-zA-Z0-9_]/g, '') || 'SariUser';
    const resolvedName =
      displayName.trim() || emailPrefix.slice(0, 24) || 'عضو ساري X';
    const suffix = phoneDigits.slice(-4) || '2026';
    const resolvedHandle = `${emailPrefix.slice(0, 14) || 'SariX'}_${suffix}`;

    const session: SariAuthSession = {
      phone: fullPhone,
      countryCode,
      email: cleanedEmail,
      displayName: resolvedName,
      handle: resolvedHandle,
      completedAt: Date.now(),
    };

    saveAuthSession(session);
    onAuthenticated(session);
    setIsSubmitting(false);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/92 backdrop-blur-xl p-4 overflow-y-auto"
    >
      <div className="w-full max-w-[410px] rounded-3xl bg-neutral-950 border border-neutral-800 shadow-[0_24px_80px_rgba(0,0,0,0.85)] p-5 sm:p-6 text-right my-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-neutral-800/90">
          <div className="flex items-center gap-2.5">
            <SariXBrandEmblem size={30} glow={true} glowColor="cyan" />
            <div>
              <h2 className="text-base font-black text-white leading-tight">
                {isRequired ? 'تفعيل حسابك في ساري X' : 'تحديث بيانات الدخول'}
              </h2>
              <p className="text-[11px] text-cyan-400 font-bold">
                {step === 'phone'
                  ? 'الخطوة 1 من 2 · تسجيل رقم الهاتف'
                  : 'الخطوة 2 من 2 · ربط البريد الإلكتروني'}
              </p>
            </div>
          </div>

          {!isRequired && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="w-8 h-8 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* 2-Step Progress Indicator */}
        <div className="grid grid-cols-2 gap-2 mt-4 mb-5">
          <div
            className={`h-1.5 rounded-full transition-colors ${
              step === 'phone' ? 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.65)]' : 'bg-emerald-400'
            }`}
          />
          <div
            className={`h-1.5 rounded-full transition-colors ${
              step === 'email' ? 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.65)]' : 'bg-neutral-800'
            }`}
          />
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-2xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs font-bold leading-relaxed">
            <i className="fa-solid fa-circle-exclamation ml-1.5 text-rose-400" />
            {errorMsg}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handlePhoneStepSubmit} className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-neutral-900/75 border border-neutral-800/90">
              <p className="text-xs text-neutral-300 leading-relaxed">
                أهلاً بك في منصة <strong className="text-white">ساري X</strong>. أدخل رقم هاتفك أولاً لربط هويتك ومزامنة منشوراتك وتفاعلاتك مع جميع المستخدمين.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-300 mb-2">
                مفتاح الدولة:
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {COUNTRY_PRESETS.map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => {
                      setCountryCode(preset.code);
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      countryCode === preset.code
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <span>{preset.flag}</span>
                    <span dir="ltr" className="font-mono">
                      {preset.code}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="sari-onboarding-phone"
                className="block text-xs font-bold text-neutral-300 mb-1.5"
              >
                رقم الهاتف:
              </label>
              <div className="flex items-center gap-2" dir="ltr">
                <span className="px-3 py-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-cyan-400 font-mono text-sm font-black shrink-0">
                  {countryCode}
                </span>
                <input
                  id="sari-onboarding-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                  placeholder="77XXXXXXX / 50XXXXXXX"
                  className="flex-1 min-w-0 bg-neutral-900 text-white placeholder-neutral-500 text-sm font-mono rounded-2xl px-4 py-3 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(6,182,212,0.3)] transition-all active:scale-98 cursor-pointer"
            >
              <span>التالي: البريد الإلكتروني</span>
              <i className="fa-solid fa-arrow-left text-xs" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleEmailStepSubmit} className="space-y-4">
            <div className="p-3 rounded-2xl bg-neutral-900/80 border border-emerald-500/35 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] text-emerald-400 font-bold block">
                  ✓ رقم الهاتف المعتمد:
                </span>
                <span dir="ltr" className="text-xs font-mono font-bold text-white inline-block">
                  {formatFullPhone(countryCode, phoneInput)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep('phone');
                }}
                className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-[11px] font-bold cursor-pointer shrink-0"
              >
                تعديل
              </button>
            </div>

            <div>
              <label
                htmlFor="sari-onboarding-email"
                className="block text-xs font-bold text-neutral-300 mb-1.5"
              >
                البريد الإلكتروني (مطلوب):
              </label>
              <input
                id="sari-onboarding-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                enterKeyHint="next"
                dir="ltr"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                placeholder="name@example.com"
                className="w-full bg-neutral-900 text-white placeholder-neutral-500 text-sm font-mono rounded-2xl px-4 py-3 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
                required
              />
            </div>

            <div>
              <label
                htmlFor="sari-onboarding-name"
                className="block text-xs font-bold text-neutral-300 mb-1.5"
              >
                الاسم الظاهر في المنصة (اختياري):
              </label>
              <input
                id="sari-onboarding-name"
                type="text"
                autoComplete="name"
                enterKeyHint="done"
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                onFocus={(e) => scrollFieldIntoView(e.currentTarget)}
                placeholder="مثال: عبدالكريم ساري"
                className="w-full bg-neutral-900 text-white placeholder-neutral-500 text-sm rounded-2xl px-4 py-3 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep('phone');
                }}
                className="col-span-1 py-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 font-bold text-xs cursor-pointer"
              >
                رجوع
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="col-span-2 py-3.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-black font-black text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(6,182,212,0.3)] transition-all active:scale-98 cursor-pointer"
              >
                <i className="fa-solid fa-check text-xs" />
                <span>تأكيد والدخول إلى ساري X</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
