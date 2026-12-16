import React, { useEffect, useRef, useState } from "react";
import { SariXBrandEmblem } from "./SariXBrandEmblem.tsx";
import { audioService } from "../services/audioService.ts";
import { PRIVACY_POLICY_URL, openPrivacyPolicy } from "../utils/externalLinks.ts";

export interface SariAuthSession {
  phone: string;
  countryCode: string;
  email: string;
  displayName: string;
  handle: string;
  primaryMethod: "phone" | "email";
  completedAt: number;
}

export const SARI_AUTH_STORAGE_KEY = "sari_x_auth_session_v1";

const COUNTRY_PRESETS = [
  { code: "+967", label: "اليمن", flag: "🇾🇪" },
  { code: "+966", label: "السعودية", flag: "🇸🇦" },
  { code: "+971", label: "الإمارات", flag: "🇦🇪" },
  { code: "+965", label: "الكويت", flag: "🇰🇼" },
  { code: "+20", label: "مصر", flag: "🇪🇬" },
  { code: "+", label: "دولي", flag: "🌐" },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizePhoneDigits(raw: string): string {
  const ascii = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  return ascii.replace(/[^\d+]/g, "");
}

export function formatFullPhone(countryCode: string, localInput: string): string {
  const cleaned = normalizePhoneDigits(localInput);
  if (!cleaned) return "";
  if (cleaned.startsWith("+")) {
    return cleaned;
  }
  const strippedLeadingZero = cleaned.replace(/^0+/, "");
  if (countryCode === "+") {
    return "+" + cleaned;
  }
  return countryCode + " " + (strippedLeadingZero || cleaned);
}

export function readAuthSession(): SariAuthSession | null {
  try {
    const raw = localStorage.getItem(SARI_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SariAuthSession>;
    const rawPhone = typeof parsed.phone === "string" ? parsed.phone.trim() : "";
    const rawEmail = typeof parsed.email === "string" ? parsed.email.trim().toLowerCase() : "";
    const hasValidPhone = rawPhone.replace(/\D/g, "").length >= 7;
    const hasValidEmail = EMAIL_REGEX.test(rawEmail);

    if (!hasValidPhone && !hasValidEmail) {
      return null;
    }

    const emailPrefix = hasValidEmail
      ? rawEmail.split("@")[0]?.replace(/[^a-zA-Z0-9_]/g, "") || "SariUser"
      : "";
    const phoneDigits = rawPhone.replace(/\D/g, "");
    const fallbackHandle = hasValidEmail
      ? (emailPrefix.slice(0, 14) || "SariX") + "_" + (phoneDigits.slice(-4) || "0000")
      : "SariX_" + (phoneDigits.slice(-4) || "User");

    return {
      phone: hasValidPhone ? rawPhone : "",
      countryCode: typeof parsed.countryCode === "string" ? parsed.countryCode : "+967",
      email: hasValidEmail ? rawEmail : "",
      displayName:
        typeof parsed.displayName === "string" && parsed.displayName.trim()
          ? parsed.displayName.trim()
          : emailPrefix.slice(0, 24) || "عضو ساري X",
      handle:
        typeof parsed.handle === "string" && parsed.handle.trim()
          ? parsed.handle.trim()
          : fallbackHandle,
      primaryMethod:
        parsed.primaryMethod === "email" || (!hasValidPhone && hasValidEmail) ? "email" : "phone",
      completedAt: typeof parsed.completedAt === "number" ? parsed.completedAt : Date.now(),
    };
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

export const AuthPortalModal: React.FC<AuthPortalModalProps> = ({
  isOpen,
  isRequired,
  initialSession,
  onAuthenticated,
  onClose,
}) => {
  const [step, setStep] = useState<"primary" | "secondary">("primary");
  const [primaryMethod, setPrimaryMethod] = useState<"phone" | "email">(
    initialSession?.primaryMethod || (initialSession?.email && !initialSession?.phone ? "email" : "phone")
  );
  const [countryCode, setCountryCode] = useState(initialSession?.countryCode || "+967");
  const [phoneInput, setPhoneInput] = useState("");
  const [emailInput, setEmailInput] = useState(initialSession?.email || "");
  const [displayName, setDisplayName] = useState(initialSession?.displayName || "");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setStep("primary");
      setErrorMsg(null);
      setIsSubmitting(false);
      if (initialSession) {
        const preferred =
          initialSession.primaryMethod ||
          (!initialSession.phone && initialSession.email ? "email" : "phone");
        setPrimaryMethod(preferred);
        setCountryCode(initialSession.countryCode || "+967");
        const localPart = initialSession.phone
          ? initialSession.phone.replace(initialSession.countryCode, "").trim()
          : "";
        setPhoneInput(localPart || initialSession.phone || "");
        setEmailInput(initialSession.email || "");
        setDisplayName(initialSession.displayName || "");
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialSession]);

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      if (step === "secondary") {
        e.preventDefault();
        setErrorMsg(null);
        setStep("primary");
      } else if (!isRequired && onClose) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("sari:hardware-back", onHardwareBack);
    return () => window.removeEventListener("sari:hardware-back", onHardwareBack);
  }, [isOpen, step, isRequired, onClose]);

  if (!isOpen) return null;

  const secondaryMethod: "phone" | "email" = primaryMethod === "phone" ? "email" : "phone";

  const validatePhoneValue = (): { ok: boolean; fullPhone: string; digits: string; err?: string } => {
    const normalized = normalizePhoneDigits(phoneInput);
    const digitsOnly = normalized.replace(/\D/g, "");
    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
      return {
        ok: false,
        fullPhone: "",
        digits: "",
        err: "يرجى إدخال رقم جوال صحيح (7 أرقام محلية على الأقل أو رقم دولي).",
      };
    }
    return {
      ok: true,
      fullPhone: formatFullPhone(countryCode, phoneInput),
      digits: digitsOnly,
    };
  };

  const validateEmailValue = (): { ok: boolean; cleanedEmail: string; err?: string } => {
    const cleanedEmail = emailInput.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanedEmail)) {
      return {
        ok: false,
        cleanedEmail: "",
        err: "يرجى إدخال بريد إلكتروني صحيح مثل: name@example.com",
      };
    }
    return { ok: true, cleanedEmail };
  };

  const completeRegistration = (opts: { includeSecondary: boolean }) => {
    if (isSubmitting) return;
    setErrorMsg(null);

    let finalPhone = "";
    let finalEmail = "";
    let phoneDigits = "";

    if (primaryMethod === "phone") {
      const pCheck = validatePhoneValue();
      if (!pCheck.ok) {
        setErrorMsg(pCheck.err || "تحقق من رقم الجوال.");
        setStep("primary");
        return;
      }
      finalPhone = pCheck.fullPhone;
      phoneDigits = pCheck.digits;

      if (opts.includeSecondary && emailInput.trim()) {
        const eCheck = validateEmailValue();
        if (!eCheck.ok) {
          setErrorMsg(eCheck.err || "تحقق من البريد الإلكتروني.");
          return;
        }
        finalEmail = eCheck.cleanedEmail;
      }
    } else {
      const eCheck = validateEmailValue();
      if (!eCheck.ok) {
        setErrorMsg(eCheck.err || "تحقق من البريد الإلكتروني.");
        setStep("primary");
        return;
      }
      finalEmail = eCheck.cleanedEmail;

      if (opts.includeSecondary && phoneInput.trim()) {
        const pCheck = validatePhoneValue();
        if (!pCheck.ok) {
          setErrorMsg(pCheck.err || "تحقق من رقم الجوال.");
          return;
        }
        finalPhone = pCheck.fullPhone;
        phoneDigits = pCheck.digits;
      }
    }

    setIsSubmitting(true);
    audioService.playCelebrationSound();

    const emailPrefix = finalEmail
      ? finalEmail.split("@")[0]?.replace(/[^a-zA-Z0-9_]/g, "") || "SariUser"
      : "";
    const resolvedName =
      displayName.trim() || emailPrefix.slice(0, 24) || "عضو ساري X";
    const suffix = phoneDigits.slice(-4) || String(Date.now()).slice(-4);
    const resolvedHandle = emailPrefix
      ? (emailPrefix.slice(0, 14) || "SariX") + "_" + suffix
      : "SariX_" + suffix;

    const session: SariAuthSession = {
      phone: finalPhone,
      countryCode,
      email: finalEmail,
      displayName: resolvedName,
      handle: resolvedHandle,
      primaryMethod,
      completedAt: Date.now(),
    };

    saveAuthSession(session);
    onAuthenticated(session);
    setIsSubmitting(false);
  };

  const handlePrimarySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (primaryMethod === "phone") {
      const check = validatePhoneValue();
      if (!check.ok) {
        setErrorMsg(check.err || "تحقق من رقم الجوال.");
        return;
      }
    } else {
      const check = validateEmailValue();
      if (!check.ok) {
        setErrorMsg(check.err || "تحقق من البريد الإلكتروني.");
        return;
      }
    }
    audioService.playClickSound();
    setStep("secondary");
  };

  const handleSecondarySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    completeRegistration({ includeSecondary: true });
  };

  const renderPhoneInputBlock = (isOptional: boolean) => (
    <div className="space-y-3">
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
              className={
                "py-2 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer " +
                (countryCode === preset.code
                  ? "bg-cyan-500/20 border-cyan-400 text-cyan-300"
                  : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white")
              }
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
          {isOptional ? "رقم الجوال (اختياري — يمكنك تخطيه):" : "رقم الجوال:"}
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
            enterKeyHint={isOptional ? "done" : "next"}
            value={phoneInput}
            onChange={(e) => {
              setPhoneInput(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="77XXXXXXX / 50XXXXXXX"
            className="flex-1 min-w-0 bg-neutral-900 text-white placeholder-neutral-500 text-sm font-mono rounded-2xl px-4 py-3 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
            required={!isOptional}
          />
        </div>
      </div>
    </div>
  );

  const renderEmailInputBlock = (isOptional: boolean) => (
    <div>
      <label
        htmlFor="sari-onboarding-email"
        className="block text-xs font-bold text-neutral-300 mb-1.5"
      >
        {isOptional ? "البريد الإلكتروني (اختياري — يمكنك تخطيه):" : "البريد الإلكتروني:"}
      </label>
      <input
        id="sari-onboarding-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        enterKeyHint={isOptional ? "done" : "next"}
        dir="ltr"
        value={emailInput}
        onChange={(e) => {
          setEmailInput(e.target.value);
          if (errorMsg) setErrorMsg(null);
        }}
        placeholder="name@example.com"
        className="w-full bg-neutral-900 text-white placeholder-neutral-500 text-sm font-mono rounded-2xl px-4 py-3 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
        required={!isOptional}
      />
    </div>
  );

  const savedPrimarySummary =
    primaryMethod === "phone"
      ? formatFullPhone(countryCode, phoneInput)
      : emailInput.trim().toLowerCase();

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/92 backdrop-blur-xl p-4 overflow-y-auto"
    >
      <div className="w-full max-w-[420px] rounded-3xl bg-neutral-950 border border-neutral-800 shadow-[0_24px_80px_rgba(0,0,0,0.85)] p-5 sm:p-6 text-right my-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-neutral-800/90">
          <div className="flex items-center gap-2.5">
            <SariXBrandEmblem size={30} glow={true} glowColor="cyan" />
            <div>
              <h2 className="text-base font-black text-white leading-tight">
                {isRequired ? "الدخول إلى منصة ساري X" : "تحديث بيانات الجوال والبريد"}
              </h2>
              <p className="text-[11px] text-cyan-400 font-bold">
                {step === "primary"
                  ? "اختر وسيلة الدخول: الجوال أو البريد الإلكتروني"
                  : "إضافة " + (secondaryMethod === "email" ? "البريد الإلكتروني" : "رقم الجوال") + " (اختياري)"}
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

        {/* Step Indicator */}
        <div className="grid grid-cols-2 gap-2 mt-4 mb-4">
          <div
            className={
              "h-1.5 rounded-full transition-colors " +
              (step === "primary" ? "bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.65)]" : "bg-emerald-400")
            }
          />
          <div
            className={
              "h-1.5 rounded-full transition-colors " +
              (step === "secondary" ? "bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.65)]" : "bg-neutral-800")
            }
          />
        </div>

        {/* Honest Verification / Notification Status Notice */}
        <div className="mb-4 p-3 rounded-2xl bg-cyan-950/35 border border-cyan-500/35 text-[11px] text-cyan-100 leading-relaxed">
          <div className="flex items-center gap-1.5 font-black text-cyan-300 mb-0.5">
            <i className="fa-solid fa-circle-info text-xs" />
            <span>حالة التحقق والإشعارات:</span>
          </div>
          <p className="text-neutral-200">
            يتم حفظ وسيلة التواصل وتفعيل حسابك فوراً. لا توجد حالياً بوابة رسائل SMS أو خادم بريد خارجي مربوط، لذا{" "}
            <strong className="text-white">لن يُطلب منك انتظار رمز تحقق (OTP) أو رسالة تفعيل</strong>.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-2xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs font-bold leading-relaxed">
            <i className="fa-solid fa-circle-exclamation ml-1.5 text-rose-400" />
            {errorMsg}
          </div>
        )}

        {step === "primary" ? (
          <form onSubmit={handlePrimarySubmit} className="space-y-4">
            {/* Flexible Method Switcher: Phone OR Email */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-neutral-900 border border-neutral-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setPrimaryMethod("phone");
                  setErrorMsg(null);
                }}
                className={
                  "py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer " +
                  (primaryMethod === "phone"
                    ? "bg-cyan-500 text-black font-black shadow-md"
                    : "text-neutral-400 hover:text-white")
                }
              >
                <i className="fa-solid fa-mobile-screen-button text-xs" />
                <span>رقم الجوال فقط</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPrimaryMethod("email");
                  setErrorMsg(null);
                }}
                className={
                  "py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer " +
                  (primaryMethod === "email"
                    ? "bg-cyan-500 text-black font-black shadow-md"
                    : "text-neutral-400 hover:text-white")
                }
              >
                <i className="fa-solid fa-envelope text-xs" />
                <span>البريد الإلكتروني فقط</span>
              </button>
            </div>

            {primaryMethod === "phone"
              ? renderPhoneInputBlock(false)
              : renderEmailInputBlock(false)}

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
                enterKeyHint="next"
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="مثال: عبدالكريم ساري"
                className="w-full bg-neutral-900 text-white placeholder-neutral-500 text-sm rounded-2xl px-4 py-3 border border-neutral-800 focus:outline-hidden focus:border-cyan-500"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(6,182,212,0.3)] transition-all active:scale-98 cursor-pointer"
              >
                <span>
                  متابعة (أو تخطي {secondaryMethod === "email" ? "البريد" : "الجوال"})
                </span>
                <i className="fa-solid fa-arrow-left text-xs" />
              </button>

              <p className="text-[11px] text-neutral-400 text-center leading-relaxed pt-0.5">
                بمتابعة التسجيل، أنت توافق على{" "}
                <a
                  href={PRIVACY_POLICY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    openPrivacyPolicy(PRIVACY_POLICY_URL);
                  }}
                  className="text-cyan-400 hover:text-cyan-300 underline font-bold cursor-pointer"
                >
                  سياسة الخصوصية وإخلاء المسؤولية
                </a>
              </p>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSecondarySubmit} className="space-y-4">
            <div className="p-3 rounded-2xl bg-neutral-900/80 border border-emerald-500/35 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] text-emerald-400 font-bold block">
                  ✓ {primaryMethod === "phone" ? "رقم الجوال المحفوظ:" : "البريد المحفوظ:"}
                </span>
                <span dir="ltr" className="text-xs font-mono font-bold text-white inline-block truncate max-w-full">
                  {savedPrimarySummary}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep("primary");
                }}
                className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-[11px] font-bold cursor-pointer shrink-0"
              >
                تعديل
              </button>
            </div>

            <p className="text-[11px] text-neutral-300 leading-relaxed">
              هل ترغب في إضافة{" "}
              <strong className="text-white">
                {secondaryMethod === "email" ? "البريد الإلكتروني" : "رقم الجوال"}
              </strong>{" "}
              الآن؟ يمكنك تخطي هذه الخطوة مؤقتاً وإضافتها لاحقاً من الملف الشخصي أو الإعدادات.
            </p>

            {secondaryMethod === "email"
              ? renderEmailInputBlock(true)
              : renderPhoneInputBlock(true)}

            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-black font-black text-sm flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(6,182,212,0.3)] transition-all active:scale-98 cursor-pointer"
              >
                <i className="fa-solid fa-check text-xs" />
                <span>تأكيد والدخول إلى ساري X</span>
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStep("primary");
                  }}
                  className="col-span-1 py-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 font-bold text-xs cursor-pointer"
                >
                  رجوع
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => completeRegistration({ includeSecondary: false })}
                  className="col-span-2 py-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-cyan-300 font-bold text-xs cursor-pointer"
                >
                  تخطي الآن والإضافة لاحقاً →
                </button>
              </div>

              <p className="text-[11px] text-neutral-400 text-center leading-relaxed pt-1">
                بمتابعة التسجيل، أنت توافق على{" "}
                <a
                  href={PRIVACY_POLICY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    openPrivacyPolicy(PRIVACY_POLICY_URL);
                  }}
                  className="text-cyan-400 hover:text-cyan-300 underline font-bold cursor-pointer"
                >
                  سياسة الخصوصية وإخلاء المسؤولية
                </a>
              </p>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
