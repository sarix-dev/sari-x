import React, { useEffect, useState } from 'react';
import { SariRestrictedGateManager } from './SariRestrictedGateManager.tsx';
import { SariCompliantAutoGates } from './SariCompliantAutoGates.tsx';
import { SariSafePartnershipAndGates } from './SariSafePartnershipAndGates.tsx';
import { SariZeroBanEngine } from './SariZeroBanEngine.tsx';

export interface OwnerQuickConfig {
  ownerPin: string; // رمز التحقق الخاص بالمالك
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

export const OWNER_STORAGE_KEY = 'sari_x_owner_quick_panel_v1';
export const OWNER_CONFIG_EVENT = 'sari_x_owner_config_updated';

export const DEFAULT_OWNER_CONFIG: OwnerQuickConfig = {
  ownerPin: '2026', // غيّره للرمز السري الخاص بك
  isUnlocked: false,
  walletCapUsd: 500,
  commissionPercent: 5,
  emergencyFreeze: false,
  announcementBanner: 'مرحباً بكم في منصة ساري X — الفخامة والتقنية والبث المباشر',
  enableLiveCategories: true,
  enableInternalWallet: true,
};

export const readOwnerQuickConfig = (): OwnerQuickConfig => {
  try {
    const saved = localStorage.getItem(OWNER_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        ...DEFAULT_OWNER_CONFIG,
        ...(parsed.config || {}),
        isUnlocked: false,
      };
    }
  } catch {
    // Ignore storage error
  }
  return DEFAULT_OWNER_CONFIG;
};

