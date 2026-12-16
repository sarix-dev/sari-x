import React, { useEffect, useState } from "react";
import { SariRestrictedGateManager } from "./SariRestrictedGateManager.tsx";
import { SariCompliantAutoGates } from "./SariCompliantAutoGates.tsx";
import { SariSafePartnershipAndGates } from "./SariSafePartnershipAndGates.tsx";
import { SariZeroBanEngine } from "./SariZeroBanEngine.tsx";
import {
  CENTRAL_EMERGENCY_CONFIG,
  DEFAULT_EMERGENCY_REASON,
  DEFAULT_OWNER_PIN,
  EMERGENCY_STATE_EVENT,
  SariEmergencyState,
  activateEmergencyLock,
  deactivateEmergencyLock,
  fetchCentralEmergencyState,
  getOwnerPinLockoutRemainingSec,
  normalizeOwnerPin,
  pushCentralEmergencyState,
  readEmergencyState,
  recordSecurityFailure,
  resetSecurityFailures,
  syncUpdatedOwnerPinToServer,
  verifyOwnerPinDetailed,
  writeStoredOwnerPin,
} from "../utils/emergencySystem.ts";
import {
  DEFAULT_WALLET_PRICING_CONFIG,
  OwnerWalletPricingConfig,
  WALLET_CURRENCY_OPTIONS,
  readWalletPricingConfig,
  saveWalletPricingConfig,
} from "../utils/walletConfig.ts";

export interface OwnerQuickConfig {
  ownerPin: string;
  isUnlocked: boolean;
  walletCapUsd: number;
  commissionPercent: number;
  emergencyFreeze: boolean;
  announcementBanner: string;
  enableLiveCategories: boolean;
  enableInternalWallet: boolean;
}

export interface OwnerAuditLog {
  id: string;
  action: string;
  time: string;
}

export const OWNER_STORAGE_KEY = "sari_x_owner_quick_panel_v1";
export const OWNER_CONFIG_EVENT = "sari_x_owner_config_updated";

export const DEFAULT_OWNER_CONFIG: OwnerQuickConfig = {
  ownerPin: DEFAULT_OWNER_PIN,
  isUnlocked: false,
  walletCapUsd: 500,
  commissionPercent: 5,
  emergencyFreeze: false,
  announcementBanner: "مرحباً بكم في منصة ساري X — الفخامة والتقنية والبث المباشر",
  enableLiveCategories: true,
  enableInternalWallet: true,
};

export const readOwnerQuickConfig = (): OwnerQuickConfig => {
  try {
    const saved = localStorage.getItem(OWNER_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const rawPin = parsed?.config?.ownerPin;
      const cleanPin = typeof rawPin === "string" ? normalizeOwnerPin(rawPin) : "";
      return {
        ...DEFAULT_OWNER_CONFIG,
        ...(parsed.config || {}),
        ownerPin: cleanPin.length >= 4 ? cleanPin : DEFAULT_OWNER_PIN,
        isUnlocked: false,
      };
    }
  } catch {
    // Ignore storage error
  }
  return DEFAULT_OWNER_CONFIG;
};

interface SariOwnerQuickPanelProps {
  onRequestCloseGate?: () => void;
}

