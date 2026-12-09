import React, { useEffect, useState } from 'react';
import { UserProfile } from '../types.ts';
import { DEFAULT_LIVE_BACKEND_URL, resolveSafeProfileWebsiteUrl } from '../config/apiConfig.ts';

export interface LinkedAccountsData {
  website: string;
  instagram: string;
  youtube: string;
  twitterX: string;
  tiktok: string;
  contactPhone: string;
  contactEmail: string;
}

export interface LinkAuditEntry {
  id: string;
  action: 'ربط' | 'تحديث' | 'فك ربط';
  fieldLabel: string;
  valueSummary: string;
  timestamp: string;
}

export const LINK_STORAGE_KEY = 'sari_x_profile_linked_accounts_v1';

const INITIAL_ACCOUNTS: LinkedAccountsData = {
  website: DEFAULT_LIVE_BACKEND_URL,
  instagram: 'sari_x_official',
  youtube: 'Sari_X_Channel',
  twitterX: 'Sari_X_Official',
  tiktok: 'sari_x_reels',
  contactPhone: '',
  contactEmail: '',
};

export function cleanHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '');
}

export function maskSensitiveValue(val: string): string {
  const clean = val.trim();
  if (!clean) return '';
  if (clean.includes('@')) {
    const [user, domain] = clean.split('@');
    return `${user.slice(0, 2)}***@${domain || ''}`;
  }
  const digitsOnly = clean.replace(/\s+/g, '');
  if (/^\+?\d{6,}$/.test(digitsOnly)) {
    return `${digitsOnly.slice(0, 4)}***${digitsOnly.slice(-2)}`;
  }
  return clean;
}

const FIELD_LABELS: Record<keyof LinkedAccountsData, string> = {
  website: 'الموقع الإلكتروني / المتجر',
  instagram: 'إنستغرام (Instagram)',
  youtube: 'يوتيوب (YouTube)',
  twitterX: 'منصة إكس (X)',
  tiktok: 'تيك توك (TikTok)',
  contactPhone: 'رقم الهاتف المرتبط',
  contactEmail: 'البريد الإلكتروني المرتبط',
};

export function computeLinkAuditEntries(
  prevData: LinkedAccountsData,
  nextData: LinkedAccountsData
): LinkAuditEntry[] {
  const nowTime = new Date().toLocaleTimeString('ar-YE', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const entries: LinkAuditEntry[] = [];

  (Object.keys(FIELD_LABELS) as Array<keyof LinkedAccountsData>).forEach((key) => {
    const prevVal = prevData[key] || '';
    const nextVal = nextData[key] || '';
    if (prevVal !== nextVal) {
      let action: LinkAuditEntry['action'] = 'تحديث';
      if (!prevVal && nextVal) action = 'ربط';
      else if (prevVal && !nextVal) action = 'فك ربط';

      const summaryVal =
        key === 'contactPhone' || key === 'contactEmail'
          ? maskSensitiveValue(nextVal || prevVal)
          : nextVal || prevVal;

      entries.push({
        id: `LNK-${Date.now().toString().slice(-5)}-${key}`,
        action,
        fieldLabel: FIELD_LABELS[key],
        valueSummary: summaryVal,
        timestamp: nowTime,
      });
    }
  });

  return entries;
}

export function validateLinkedContacts(
  contactPhone: string,
  contactEmail: string
): string | null {
  if (contactPhone && !/^\+?[0-9\s-]{7,16}$/.test(contactPhone)) {
    return 'صيغة رقم الهاتف غير صحيحة؛ أدخل أرقاماً صحيحة (مثال: 777000000).';
  }
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return 'صيغة البريد الإلكتروني غير صحيحة؛ تأكد من كتابته بالشكل الصحيح.';
  }
  return null;
}

