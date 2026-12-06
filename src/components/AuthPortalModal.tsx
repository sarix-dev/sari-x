import React, { useState } from 'react';

export interface AuthSessionUser {
  identifier: string;
  method:  phone  |  email ;
  displayName: string;
  loggedInAt: number;
}

interface AuthPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: AuthSessionUser) => void;
  currentIdentifier?: string;
}

export const AUTH_STORAGE_KEY =  'sari_x_auth_session_v1' ;

export function readAuthSession(): AuthSessionUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.identifier ===  string  && parsed.identifier.trim()) {
      return parsed as AuthSessionUser;
    }
  } catch {}
  return null;
}

export const AuthPortalModal: React.FC<AuthPortalModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  currentIdentifier = "",
}) => {
  const [inputVal, setInputVal] = useState(currentIdentifier);
  const [displayName, setDisplayName] = useState(  );
  const [errorMsg, setErrorMsg] = useState(  );

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputVal.trim();
    if (!cleaned) {
      setErrorMsg('يرجى إدخال البريد الإلكتروني أو رقم الجوال');
      return;
    }
      const isEmail = cleaned.includes('@');
    const normalizedPhone = cleaned.replace(/[^d+]/g,   );
    if (!isEmail && normalizedPhone.length < 5) {
      setErrorMsg('يرجى إدخال بريد إلكتروني أو رقم جوال صحيح');
      return;
    }
    const finalId = isEmail ? cleaned.toLowerCase() : normalizedPhone;
      const finalName = displayName.trim() || (isEmail ? finalId.split('@')[0] : 'مستخدم ' + finalId);
    const session: AuthSessionUser = {
      identifier: finalId,
      method: isEmail ?  email  :  phone ,
      displayName: finalName,
      loggedInAt: Date.now(),
    };
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } catch {}
    setErrorMsg(  );
    onSuccess(session);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" dir="rtl">
      <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-5 text-white shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">بوابة تسجيل الدخول — Sari-X</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-800 px-3 py-1 text-sm text-zinc-300 hover:bg-zinc-700"
          >
            إغلاق
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm text-zinc-300">رقم المستخدم أو البريد الإلكتروني</label>
            <input
              type="text"
              value={inputVal}
              onChange={(e) => { setInputVal(e.target.value); setErrorMsg(  ); }}
              placeholder="مثال: 771234567 أو name@example.com"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              autoComplete="username"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-zinc-300">الاسم الظاهر (اختياري)</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="اكتب اسمك للعرض في الحساب"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
          >
            متابعة وتسجيل الدخول
          </button>
        </form>
      </div>
    </div>
  );
};