export const SariOwnerQuickPanel: React.FC = () => {
  const [config, setConfig] = useState<OwnerQuickConfig>(() => readOwnerQuickConfig());

  const [logs, setLogs] = useState<OwnerAuditLog[]>(() => {
    try {
      const saved = localStorage.getItem(OWNER_STORAGE_KEY);
      if (saved) return JSON.parse(saved).logs ?? [];
    } catch {
      // Ignore storage error
    }
    return [];
  });

  const [pinInput, setPinInput] = useState<string>('');
  const [newPinInput, setNewPinInput] = useState<string>('');
  const [ownerGateView, setOwnerGateView] = useState<'zero_ban' | 'safe_partners' | 'compliant_five' | 'quick_two'>('zero_ban');
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    try {
      // نحفظ الإعدادات مع إبقاء حالة القفل مغلقة عند إعادة التحميل لحماية إضافية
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

  const addAuditLog = (action: string) => {
    const entry: OwnerAuditLog = {
      id: `OWN-${Date.now().toString().slice(-5)}`,
      action,
      time: new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
    };
    setLogs((prev) => [entry, ...prev.slice(0, 19)]);
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (pinInput.trim() === config.ownerPin) {
      setConfig((prev) => ({ ...prev, isUnlocked: true }));
      setPinInput('');
      addAuditLog('تم فتح لوحة تحكم المالك بنجاح');
      setMessage({ text: 'تم التحقق وفتح لوحة تحكم المالك.' });
    } else {
      addAuditLog('محاولة دخول غير مصرح بها إلى لوحة المالك');
      setMessage({ text: 'رمز المالك غير صحيح. الوصول مرفوض.', error: true });
    }
  };

  const handleLockPanel = () => {
    setConfig((prev) => ({ ...prev, isUnlocked: false }));
    addAuditLog('تم قفل لوحة تحكم المالك');
    setMessage({ text: 'تم قفل لوحة المالك.' });
  };

  const handleUpdatePin = () => {
    const cleanPin = newPinInput.trim();
    if (cleanPin.length < 4) {
      setMessage({ text: 'اختر رمزاً سرياً للمالك من 4 خانات أو أكثر.', error: true });
      return;
    }
    setConfig((prev) => ({ ...prev, ownerPin: cleanPin }));
    setNewPinInput('');
    addAuditLog('تم تحديث رمز الأمان الخاص بالمالك');
    setMessage({ text: 'تم تحديث رمز الأمان الخاص بالمالك بنجاح.' });
  };

  // إذا لم يتم التحقق برمز المالك، لا تظهر أي أدوات تحكم أو تعديل
  if (!config.isUnlocked) {
    return (
      <div className="bg-zinc-950 text-white p-4 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-amber-400">إعدادات النظام المتقدمة</h3>
          <span className="text-[10px] bg-zinc-900 text-zinc-400 border border-zinc-800 px-2 py-0.5 rounded-full">
            محمي
          </span>
        </div>

        <form onSubmit={handleUnlock} className="space-y-2.5">
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="أدخل رمز المالك للتحقق..."
            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-hidden"
          />
          <button
            type="submit"
            className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2 rounded-xl text-xs transition cursor-pointer"
          >
            تحقق وفتح لوحة المالك
          </button>
        </form>

        {message && (
          <p className={`text-xs ${message.error ? 'text-rose-400' : 'text-emerald-400'}`}>
            {message.text}
          </p>
        )}
      </div>
    );
  }

  return (
    <section className="bg-zinc-950 text-white p-4 rounded-2xl border border-amber-500/40 max-w-md mx-auto space-y-4">
      <div className="flex items-center justify-between bg-zinc-900 p-3 rounded-xl border border-zinc-800">
        <div>
          <h3 className="text-sm font-bold text-amber-400">لوحة تحكم المالك (ساري X)</h3>
          <p className="text-[11px] text-zinc-400">إدارة التعديلات السريعة وضوابط المنصة</p>
        </div>
        <button
          type="button"
          onClick={handleLockPanel}
          className="bg-zinc-800 hover:bg-zinc-700 text-amber-300 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
        >
          قفل اللوحة 🔒
        </button>
      </div>

      {/* مفاتيح التشغيل والطوارئ */}
      <div className="grid grid-cols-1 gap-2 bg-zinc-900/70 p-3 rounded-xl border border-zinc-800 text-xs">
        <label className="flex items-center justify-between cursor-pointer">
          <span>تفعيل المحفظة الداخلية</span>
          <input
            type="checkbox"
            checked={config.enableInternalWallet}
            onChange={(e) => {
              const val = e.target.checked;
              setConfig((prev) => ({ ...prev, enableInternalWallet: val }));
              addAuditLog(`${val ? 'تفعيل' : 'تعطيل'} المحفظة الداخلية`);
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
              addAuditLog(`${val ? 'تفعيل' : 'تعطيل'} تصنيفات البث المباشر`);
            }}
          />
        </label>

        <label className="flex items-center justify-between cursor-pointer text-rose-300 font-semibold">
          <span>قفل الطوارئ (تجميد العمليات الحساسة)</span>
          <input
            type="checkbox"
            checked={config.emergencyFreeze}
            onChange={(e) => {
              const val = e.target.checked;
              setConfig((prev) => ({ ...prev, emergencyFreeze: val }));
              addAuditLog(val ? 'تفعيل قفل الطوارئ' : 'إلغاء قفل الطوارئ');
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
              onBlur={() => addAuditLog(`تحديث سقف المحفظة إلى ${config.walletCapUsd}$`)}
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
              onBlur={() => addAuditLog(`تحديث عمولة التحويل إلى ${config.commissionPercent}%`)}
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
            onBlur={() => addAuditLog('تحديث رسالة/بنر المنصة السريع')}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <div className="pt-1 border-t border-zinc-800 flex gap-2">
          <input
            type="password"
            value={newPinInput}
            onChange={(e) => setNewPinInput(e.target.value)}
            placeholder="تغيير رمز المالك السري..."
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={handleUpdatePin}
            className="bg-amber-500 hover:bg-amber-400 text-black font-bold px-3 rounded-lg text-xs shrink-0 cursor-pointer"
          >
            حفظ الرمز
          </button>
        </div>
      </div>

      {message && (
        <p className={`text-xs ${message.error ? 'text-rose-400' : 'text-emerald-400'}`}>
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
            onClick={() => setOwnerGateView('zero_ban')}
            className={`py-1.5 px-1.5 rounded-lg font-bold cursor-pointer ${
              ownerGateView === 'zero_ban'
                ? 'bg-emerald-500 text-black'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            درع الحماية والرقابة
          </button>
          <button
            type="button"
            onClick={() => setOwnerGateView('safe_partners')}
            className={`py-1.5 px-1.5 rounded-lg font-bold cursor-pointer ${
              ownerGateView === 'safe_partners'
                ? 'bg-amber-500 text-black'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            اشتراكات السوق والقطاعات
          </button>
          <button
            type="button"
            onClick={() => setOwnerGateView('compliant_five')}
            className={`py-1.5 px-1.5 rounded-lg font-bold cursor-pointer ${
              ownerGateView === 'compliant_five'
                ? 'bg-amber-500 text-black'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            بوابات القطاعات الموثّقة
          </button>
          <button
            type="button"
            onClick={() => setOwnerGateView('quick_two')}
            className={`py-1.5 px-1.5 rounded-lg font-bold cursor-pointer ${
              ownerGateView === 'quick_two'
                ? 'bg-amber-500 text-black'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            بوابات النشر السريعة
          </button>
        </div>

        {ownerGateView === 'zero_ban' ? (
          <SariZeroBanEngine initialMode="owner_control" />
        ) : ownerGateView === 'safe_partners' ? (
          <SariSafePartnershipAndGates initialTab="apply" showOwnerReview={true} />
        ) : ownerGateView === 'compliant_five' ? (
          <SariCompliantAutoGates showOwnerControls={true} />
        ) : (
          <SariRestrictedGateManager showOwnerControls={true} />
        )}
      </div>
    </section>
  );
};