export function readLinkedAccountsSnapshot(): {
  savedData: LinkedAccountsData;
  auditLog: LinkAuditEntry[];
} {
  try {
    const raw = localStorage.getItem(LINK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const mergedData = { ...INITIAL_ACCOUNTS, ...(parsed.savedData || {}) };
      mergedData.website = resolveSafeProfileWebsiteUrl(mergedData.website) || DEFAULT_LIVE_BACKEND_URL;
      return {
        savedData: mergedData,
        auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { savedData: INITIAL_ACCOUNTS, auditLog: [] };
}

export function saveLinkedAccountsWithAudit(
  nextRaw: LinkedAccountsData
): {
  savedData: LinkedAccountsData;
  auditLog: LinkAuditEntry[];
  newEntriesCount: number;
} {
  const current = readLinkedAccountsSnapshot();
  const normalized: LinkedAccountsData = {
    website: nextRaw.website.trim(),
    instagram: cleanHandle(nextRaw.instagram),
    youtube: nextRaw.youtube.trim(),
    twitterX: cleanHandle(nextRaw.twitterX),
    tiktok: cleanHandle(nextRaw.tiktok),
    contactPhone: nextRaw.contactPhone.trim(),
    contactEmail: nextRaw.contactEmail.trim(),
  };

  const newEntries = computeLinkAuditEntries(current.savedData, normalized);
  const nextLog =
    newEntries.length > 0
      ? [...newEntries, ...current.auditLog].slice(0, 25)
      : current.auditLog;

  try {
    localStorage.setItem(
      LINK_STORAGE_KEY,
      JSON.stringify({ savedData: normalized, auditLog: nextLog })
    );
  } catch {
    // Ignore storage write errors
  }

  return {
    savedData: normalized,
    auditLog: nextLog,
    newEntriesCount: newEntries.length,
  };
}

interface SariProfileLinkSectionProps {
  profile?: UserProfile;
  onSyncProfile?: (updated: UserProfile) => void;
}

export const SariProfileLinkSection: React.FC<SariProfileLinkSectionProps> = ({
  profile,
  onSyncProfile,
}) => {
  const [savedData, setSavedData] = useState<LinkedAccountsData>(() => {
    const stored = readLinkedAccountsSnapshot().savedData;
    if (!profile) return stored;
    return {
      website: resolveSafeProfileWebsiteUrl(profile.website) || stored.website,
      instagram: profile.instagram ?? stored.instagram,
      youtube: profile.youtube ?? stored.youtube,
      twitterX: profile.twitter ?? stored.twitterX,
      tiktok: profile.tiktok ?? stored.tiktok,
      contactPhone: stored.contactPhone || profile.phone || '',
      contactEmail: stored.contactEmail || profile.email || '',
    };
  });

  const [draft, setDraft] = useState<LinkedAccountsData>(savedData);
  const [auditLog, setAuditLog] = useState<LinkAuditEntry[]>(
    () => readLinkedAccountsSnapshot().auditLog
  );
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LINK_STORAGE_KEY, JSON.stringify({ savedData, auditLog }));
    } catch {
      // Ignore storage write errors
    }
  }, [savedData, auditLog]);

  const handleSaveAndVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const normalized: LinkedAccountsData = {
      website: draft.website.trim(),
      instagram: cleanHandle(draft.instagram),
      youtube: draft.youtube.trim(),
      twitterX: cleanHandle(draft.twitterX),
      tiktok: cleanHandle(draft.tiktok),
      contactPhone: draft.contactPhone.trim(),
      contactEmail: draft.contactEmail.trim(),
    };

    const validationError = validateLinkedContacts(
      normalized.contactPhone,
      normalized.contactEmail
    );
    if (validationError) {
      setFeedback({ text: validationError, isError: true });
      return;
    }

    const newEntries = computeLinkAuditEntries(savedData, normalized);

    setSavedData(normalized);
    setDraft(normalized);

    if (profile && onSyncProfile) {
      onSyncProfile({
        ...profile,
        website: normalized.website,
        instagram: normalized.instagram,
        youtube: normalized.youtube,
        twitter: normalized.twitterX,
        tiktok: normalized.tiktok,
        phone: normalized.contactPhone,
        email: normalized.contactEmail.toLowerCase(),
      });
    }

    if (newEntries.length > 0) {
      setAuditLog((prev) => [...newEntries, ...prev.slice(0, 24)]);
      setFeedback({
        text: `تم (${newEntries.length}) حركة ربط/تحديث وتوثيقها في سجل الحركات فوراً.`,
      });
    } else {
      setFeedback({
        text: 'تم التأكيد — جميع بيانات الربط محفوظة ومطابقة.',
      });
    }
  };

  return (
    <form
      onSubmit={handleSaveAndVerify}
      className="bg-zinc-950 text-white p-4 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-3 text-xs"
    >
      <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
        <span className="font-black text-cyan-400">ربط الحسابات وتوثيق التواصل</span>
        <span className="text-[10px] text-zinc-400">حفظ وتحقق فوري</span>
      </div>

      <div>
        <label className="block text-zinc-300 font-bold mb-1">رقم الجوال المرتبط (اختياري):</label>
        <input
          type="tel"
          inputMode="tel"
          value={draft.contactPhone}
          onChange={(e) => setDraft((p) => ({ ...p, contactPhone: e.target.value }))}
          placeholder="مثال: 77XXXXXXXX"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-cyan-500 focus:outline-hidden"
        />
      </div>

      <div>
        <label className="block text-zinc-300 font-bold mb-1">البريد الإلكتروني المرتبط (اختياري):</label>
        <input
          type="email"
          inputMode="email"
          dir="ltr"
          value={draft.contactEmail}
          onChange={(e) => setDraft((p) => ({ ...p, contactEmail: e.target.value }))}
          placeholder="example@domain.com"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-cyan-500 focus:outline-hidden"
        />
      </div>

      <div>
        <label className="block text-zinc-300 font-bold mb-1">حساب تيك توك (TikTok):</label>
        <input
          type="text"
          value={draft.tiktok}
          onChange={(e) => setDraft((p) => ({ ...p, tiktok: e.target.value }))}
          placeholder="اسم المستخدم في التطبيق الآخر"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-cyan-500 focus:outline-hidden"
        />
      </div>

      <div>
        <label className="block text-zinc-300 font-bold mb-1">حساب إنستغرام (Instagram):</label>
        <input
          type="text"
          value={draft.instagram}
          onChange={(e) => setDraft((p) => ({ ...p, instagram: e.target.value }))}
          placeholder="اسم المستخدم"
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-cyan-500 focus:outline-hidden"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-zinc-300 font-bold mb-1">يوتيوب (YouTube):</label>
          <input
            type="text"
            value={draft.youtube}
            onChange={(e) => setDraft((p) => ({ ...p, youtube: e.target.value }))}
            placeholder="اسم القناة"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-cyan-500 focus:outline-hidden"
          />
        </div>
        <div>
          <label className="block text-zinc-300 font-bold mb-1">منصة إكس (X):</label>
          <input
            type="text"
            value={draft.twitterX}
            onChange={(e) => setDraft((p) => ({ ...p, twitterX: e.target.value }))}
            placeholder="اسم المستخدم في X"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-cyan-500 focus:outline-hidden"
          />
        </div>
      </div>

      <div>
        <label className="block text-zinc-300 font-bold mb-1">الموقع الإلكتروني / المتجر:</label>
        <input
          type="text"
          value={draft.website}
          onChange={(e) => setDraft((p) => ({ ...p, website: e.target.value }))}
          placeholder={DEFAULT_LIVE_BACKEND_URL}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-cyan-500 focus:outline-hidden"
        />
      </div>

      <button
        type="submit"
        className="w-full bg-cyan-500 hover:bg-cyan-400 text-black font-bold py-2.5 rounded-xl transition cursor-pointer"
      >
        تم / حفظ وتوثيق الربط
      </button>

      {feedback && (
        <p className={feedback.isError ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
          {feedback.text}
        </p>
      )}

      {auditLog.length > 0 && (
        <div className="pt-2 border-t border-zinc-800 space-y-1.5">
          <p className="font-bold text-zinc-300">سجل توثيق حركات الربط:</p>
          <div className="max-h-32 overflow-y-auto space-y-1">
            {auditLog.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 bg-zinc-900 px-2.5 py-1.5 rounded-lg border border-zinc-800 text-[11px]"
              >
                <span className="truncate">
                  <strong className="text-cyan-300">[{entry.action}]</strong> {entry.fieldLabel}:{' '}
                  <span className="text-zinc-200">{entry.valueSummary || '—'}</span>
                </span>
                <span className="text-zinc-500 shrink-0">{entry.timestamp}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </form>
  );
};
