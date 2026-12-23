import { apiUrl } from "../config/apiConfig.ts";
import type { UserProfile } from "../types.ts";
import type { SariAuthSession } from "../components/AuthPortalModal.tsx";

export const DEFAULT_OWNER_PIN = "2026";
export const OWNER_PANEL_STORAGE_KEY = "sari_x_owner_quick_panel_v1";
export const EMERGENCY_STORAGE_KEY = "sari_x_emergency_system_v1";
export const EMERGENCY_STATE_EVENT = "sari:emergency-state-updated";

export const OFFICIAL_OWNER_EMAIL = "bdalkrymsary165@gmail.com";
export const OFFICIAL_OWNER_HANDLE = "Sari_Official";
export const OFFICIAL_OWNER_PHONE_SUFFIXES = ["730344734", "7303447349", "501238899"];

export const CENTRAL_EMERGENCY_CONFIG = {
  apiEndpoint: "/api/system/emergency-state",
  verifyPinEndpoint: "/api/system/verify-owner-pin",
  updatePinEndpoint: "/api/system/owner-pin",
  cloudDocumentPath: "system_config/emergency_lock",
  remoteConfigKey: "sari_x_emergency_lock_state",
} as const;

export type EmergencyTriggerSource =
  | "owner_manual"
  | "auto_security_shield"
  | "central_remote";

export interface SecurityThreatLogItem {
  id: string;
  source: string;
  detail: string;
  severity: "warning" | "critical" | "resolved";
  timestamp: number;
}

export interface SariEmergencyState {
  isEmergencyLocked: boolean;
  lockReason: string;
  triggeredBy: EmergencyTriggerSource;
  autoProtectEnabled: boolean;
  failedAttemptsCount: number;
  failedThreshold: number;
  lastAttemptAt: number | null;
  lockedAt: number | null;
  updatedAt: number;
  securityLogs: SecurityThreatLogItem[];
}

export const DEFAULT_EMERGENCY_REASON =
  "التطبيق متوقف مؤقتاً لأعمال الصيانة والتحديث الأمني الشامل. نعود إليكم قريباً.";

export const DEFAULT_EMERGENCY_STATE: SariEmergencyState = {
  isEmergencyLocked: false,
  lockReason: DEFAULT_EMERGENCY_REASON,
  triggeredBy: "owner_manual",
  autoProtectEnabled: true,
  failedAttemptsCount: 0,
  failedThreshold: 5,
  lastAttemptAt: null,
  lockedAt: null,
  updatedAt: 0,
  securityLogs: [],
};