export const SariOwnerQuickPanel: React.FC<SariOwnerQuickPanelProps> = ({
  onRequestCloseGate,
}) => {
  const [config, setConfig] = useState<OwnerQuickConfig>(() => readOwnerQuickConfig());
  const [emergencyState, setEmergencyState] = useState<SariEmergencyState>(() =>
    readEmergencyState()
  );

  const [logs, setLogs] = useState<OwnerAuditLog[]>(() => {
    try {
      const saved = localStorage.getItem(OWNER_STORAGE_KEY);
      if (saved) return JSON.parse(saved).logs ?? [];
    } catch {
      // Ignore storage error
    }
    return [];
  });

  const [pinInput, setPinInput] = useState<string>("");
  const [showPinInput, setShowPinInput] = useState<boolean>(false);
  const [isVerifyingPin, setIsVerifyingPin] = useState<boolean>(false);
  const [lockoutSec, setLockoutSec] = useState<number>(() => getOwnerPinLockoutRemainingSec());

  const [newPinInput, setNewPinInput] = useState<string>("");
  const [showNewPinInput, setShowNewPinInput] = useState<boolean>(false);

  const [lockReasonInput, setLockReasonInput] = useState<string>(
    () => readEmergencyState().lockReason || DEFAULT_EMERGENCY_REASON
  );
  const [confirmEmergencyStep, setConfirmEmergencyStep] = useState<boolean>(false);
  const [isUpdatingEmergency, setIsUpdatingEmergency] = useState<boolean>(false);

  const [ownerGateView, setOwnerGateView] = useState<
    "zero_ban" | "safe_partners" | "compliant_five" | "quick_two"
  >("zero_ban");
  const [walletPricing, setWalletPricing] = useState<OwnerWalletPricingConfig>(() =>
    readWalletPricingConfig()
  );
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        OWNER_STORAGE_KEY,
        JSON.stringify({
          config: { ...config, isUnlocked: false },
          logs,
        })
      );
      window.dispatchEvent(new Event(OWNER_CONFIG_EVENT));
    } catch {
      // Ignore storage error
    }
  }, [config, logs]);

  useEffect(() => {
    fetchCentralEmergencyState().then((remote) => {
      if (remote) {
        setEmergencyState(remote);
        setLockReasonInput(remote.lockReason || DEFAULT_EMERGENCY_REASON);
      }
    });
    const onEmergencyUpdate = () => {
      const latest = readEmergencyState();
      setEmergencyState(latest);
    };
    window.addEventListener(EMERGENCY_STATE_EVENT, onEmergencyUpdate);
    window.addEventListener("storage", onEmergencyUpdate);
    return () => {
      window.removeEventListener(EMERGENCY_STATE_EVENT, onEmergencyUpdate);
      window.removeEventListener("storage", onEmergencyUpdate);
    };
  }, []);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSec(getOwnerPinLockoutRemainingSec());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSec]);

  const addAuditLog = (action: string) => {
    const entry: OwnerAuditLog = {
      id: "OWN-" + Date.now().toString().slice(-5),
      action,
      time: new Date().toLocaleTimeString("ar-YE", { hour: "2-digit", minute: "2-digit" }),
    };
    setLogs((prev) => [entry, ...prev.slice(0, 19)]);
  };

  const handleUnlock = async () => {
    setMessage(null);
    const remaining = getOwnerPinLockoutRemainingSec();
    if (remaining > 0) {
      setLockoutSec(remaining);
      setMessage({
        text: "تم إيقاف التحقق مؤقتاً لمدة " + remaining + " ثانية بسبب تكرار المحاولات الخاطئة.",
        error: true,
      });
      return;
    }

    const entered = normalizeOwnerPin(pinInput);
    if (!entered) {
      setMessage({ text: "يرجى إدخال رمز المالك أولاً.", error: true });
      return;
    }

    setIsVerifyingPin(true);
    try {
      const result = await verifyOwnerPinDetailed(entered);
      if (result.valid) {
        const syncedState = resetSecurityFailures("تم التحقق من رمز المالك وفتح لوحة النظام");
        setEmergencyState(syncedState);
        setLockoutSec(0);
        setConfig((prev) => ({
          ...prev,
          isUnlocked: true,
        }));
        setPinInput("");
        addAuditLog("تم فتح لوحة تحكم المالك بنجاح");
        setMessage({ text: "تم التحقق وفتح لوحة تحكم المالك." });
      } else {
        setPinInput("");
        const secResult = recordSecurityFailure("لوحة المالك السرية", "إدخال رمز مالك خاطئ");
        setEmergencyState(secResult.state);
        addAuditLog("محاولة دخول غير مصرح بها إلى لوحة المالك");
        if (result.retryAfterSec > 0) {
          setLockoutSec(result.retryAfterSec);
        }
        setMessage({
          text: secResult.autoLocked
            ? "تم تفعيل الإيقاف الوقائي التلقائي بسبب تكرار الرمز الخاطئ."
            : result.retryAfterSec > 0
            ? "تم قفل التحقق مؤقتاً لمدة " + result.retryAfterSec + " ثانية بعد عدة محاولات خاطئة."
            : "رمز المالك غير صحيح.",
          error: true,
        });
      }
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const handleLockPanel = () => {
    setConfig((prev) => ({ ...prev, isUnlocked: false }));
    setPinInput("");
    setNewPinInput("");
    setConfirmEmergencyStep(false);
    addAuditLog("تم قفل لوحة تحكم المالك وإغلاق الجلسة");
    onRequestCloseGate?.();
  };

  const handleUpdatePin = async () => {
    setMessage(null);
    const cleanPin = normalizeOwnerPin(newPinInput);
    if (cleanPin.length < 4) {
      setMessage({ text: "اختر رمزاً سرياً للمالك من 4 أرقام أو أكثر.", error: true });
      return;
    }
    const previousPin = normalizeOwnerPin(config.ownerPin || DEFAULT_OWNER_PIN) || DEFAULT_OWNER_PIN;
    writeStoredOwnerPin(cleanPin);
    setConfig((prev) => ({ ...prev, ownerPin: cleanPin }));
    setNewPinInput("");
    await syncUpdatedOwnerPinToServer(previousPin, cleanPin);
    addAuditLog("تم تحديث رمز المالك بنجاح");
    setMessage({ text: "تم حفظ رمز المالك الجديد بأمان وتحديثه في النظام المركزي." });
  };

  const handleResetDefaultPin = async () => {
    const previousPin = normalizeOwnerPin(config.ownerPin || DEFAULT_OWNER_PIN) || DEFAULT_OWNER_PIN;
    writeStoredOwnerPin(DEFAULT_OWNER_PIN);
    setConfig((prev) => ({ ...prev, ownerPin: DEFAULT_OWNER_PIN }));
    setNewPinInput("");
    await syncUpdatedOwnerPinToServer(previousPin, DEFAULT_OWNER_PIN);
    addAuditLog("استعادة رمز المالك الأساسي");
    setMessage({ text: "تمت استعادة رمز المالك الأساسي بنجاح." });
  };

  const handleConfirmActivateEmergency = async () => {
    setIsUpdatingEmergency(true);
    try {
      const next = await activateEmergencyLock(lockReasonInput, "owner_manual");
      setEmergencyState(next);
      setConfirmEmergencyStep(false);
      addAuditLog("تفعيل وضع الطوارئ وإيقاف التطبيق العام");
      setMessage({ text: "تم تفعيل وضع الطوارئ وإيقاف التطبيق لجميع المستخدمين فوراً." });
    } finally {
      setIsUpdatingEmergency(false);
    }
  };

  const handleDeactivateEmergency = async () => {
    setIsUpdatingEmergency(true);
    try {
      const next = await deactivateEmergencyLock();
      setEmergencyState(next);
      setConfirmEmergencyStep(false);
      addAuditLog("إلغاء وضع الطوارئ وإعادة تشغيل التطبيق");
      setMessage({ text: "تم إلغاء وضع الطوارئ وإعادة تشغيل التطبيق بنجاح." });
    } finally {
      setIsUpdatingEmergency(false);
    }
  };

  const handleToggleAutoProtect = async (enabled: boolean) => {
    const nextState: SariEmergencyState = {
      ...emergencyState,
      autoProtectEnabled: enabled,
      updatedAt: Date.now(),
    };
    const saved = await pushCentralEmergencyState(nextState);
    setEmergencyState(saved);
    addAuditLog(enabled ? "تفعيل درع الحماية الذكي التلقائي" : "إيقاف درع الحماية الذكي التلقائي");
  };

  const handleResetSecurityAlerts = async () => {
    const cleaned = resetSecurityFailures("تصفير عداد التنبيهات من لوحة المالك");
    const saved = await pushCentralEmergencyState(cleaned);
    setEmergencyState(saved);
    addAuditLog("تصفير عداد محاولات الاختراق");
    setMessage({ text: "تم تصفير سجل التنبيهات الأمنية بنجاح." });
  };

  if (!config.isUnlocked) {
    return (
      <div className="bg-zinc-950 text-white p-4 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-3.5 text-right">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
          <div>
            <h3 className="text-sm font-black text-amber-400">إعدادات النظام المتقدمة (المالك)</h3>
            <p className="text-[11px] text-zinc-400">بوابة محمية للوصول الإداري ونظام الطوارئ</p>
          </div>
          <i className="fa-solid fa-shield-halved text-amber-400 text-base" />
        </div>

        <div className="space-y-2.5">
          <label className="block text-[11px] text-zinc-300 font-bold">
            رمز المالك السري
          </label>
          <div className="flex items-center gap-2">
            <input
              type={showPinInput ? "text" : "password"}
              inputMode="numeric"
              name="sari_owner_gate_code"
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
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleUnlock();
                }
              }}
              placeholder="أدخل رمز المالك السري..."
              className="flex-1 min-h-[44px] bg-zinc-900 border border-zinc-700 disabled:opacity-50 rounded-xl px-3 py-2 text-sm text-white text-center font-mono tracking-widest focus:border-amber-400 focus:outline-hidden"
            />
            <button
              type="button"
              onClick={() => setShowPinInput((prev) => !prev)}
              aria-label={showPinInput ? "إخفاء الرمز" : "إظهار الرمز"}
              className="min-h-[44px] px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs font-bold cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <i className={"fa-solid " + (showPinInput ? "fa-eye-slash" : "fa-eye")} />
              <span>{showPinInput ? "إخفاء" : "إظهار"}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isVerifyingPin || lockoutSec > 0}
            onClick={handleUnlock}
            className="w-full min-h-[44px] bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-black py-2.5 rounded-xl text-xs transition cursor-pointer"
          >
            {lockoutSec > 0
              ? "مقفل مؤقتاً (" + lockoutSec + " ثانية)"
              : isVerifyingPin
              ? "جارِ التحقق..."
              : "تحقق وفتح لوحة المالك"}
          </button>
        </div>

        {message && (
          <p className={"text-xs font-bold " + (message.error ? "text-rose-400" : "text-emerald-400")}>
            {message.text}
          </p>
        )}
      </div>
    );
  }

  return (
    <section className="bg-zinc-950 text-white p-4 rounded-2xl border border-amber-500/40 max-w-md mx-auto space-y-4 text-right">
      <div className="flex items-center justify-between bg-zinc-900 p-3 rounded-xl border border-zinc-800">
        <div>
          <h3 className="text-sm font-black text-amber-400">لوحة تحكم المالك (ساري X)</h3>
          <p className="text-[11px] text-zinc-400">إدارة الطوارئ، الأمان المركزي، وضوابط المنصة</p>
        </div>
        <button
          type="button"
          onClick={handleLockPanel}
          className="min-h-[38px] bg-zinc-800 hover:bg-zinc-700 text-amber-300 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
        >
          قفل اللوحة
        </button>
      </div>

      {/* نظام الطوارئ الذكي وإيقاف التطبيق العام */}
      <div
        className={
          "p-3.5 rounded-xl border space-y-3 " +
          (emergencyState.isEmergencyLocked
            ? "bg-rose-950/35 border-rose-500/60"
            : "bg-zinc-900/80 border-zinc-800")
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="text-xs font-black text-white flex items-center gap-1.5">
              <i
                className={
                  "fa-solid fa-power-off " +
                  (emergencyState.isEmergencyLocked ? "text-rose-400" : "text-amber-400")
                }
              />
              <span>نظام الطوارئ الذكي وإيقاف التطبيق العام</span>
            </h4>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              الحالة الحالية:{" "}
              <span
                className={
                  "font-bold " +
                  (emergencyState.isEmergencyLocked ? "text-rose-300" : "text-emerald-400")
                }
              >
                {emergencyState.isEmergencyLocked
                  ? "وضع الطوارئ مُفعّل (التطبيق متوقف للجميع)"
                  : "الوضع الطبيعي (التطبيق يعمل للجميع)"}
              </span>
            </p>
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-zinc-300 font-bold mb-1">
            رسالة شاشة الصيانة والإيقاف للمستخدمين
          </label>
          <textarea
            rows={2}
            value={lockReasonInput}
            onChange={(e) => setLockReasonInput(e.target.value)}
            placeholder="مثال: التطبيق متوقف مؤقتاً للصيانة وتحديث الأمان..."
            className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-hidden resize-none"
          />
        </div>

        {!emergencyState.isEmergencyLocked ? (
          !confirmEmergencyStep ? (
            <button
              type="button"
              disabled={isUpdatingEmergency}
              onClick={() => setConfirmEmergencyStep(true)}
              className="w-full min-h-[44px] bg-rose-600 hover:bg-rose-500 text-white font-black text-xs rounded-xl py-2.5 px-3 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <i className="fa-solid fa-triangle-exclamation" />
              <span>تفعيل وضع الطوارئ وإيقاف التطبيق مؤقتاً</span>
            </button>
          ) : (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/70 space-y-2.5">
              <p className="text-xs font-bold text-rose-100 leading-relaxed">
                تأكيد الإيقاف الفوري: سيظهر تنبيه الصيانة لجميع المستخدمين ولن يُفتح التطبيق إلا عبر بوابة استعادة المالك.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isUpdatingEmergency}
                  onClick={handleConfirmActivateEmergency}
                  className="flex-1 min-h-[42px] bg-rose-500 hover:bg-rose-400 text-white font-black text-xs rounded-lg cursor-pointer"
                >
                  {isUpdatingEmergency ? "جارِ الإيقاف..." : "تأكيد الإيقاف الآن"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmEmergencyStep(false)}
                  className="min-h-[42px] px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )
        ) : (
          <button
            type="button"
            disabled={isUpdatingEmergency}
            onClick={handleDeactivateEmergency}
            className="w-full min-h-[44px] bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs rounded-xl py-2.5 px-3 flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <i className="fa-solid fa-circle-check" />
            <span>
              {isUpdatingEmergency
                ? "جارِ الاستعادة..."
                : "إلغاء وضع الطوارئ وإعادة تشغيل التطبيق"}
            </span>
          </button>
        )}

        {/* الحماية الذكية التلقائية ومراقبة الاختراق */}
        <div className="pt-2.5 border-t border-zinc-800/80 space-y-2 text-xs">
          <label className="flex items-center justify-between gap-2 cursor-pointer min-h-[36px]">
            <div>
              <span className="font-bold text-zinc-100 block">
                درع الحماية الذكي (الإيقاف التلقائي عند الاشتباه)
              </span>
              <span className="text-[10px] text-zinc-400">
                يراقب محاولات الدخول الخاطئة ({emergencyState.failedAttemptsCount}/{emergencyState.failedThreshold})
              </span>
            </div>
            <input
              type="checkbox"
              checked={emergencyState.autoProtectEnabled}
              onChange={(e) => handleToggleAutoProtect(e.target.checked)}
              className="w-4 h-4 accent-amber-500 cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 bg-zinc-950/70 p-2 rounded-lg border border-zinc-800">
            <span className="truncate">المسار السحابي المركزي: {CENTRAL_EMERGENCY_CONFIG.cloudDocumentPath}</span>
            {emergencyState.failedAttemptsCount > 0 && (
              <button
                type="button"
                onClick={handleResetSecurityAlerts}
                className="text-amber-300 hover:text-amber-200 font-bold shrink-0 cursor-pointer"
              >
                تصفير العداد
              </button>
            )}
          </div>

          {emergencyState.securityLogs.length > 0 && (
            <div className="space-y-1 max-h-28 overflow-y-auto pt-1">
              {emergencyState.securityLogs.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2 bg-zinc-950/80 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-[10px]"
                >
                  <span
                    className={
                      item.severity === "critical"
                        ? "text-rose-300 font-bold"
                        : item.severity === "resolved"
                        ? "text-emerald-300 font-bold"
                        : "text-amber-300"
                    }
                  >
                    {item.detail}
                  </span>
                  <span className="text-zinc-500 shrink-0 font-mono">
                    {new Date(item.timestamp).toLocaleTimeString("ar-YE", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* تغيير رمز المالك */}
      <div className="bg-zinc-900/70 p-3.5 rounded-xl border border-zinc-800 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <h4 className="font-black text-amber-400">تغيير رمز المالك</h4>
          <span className="text-[10px] text-zinc-400 font-mono">
            الرمز الحالي محفوظ بأمان ({config.ownerPin.length} خانات)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            type={showNewPinInput ? "text" : "password"}
            inputMode="numeric"
            name="sari_owner_new_pin"
            autoComplete="new-password"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            value={newPinInput}
            onChange={(e) => setNewPinInput(e.target.value)}
            placeholder="أدخل رمز المالك الجديد (4 خانات+)..."
            className="flex-1 min-h-[42px] bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white text-center font-mono tracking-widest focus:border-amber-400 focus:outline-hidden"
          />
          <button
            type="button"
            onClick={() => setShowNewPinInput((prev) => !prev)}
            className="min-h-[42px] px-2.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs cursor-pointer shrink-0"
            aria-label={showNewPinInput ? "إخفاء الرمز الجديد" : "إظهار الرمز الجديد"}
          >
            <i className={"fa-solid " + (showNewPinInput ? "fa-eye-slash" : "fa-eye")} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUpdatePin}
            className="flex-1 min-h-[40px] bg-amber-500 hover:bg-amber-400 text-black font-black px-3 rounded-lg text-xs cursor-pointer"
          >
            حفظ رمز المالك الجديد
          </button>
          <button
            type="button"
            onClick={handleResetDefaultPin}
            className="min-h-[40px] bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold px-3 rounded-lg text-[11px] cursor-pointer"
          >
            استعادة الأساسي
          </button>
        </div>
      </div>

      {/* مفاتيح التشغيل */}
      <div className="grid grid-cols-1 gap-2 bg-zinc-900/70 p-3 rounded-xl border border-zinc-800 text-xs">
        <label className="flex items-center justify-between cursor-pointer">
          <span>تفعيل المحفظة الداخلية</span>
          <input
            type="checkbox"
            checked={config.enableInternalWallet}
            onChange={(e) => {
              const val = e.target.checked;
              setConfig((prev) => ({ ...prev, enableInternalWallet: val }));
              addAuditLog((val ? "تفعيل" : "تعطيل") + " المحفظة الداخلية");
            }}
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer">
          <span>تفعيل تصنيفات البث المباشر</span>
          <input
            type="checkbox"
            checked={config.enableLiveCategories}
            onChange={(e) => {
              const val = e.target.checked;
              setConfig((prev) => ({ ...prev, enableLiveCategories: val }));
              addAuditLog((val ? "تفعيل" : "تعطيل") + " تصنيفات البث المباشر");
            }}
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer text-rose-300 font-semibold">
          <span>تجميد العمليات المالية الحساسة</span>
          <input
            type="checkbox"
            checked={config.emergencyFreeze}
            onChange={(e) => {
              const val = e.target.checked;
              setConfig((prev) => ({ ...prev, emergencyFreeze: val }));
              addAuditLog(val ? "تفعيل تجميد العمليات الحساسة" : "إلغاء تجميد العمليات الحساسة");
            }}
          />
        </label>
      </div>

      {/* تعديل الحدود والنسبة والبنر */}
      <div className="bg-zinc-900/70 p-3 rounded-xl border border-zinc-800 space-y-2.5 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">سقف المحفظة ($)</label>
            <input
              type="number"
              min="1"
              value={config.walletCapUsd}
              onChange={(e) => {
                const cap = Math.max(1, Number(e.target.value) || 500);
                setConfig((prev) => ({ ...prev, walletCapUsd: cap }));
              }}
              onBlur={() => addAuditLog("تحديث سقف المحفظة إلى " + config.walletCapUsd + "$")}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">عمولة التحويل (%)</label>
            <input
              type="number"
              min="0"
              max="50"
              step="0.5"
              value={config.commissionPercent}
              onChange={(e) => {
                const fee = Math.min(50, Math.max(0, Number(e.target.value) || 0));
                setConfig((prev) => ({ ...prev, commissionPercent: fee }));
              }}
              onBlur={() => addAuditLog("تحديث عمولة التحويل إلى " + config.commissionPercent + "%")}
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-zinc-400 mb-1">رسالة/بنر المنصة السريع</label>
          <input
            type="text"
            value={config.announcementBanner}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, announcementBanner: e.target.value }))
            }
            onBlur={() => addAuditLog("تحديث رسالة/بنر المنصة السريع")}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
        </div>
      </div>

      {/* إدارة أسعار باقات العملات وعملة العرض */}
      <div className="bg-zinc-900/70 p-3 rounded-xl border border-amber-500/35 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <h4 className="font-black text-amber-300">أسعار باقات شحن العملات والعملة</h4>
          <span className="text-[10px] font-mono text-zinc-400">{walletPricing.currencyCode}</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {WALLET_CURRENCY_OPTIONS.slice(0, 6).map((curr) => (
            <button
              key={curr.code}
              type="button"
              onClick={() => {
                const updated = saveWalletPricingConfig({
                  ...walletPricing,
                  currencyCode: curr.code,
                  currencySymbol: curr.symbol,
                  currencyLabel: curr.label,
                });
                setWalletPricing(updated);
                addAuditLog("تغيير عملة المحفظة إلى " + curr.code);
                setMessage({ text: "تم اعتماد العملة: " + curr.label });
              }}
              className={
                "py-1.5 px-2 rounded-lg text-[10px] font-bold border text-right cursor-pointer " +
                (walletPricing.currencyCode === curr.code
                  ? "bg-amber-400 text-black border-amber-300"
                  : "bg-zinc-950 text-zinc-300 border-zinc-800 hover:text-white")
              }
            >
              {curr.label}
            </button>
          ))}
        </div>
        <div className="space-y-1 max-h-40 overflow-y-auto">
          {walletPricing.packages.map((pkg, idx) => (
            <div
              key={pkg.id}
              className="grid grid-cols-3 gap-1.5 items-center bg-zinc-950 p-1.5 rounded-lg border border-zinc-800 text-[10px]"
            >
              <input
                type="number"
                min={1}
                value={pkg.coins}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value) || 1);
                  setWalletPricing((prev) => ({
                    ...prev,
                    packages: prev.packages.map((p, i) => (i === idx ? { ...p, coins: val } : p)),
                  }));
                }}
                className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-1 text-white font-mono"
              />
              <input
                type="number"
                min={0.1}
                step="0.01"
                value={pkg.amount}
                onChange={(e) => {
                  const val = Math.max(0.1, Number(e.target.value) || 0.1);
                  setWalletPricing((prev) => ({
                    ...prev,
                    packages: prev.packages.map((p, i) => (i === idx ? { ...p, amount: val } : p)),
                  }));
                }}
                className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-1 text-amber-300 font-mono"
              />
              <input
                type="text"
                value={pkg.bonus}
                onChange={(e) => {
                  const val = e.target.value;
                  setWalletPricing((prev) => ({
                    ...prev,
                    packages: prev.packages.map((p, i) => (i === idx ? { ...p, bonus: val } : p)),
                  }));
                }}
                placeholder="بونص"
                className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-1 text-zinc-200"
              />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const saved = saveWalletPricingConfig(walletPricing);
              setWalletPricing(saved);
              addAuditLog("تحديث أسعار باقات العملات");
              setMessage({ text: "تم حفظ أسعار باقات المحفظة وعملة العرض." });
            }}
            className="flex-1 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-black text-[11px] cursor-pointer"
          >
            حفظ الأسعار
          </button>
          <button
            type="button"
            onClick={() => {
              const reset = saveWalletPricingConfig(DEFAULT_WALLET_PRICING_CONFIG);
              setWalletPricing(reset);
              addAuditLog("استعادة أسعار باقات المحفظة الافتراضية");
              setMessage({ text: "تمت استعادة أسعار المحفظة الافتراضية." });
            }}
            className="py-1.5 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-[10px] cursor-pointer"
          >
            افتراضي
          </button>
        </div>
      </div>

      {message && (
        <p className={"text-xs font-bold " + (message.error ? "text-rose-400" : "text-emerald-400")}>
          {message.text}
        </p>
      )}

      {/* سجل التعديلات الإدارية */}
      {logs.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-zinc-300">سجل التعديلات الإدارية</p>
          <div className="max-h-32 overflow-y-auto space-y-1">
            {logs.map((item) => (
              <div
                key={item.id}
                className="flex justify-between items-center bg-zinc-900 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-[11px]"
              >
                <span className="text-zinc-200">{item.action}</span>
                <span className="text-zinc-500">{item.time}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* إدارة البوابات الموثّقة والمقيّدة للوكلاء */}
      <div className="pt-2 border-t border-zinc-800 space-y-2.5">
        <div className="grid grid-cols-2 gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-[10px]">
          <button
            type="button"
            onClick={() => setOwnerGateView("zero_ban")}
            className={
              "py-1.5 px-1.5 rounded-lg font-bold cursor-pointer " +
              (ownerGateView === "zero_ban"
                ? "bg-emerald-500 text-black"
                : "text-zinc-300 hover:text-white")
            }
          >
            درع الحماية والرقابة
          </button>
          <button
            type="button"
            onClick={() => setOwnerGateView("safe_partners")}
            className={
              "py-1.5 px-1.5 rounded-lg font-bold cursor-pointer " +
              (ownerGateView === "safe_partners"
                ? "bg-amber-500 text-black"
                : "text-zinc-300 hover:text-white")
            }
          >
            اشتراكات السوق والقطاعات
          </button>
          <button
            type="button"
            onClick={() => setOwnerGateView("compliant_five")}
            className={
              "py-1.5 px-1.5 rounded-lg font-bold cursor-pointer " +
              (ownerGateView === "compliant_five"
                ? "bg-amber-500 text-black"
                : "text-zinc-300 hover:text-white")
            }
          >
            بوابات القطاعات الموثّقة
          </button>
          <button
            type="button"
            onClick={() => setOwnerGateView("quick_two")}
            className={
              "py-1.5 px-1.5 rounded-lg font-bold cursor-pointer " +
              (ownerGateView === "quick_two"
                ? "bg-amber-500 text-black"
                : "text-zinc-300 hover:text-white")
            }
          >
            بوابات النشر السريعة
          </button>
        </div>

        {ownerGateView === "zero_ban" ? (
          <SariZeroBanEngine initialMode="owner_control" />
        ) : ownerGateView === "safe_partners" ? (
          <SariSafePartnershipAndGates initialTab="apply" showOwnerReview={true} />
        ) : ownerGateView === "compliant_five" ? (
          <SariCompliantAutoGates showOwnerControls={true} />
        ) : (
          <SariRestrictedGateManager showOwnerControls={true} />
        )}
      </div>
    </section>
  );
};
