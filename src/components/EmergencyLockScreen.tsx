import React, { useEffect, useState } from 'react';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';
import {
  SariEmergencyState,
  deactivateEmergencyLock,
  getOwnerPinLockoutRemainingSec,
  normalizeOwnerPin,
  recordSecurityFailure,
  verifyOwnerPinDetailed,
} from '../utils/emergencySystem.ts';
import {
  PRIVACY_POLICY_URL,
  openPrivacyPolicy,
  openWhatsAppChat,
} from '../utils/externalLinks.ts';

interface EmergencyLockScreenProps {
  emergencyState: SariEmergencyState;
  isOfficialOwner: boolean;
  onUnlocked: (nextState: SariEmergencyState) => void;
}

export const EmergencyLockScreen: React.FC<EmergencyLockScreenProps> = ({
  emergencyState,
  isOfficialOwner,
  onUnlocked,
}) => {
  const [tapRevealCount, setTapRevealCount] = useState(0);
  const [showRecoveryGate, setShowRecoveryGate] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockoutSec, setLockoutSec] = useState<number>(() => getOwnerPinLockoutRemainingSec());

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSec(getOwnerPinLockoutRemainingSec());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSec]);

  const handleVersionTap = () => {
    setTapRevealCount((prev) => {
      const next = prev + 1;
      if (next >= 5) {
        setShowRecoveryGate(true);
        return 0;
      }
      return next;
    });
  };

  const handleOwnerRecover = async () => {
    setErrorMsg(null);
    const remaining = getOwnerPinLockoutRemainingSec();
    if (remaining > 0) {
      setLockoutSec(remaining);
      setErrorMsg(`تم قفل التحقق مؤقتاً لمدة ${remaining} ثانية بسبب تكرار المحاولات الخاطئة.`);
      return;
    }

    const cleaned = normalizeOwnerPin(pinInput);
    if (!cleaned) {
      setErrorMsg('أدخل رمز المالك لاستعادة التشغيل.');
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyOwnerPinDetailed(cleaned);
      if (result.valid) {
        const restored = await deactivateEmergencyLock();
        setPinInput('');
        setLockoutSec(0);
        setShowRecoveryGate(false);
        onUnlocked(restored);
      } else {
        setPinInput('');
        recordSecurityFailure('بوابة استعادة الطوارئ', 'محاولة استعادة برمز مالك خاطئ');
        if (result.retryAfterSec > 0) {
          setLockoutSec(result.retryAfterSec);
          setErrorMsg(`تم قفل التحقق مؤقتاً لمدة ${result.retryAfterSec} ثانية بعد عدة محاولات خاطئة.`);
        } else {
          setErrorMsg('رمز المالك غير صحيح.');
        }
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const formattedTime = emergencyState.lockedAt
    ? new Date(emergencyState.lockedAt).toLocaleString('ar-YE', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      })
    : null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[220] bg-[#06080c] text-white flex flex-col items-center justify-center p-5 overflow-y-auto"
    >
      <div className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-3xl p-6 shadow-2xl space-y-5 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl bg-neutral-900 border border-amber-500/40 flex items-center justify-center">
            <SariXBrandEmblem size={42} glow={false} />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-black text-white">
              منصة ساري X متوقفة مؤقتاً
            </h1>
            <p className="text-xs font-bold text-amber-400">
              {emergencyState.triggeredBy === 'auto_security_shield'
                ? 'تم تفعيل وضع الحماية الوقائي الذكي'
                : 'أعمال الصيانة والتحديث الأمني الشامل'}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 text-xs text-neutral-200 leading-relaxed text-right space-y-2">
          <p>{emergencyState.lockReason}</p>
          {formattedTime && (
            <p className="text-[11px] text-neutral-400 font-mono">
              وقت التفعيل: {formattedTime}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 text-xs">
          <button
            type="button"
            onClick={() =>
              openWhatsAppChat(
                '730344734',
                'مرحباً فريق دعم ساري X، أحتاج إلى مساعدة بخصوص حالة الطوارئ.'
              )
            }
            className="w-full min-h-[44px] rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-emerald-400 font-bold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <i className="fa-brands fa-whatsapp text-sm" />
            <span>التواصل مع الدعم الرسمي</span>
          </button>

          <a
            href={PRIVACY_POLICY_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.preventDefault();
              openPrivacyPolicy(PRIVACY_POLICY_URL);
            }}
            className="w-full min-h-[44px] rounded-xl bg-neutral-900/60 hover:bg-neutral-900 border border-neutral-800 text-cyan-400 font-bold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <i className="fa-solid fa-shield-halved text-xs" />
            <span>سياسة الخصوصية وإخلاء المسؤولية</span>
          </a>
        </div>

        {(isOfficialOwner || showRecoveryGate) && (
          <div className="pt-3 border-t border-neutral-800 text-right space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-amber-400">
                بوابة استعادة المالك
              </span>
              {!showRecoveryGate && (
                <button
                  type="button"
                  onClick={() => setShowRecoveryGate(true)}
                  className="text-xs font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                >
                  إدخال رمز المالك لفتح التطبيق
                </button>
              )}
            </div>

            {showRecoveryGate && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    name="sari_emergency_owner_pin"
                    autoComplete="new-password"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    disabled={lockoutSec > 0}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleOwnerRecover();
                      }
                    }}
                    placeholder="أدخل رمز المالك السري..."
                    className="flex-1 min-h-[44px] bg-neutral-900 border border-neutral-700 disabled:opacity-50 rounded-xl px-3 py-2 text-sm text-white text-center font-mono tracking-widest focus:border-amber-400 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    aria-label={showPin ? 'إخفاء الرمز' : 'إظهار الرمز'}
                    className="min-h-[44px] px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-bold cursor-pointer shrink-0"
                  >
                    <i className={`fa-solid ${showPin ? 'fa-eye-slash' : 'fa-eye'}`} />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isVerifying || lockoutSec > 0}
                  onClick={handleOwnerRecover}
                  className="w-full min-h-[44px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-black font-black text-xs rounded-xl cursor-pointer transition"
                >
                  {lockoutSec > 0
                    ? `مقفل مؤقتاً (${lockoutSec} ثانية)`
                    : isVerifying
                    ? 'جارِ التحقق...'
                    : 'إلغاء وضع الطوارئ وتشغيل التطبيق'}
                </button>

                {errorMsg && (
                  <p className="text-xs font-bold text-rose-400 text-center">
                    {errorMsg}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleVersionTap}
          className="w-full pt-2 text-[11px] text-neutral-600 hover:text-neutral-500 font-mono cursor-default select-none"
        >
          Sari X Maintenance Shield · v3.0
        </button>
      </div>
    </div>
  );
};