export function normalizeOwnerPin(raw: string): string {
  return (raw || "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
}

export function readStoredOwnerPin(): string {
  try {
    const raw = localStorage.getItem(OWNER_PANEL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { config?: { ownerPin?: string } };
      const cleaned = normalizeOwnerPin(parsed?.config?.ownerPin || "");
      if (cleaned.length >= 4) {
        return cleaned;
      }
    }
  } catch {
    // Fallback to default PIN
  }
  return DEFAULT_OWNER_PIN;
}

export function writeStoredOwnerPin(nextPinRaw: string): string {
  const cleanPin = normalizeOwnerPin(nextPinRaw);
  if (cleanPin.length < 4) return readStoredOwnerPin();
  try {
    const raw = localStorage.getItem(OWNER_PANEL_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as { config?: Record<string, unknown>; logs?: unknown[] }) : {};
    const nextPayload = {
      config: {
        ...(parsed.config || {}),
        ownerPin: cleanPin,
        isUnlocked: false,
      },
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    };
    localStorage.setItem(OWNER_PANEL_STORAGE_KEY, JSON.stringify(nextPayload));
  } catch {
    // Non-fatal storage error
  }
  return cleanPin;
}

export const SECRET_OWNER_SEARCH_CODE = "#sx-owner";
const PIN_COOLDOWN_STORAGE_KEY = "sari_x_pin_cooldown_v1";

interface PinCooldownRecord {
  failures: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

function readPinCooldownRecord(): PinCooldownRecord {
  try {
    const raw = localStorage.getItem(PIN_COOLDOWN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PinCooldownRecord>;
      return {
        failures: Math.max(0, Number(parsed.failures) || 0),
        lockedUntil: Math.max(0, Number(parsed.lockedUntil) || 0),
        lastAttemptAt: Math.max(0, Number(parsed.lastAttemptAt) || 0),
      };
    }
  } catch {
    // Ignore storage error
  }
  return { failures: 0, lockedUntil: 0, lastAttemptAt: 0 };
}

function writePinCooldownRecord(rec: PinCooldownRecord): void {
  try {
    localStorage.setItem(PIN_COOLDOWN_STORAGE_KEY, JSON.stringify(rec));
  } catch {
    // Ignore storage error
  }
}

export function getOwnerPinLockoutRemainingSec(): number {
  const rec = readPinCooldownRecord();
  const remainingMs = rec.lockedUntil - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export function setOwnerPinLockoutSeconds(seconds: number): number {
  const cleanSec = Math.max(1, Math.round(seconds));
  const rec = readPinCooldownRecord();
  writePinCooldownRecord({
    failures: Math.max(rec.failures, 3),
    lockedUntil: Date.now() + cleanSec * 1000,
    lastAttemptAt: Date.now(),
  });
  return cleanSec;
}

export function recordOwnerPinCooldownFailure(): number {
  const prev = readPinCooldownRecord();
  const now = Date.now();
  const withinWindow = prev.lastAttemptAt > 0 && now - prev.lastAttemptAt <= 10 * 60 * 1000;
  const failures = withinWindow ? prev.failures + 1 : 1;
  let cooldownSec = 0;
  if (failures >= 5) {
    cooldownSec = 120;
  } else if (failures >= 3) {
    cooldownSec = 30;
  }
  const lockedUntil = cooldownSec > 0 ? now + cooldownSec * 1000 : 0;
  writePinCooldownRecord({ failures, lockedUntil, lastAttemptAt: now });
  return cooldownSec;
}

export function resetOwnerPinCooldown(): void {
  try {
    localStorage.removeItem(PIN_COOLDOWN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function isSecretOwnerCommand(rawQuery: string): boolean {
  const cleaned = (rawQuery || "")
    .replace(/[\s\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[＃]/g, "#")
    .replace(/[–—−]/g, "-")
    .toLowerCase();
  return cleaned === SECRET_OWNER_SEARCH_CODE || cleaned === "sx-owner#";
}

export function verifyOwnerPinLocally(inputPin: string): boolean {
  const entered = normalizeOwnerPin(inputPin);
  if (!entered) return false;
  const configured = readStoredOwnerPin();
  return entered === configured;
}

export async function verifyOwnerPinWithServer(inputPin: string): Promise<boolean> {
  const result = await verifyOwnerPinDetailed(inputPin);
  return result.valid;
}

export async function verifyOwnerPinDetailed(
  inputPin: string
): Promise<{ valid: boolean; locked: boolean; retryAfterSec: number }> {
  const remaining = getOwnerPinLockoutRemainingSec();
  if (remaining > 0) {
    return { valid: false, locked: true, retryAfterSec: remaining };
  }

  const entered = normalizeOwnerPin(inputPin);
  if (!entered) {
    return { valid: false, locked: false, retryAfterSec: 0 };
  }

  try {
    const res = await fetch(apiUrl(CENTRAL_EMERGENCY_CONFIG.verifyPinEndpoint), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: entered }),
    });
    if (res.status === 429) {
      const data = (await res.json().catch(() => ({}))) as { retryAfterSec?: number };
      const sec = setOwnerPinLockoutSeconds(Number(data?.retryAfterSec) || 30);
      return { valid: false, locked: true, retryAfterSec: sec };
    }
    if (res.ok) {
      const data = (await res.json()) as { valid?: boolean; locked?: boolean; retryAfterSec?: number };
      if (data?.valid) {
        resetOwnerPinCooldown();
        return { valid: true, locked: false, retryAfterSec: 0 };
      }
      const localCooldown = recordOwnerPinCooldownFailure();
      const serverSec = Number(data?.retryAfterSec) || 0;
      const retryAfterSec = Math.max(localCooldown, serverSec);
      if (retryAfterSec > 0) {
        setOwnerPinLockoutSeconds(retryAfterSec);
      }
      return { valid: false, locked: retryAfterSec > 0, retryAfterSec };
    }
  } catch {
    // Offline fallback below
  }

  if (verifyOwnerPinLocally(entered)) {
    resetOwnerPinCooldown();
    return { valid: true, locked: false, retryAfterSec: 0 };
  }
  const cooldownSec = recordOwnerPinCooldownFailure();
  return { valid: false, locked: cooldownSec > 0, retryAfterSec: cooldownSec };
}

export async function syncUpdatedOwnerPinToServer(
  currentPin: string,
  newPin: string
): Promise<boolean> {
  const cleanCurrent = normalizeOwnerPin(currentPin);
  const cleanNew = normalizeOwnerPin(newPin);
  if (cleanNew.length < 4) return false;
  writeStoredOwnerPin(cleanNew);
  try {
    const res = await fetch(apiUrl(CENTRAL_EMERGENCY_CONFIG.updatePinEndpoint), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPin: cleanCurrent, newPin: cleanNew }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function isOfficialOwnerIdentity(params: {
  profile?: UserProfile | null;
  authSession?: SariAuthSession | null;
}): boolean {
  const { profile, authSession } = params;
  const handle = (profile?.handle || "").trim();
  const profileEmail = (profile?.email || "").trim().toLowerCase();
  const sessionEmail = (authSession?.email || "").trim().toLowerCase();
  const profilePhoneDigits = (profile?.phone || "").replace(/\D/g, "");
  const sessionPhoneDigits = (authSession?.phone || "").replace(/\D/g, "");

  if (handle === OFFICIAL_OWNER_HANDLE) return true;
  if (sessionEmail === OFFICIAL_OWNER_EMAIL) return true;

  if (
    profileEmail === OFFICIAL_OWNER_EMAIL &&
    handle !== "Sari_Creative_Lab" &&
    handle !== "Sari_B2B_Sponsor"
  ) {
    return true;
  }

  const matchesPhone = (digits: string) =>
    digits.length >= 7 &&
    OFFICIAL_OWNER_PHONE_SUFFIXES.some((suffix) => digits.endsWith(suffix));

  if (matchesPhone(sessionPhoneDigits)) return true;
  if (
    matchesPhone(profilePhoneDigits) &&
    handle !== "Sari_Creative_Lab" &&
    handle !== "Sari_B2B_Sponsor"
  ) {
    return true;
  }

  return false;
}

export function readEmergencyState(): SariEmergencyState {
  try {
    const raw = localStorage.getItem(EMERGENCY_STORAGE_KEY);
    if (!raw) return DEFAULT_EMERGENCY_STATE;
    const parsed = JSON.parse(raw) as Partial<SariEmergencyState>;
    return {
      ...DEFAULT_EMERGENCY_STATE,
      ...parsed,
      isEmergencyLocked: Boolean(parsed.isEmergencyLocked),
      autoProtectEnabled: parsed.autoProtectEnabled !== false,
      failedAttemptsCount: Math.max(0, Number(parsed.failedAttemptsCount) || 0),
      failedThreshold: Math.max(3, Math.min(10, Number(parsed.failedThreshold) || 5)),
      lockReason:
        typeof parsed.lockReason === "string" && parsed.lockReason.trim()
          ? parsed.lockReason.trim()
          : DEFAULT_EMERGENCY_REASON,
      securityLogs: Array.isArray(parsed.securityLogs) ? parsed.securityLogs.slice(0, 25) : [],
    };
  } catch {
    return DEFAULT_EMERGENCY_STATE;
  }
}

export function writeEmergencyState(next: SariEmergencyState): SariEmergencyState {
  const normalized: SariEmergencyState = {
    ...DEFAULT_EMERGENCY_STATE,
    ...next,
    lockReason:
      typeof next.lockReason === "string" && next.lockReason.trim()
        ? next.lockReason.trim()
        : DEFAULT_EMERGENCY_REASON,
    securityLogs: Array.isArray(next.securityLogs) ? next.securityLogs.slice(0, 25) : [],
  };
  try {
    localStorage.setItem(EMERGENCY_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(EMERGENCY_STATE_EVENT, { detail: normalized }));
  } catch {
    // Non-fatal storage error
  }
  return normalized;
}

export async function pushCentralEmergencyState(
  state: SariEmergencyState
): Promise<SariEmergencyState> {
  const savedLocal = writeEmergencyState(state);
  try {
    const res = await fetch(apiUrl(CENTRAL_EMERGENCY_CONFIG.apiEndpoint), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state: savedLocal }),
    });
    if (!res.ok) return savedLocal;
    const data = (await res.json()) as { ok?: boolean; state?: SariEmergencyState };
    if (data?.state) {
      return writeEmergencyState(data.state);
    }
  } catch {
    // Offline fallback stays persisted locally
  }
  return savedLocal;
}

export async function fetchCentralEmergencyState(): Promise<SariEmergencyState | null> {
  try {
    const res = await fetch(apiUrl(CENTRAL_EMERGENCY_CONFIG.apiEndpoint), {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; state?: SariEmergencyState };
    if (!data?.state) return null;
    const local = readEmergencyState();
    if ((data.state.updatedAt || 0) >= (local.updatedAt || 0)) {
      return writeEmergencyState(data.state);
    }
    return local;
  } catch {
    return null;
  }
}

export function recordSecurityFailure(
  source: string,
  detail: string
): { state: SariEmergencyState; autoLocked: boolean } {
  const prev = readEmergencyState();
  const now = Date.now();
  const withinWindow = prev.lastAttemptAt !== null && now - prev.lastAttemptAt <= 5 * 60 * 1000;
  const nextCount = withinWindow ? prev.failedAttemptsCount + 1 : 1;
  const threshold = prev.failedThreshold || 5;
  const shouldAutoLock = prev.autoProtectEnabled && nextCount >= threshold && !prev.isEmergencyLocked;

  const nextLog: SecurityThreatLogItem = {
    id: "SEC-" + now.toString().slice(-6) + "-" + Math.random().toString(36).slice(2, 5),
    source,
    detail: shouldAutoLock
      ? detail + " — تم تفعيل الإيقاف الوقائي التلقائي"
      : detail + " (محاولة " + nextCount + "/" + threshold + ")",
    severity: shouldAutoLock ? "critical" : "warning",
    timestamp: now,
  };

  const nextState: SariEmergencyState = {
    ...prev,
    failedAttemptsCount: nextCount,
    lastAttemptAt: now,
    updatedAt: now,
    isEmergencyLocked: shouldAutoLock ? true : prev.isEmergencyLocked,
    triggeredBy: shouldAutoLock ? "auto_security_shield" : prev.triggeredBy,
    lockedAt: shouldAutoLock ? now : prev.lockedAt,
    lockReason: shouldAutoLock
      ? "تم إيقاف التطبيق مؤقتاً بواسطة درع الحماية الذكي بعد رصد محاولات وصول متكررة غير مصرح بها."
      : prev.lockReason,
    securityLogs: [nextLog, ...prev.securityLogs].slice(0, 25),
  };

  writeEmergencyState(nextState);
  if (shouldAutoLock) {
    pushCentralEmergencyState(nextState).catch(() => {});
  }
  return { state: nextState, autoLocked: shouldAutoLock };
}

export function resetSecurityFailures(sourceLabel = "تم التحقق من هوية المالك"): SariEmergencyState {
  const prev = readEmergencyState();
  const now = Date.now();
  const hadWarnings = prev.failedAttemptsCount > 0 || prev.isEmergencyLocked;
  const nextLogs = hadWarnings
    ? [
        {
          id: "SEC-" + now.toString().slice(-6),
          source: "owner_recovery",
          detail: sourceLabel,
          severity: "resolved" as const,
          timestamp: now,
        },
        ...prev.securityLogs,
      ].slice(0, 25)
    : prev.securityLogs;

  const nextState: SariEmergencyState = {
    ...prev,
    failedAttemptsCount: 0,
    lastAttemptAt: null,
    updatedAt: now,
    securityLogs: nextLogs,
  };
  return writeEmergencyState(nextState);
}

export async function activateEmergencyLock(
  reason?: string,
  triggeredBy: EmergencyTriggerSource = "owner_manual"
): Promise<SariEmergencyState> {
  const prev = readEmergencyState();
  const now = Date.now();
  const cleanReason = (reason || "").trim() || DEFAULT_EMERGENCY_REASON;
  const lockLog: SecurityThreatLogItem = {
    id: "SEC-" + now.toString().slice(-6),
    source: triggeredBy === "owner_manual" ? "لوحة المالك" : "درع الحماية الذكي",
    detail: "تفعيل وضع الطوارئ وإيقاف التطبيق: " + cleanReason,
    severity: "critical",
    timestamp: now,
  };
  const nextState: SariEmergencyState = {
    ...prev,
    isEmergencyLocked: true,
    lockReason: cleanReason,
    triggeredBy,
    lockedAt: now,
    updatedAt: now,
    securityLogs: [lockLog, ...prev.securityLogs].slice(0, 25),
  };
  return pushCentralEmergencyState(nextState);
}

export async function deactivateEmergencyLock(): Promise<SariEmergencyState> {
  const prev = readEmergencyState();
  const now = Date.now();
  const restoreLog: SecurityThreatLogItem = {
    id: "SEC-" + now.toString().slice(-6),
    source: "استعادة المالك",
    detail: "تم إيقاف وضع الطوارئ وإعادة تشغيل التطبيق للجميع",
    severity: "resolved",
    timestamp: now,
  };
  const nextState: SariEmergencyState = {
    ...prev,
    isEmergencyLocked: false,
    failedAttemptsCount: 0,
    lastAttemptAt: null,
    lockedAt: null,
    updatedAt: now,
    securityLogs: [restoreLog, ...prev.securityLogs].slice(0, 25),
  };
  return pushCentralEmergencyState(nextState);
}
