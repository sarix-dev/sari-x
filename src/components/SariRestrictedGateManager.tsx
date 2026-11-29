import React, { useEffect, useState } from 'react';
import { auditComplianceText } from './SariZeroBanEngine.tsx';

export interface RestrictedGateItem {
  id: string;
  gateName: string;
  badgeText: string;
  noticeText: string;
  approvedPublisherCode: string;
  approvedPublisherName: string;
  onlyApprovedCanPost: boolean;
  isActive: boolean;
}

export interface GatePostItem {
  id: string;
  gateId: string;
  publisherName: string;
  badgeText: string;
  title: string;
  details: string;
  createdAt: string;
}

export const GATES_STORAGE_KEY = 'sari_x_restricted_gates_v1';
export const GATES_UPDATED_EVENT = 'sari_x_restricted_gates_updated';

const DEFAULT_GATES: RestrictedGateItem[] = [
  {
    id: 'GATE-1',
    gateName: 'بوابة الأنشطة والمعارض المستقلة — 1',
    badgeText: 'معرض أو موزع مستقل معتمد لدى ساري X',
    noticeText:
      'ساري X منصة عرض وتواصل مستقلة؛ النشر في هذه البوابة مخصص للمشتركين والحسابات المعتمدة في مجالاتهم.',
    approvedPublisherCode: 'SARI-AG-101',
    approvedPublisherName: 'معرض النخبة المستقل',
    onlyApprovedCanPost: true,
    isActive: true,
  },
  {
    id: 'GATE-2',
    gateName: 'بوابة المتاجر والخدمات المستقلة — 2',
    badgeText: 'معرض أو موزع مستقل معتمد لدى ساري X',
    noticeText:
      'ساري X منصة عرض وتواصل مستقلة؛ النشر في هذه البوابة مخصص للمشتركين والحسابات المعتمدة في مجالاتهم.',
    approvedPublisherCode: 'SARI-AG-102',
    approvedPublisherName: 'مركز الأنشطة المتنوعة المستقل',
    onlyApprovedCanPost: true,
    isActive: true,
  },
];

function readStoredGatesState(): { gates: RestrictedGateItem[]; posts: GatePostItem[] } {
  try {
    const saved = localStorage.getItem(GATES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        gates:
          Array.isArray(parsed.gates) && parsed.gates.length > 0
            ? parsed.gates
            : DEFAULT_GATES,
        posts: Array.isArray(parsed.posts) ? parsed.posts : [],
      };
    }
  } catch {
    // Ignore storage read error
  }
  return { gates: DEFAULT_GATES, posts: [] };
}

interface SariRestrictedGateManagerProps {
  showOwnerControls?: boolean;
  onNotify?: (msg: string) => void;
}

export const SariRestrictedGateManager: React.FC<SariRestrictedGateManagerProps> = ({
  showOwnerControls = true,
  onNotify,
}) => {
  const [gates, setGates] = useState<RestrictedGateItem[]>(() => readStoredGatesState().gates);
  const [posts, setPosts] = useState<GatePostItem[]>(() => readStoredGatesState().posts);

  const [selectedGateId, setSelectedGateId] = useState<string>(DEFAULT_GATES[0].id);
  const [enteredCode, setEnteredCode] = useState<string>('');
  const [publisherNameInput, setPublisherNameInput] = useState<string>('');
  const [postTitle, setPostTitle] = useState<string>('');
  const [postDetails, setPostDetails] = useState<string>('');
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // حقول المالك لتحديث اسم الوكيل أو الرمز أو الإشعار
  const [newCodeInput, setNewCodeInput] = useState<string>('');
  const [newBadgeInput, setNewBadgeInput] = useState<string>('');
  const [newNoticeInput, setNewNoticeInput] = useState<string>('');

  useEffect(() => {
    const handleSync = () => {
      const latest = readStoredGatesState();
      setGates(latest.gates);
      setPosts(latest.posts);
    };
    window.addEventListener(GATES_UPDATED_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(GATES_UPDATED_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const persistState = (nextGates: RestrictedGateItem[], nextPosts: GatePostItem[]) => {
    try {
      localStorage.setItem(
        GATES_STORAGE_KEY,
        JSON.stringify({ gates: nextGates, posts: nextPosts })
      );
      window.dispatchEvent(new Event(GATES_UPDATED_EVENT));
    } catch {
      // Ignore storage write error
    }
  };

  const activeGate = gates.find((g) => g.id === selectedGateId) || gates[0];

  const handleSaveGateSettings = () => {
    if (!activeGate) return;
    const badgeToSave = newBadgeInput.trim() || activeGate.badgeText;
    const noticeToSave = newNoticeInput.trim() || activeGate.noticeText;
    const badgeCheck = auditComplianceText(badgeToSave, true);
    if (!badgeCheck.ok) {
      setFeedback({ text: badgeCheck.reason || 'صياغة الشارة غير متوافقة.', isError: true });
      return;
    }
    const noticeCheck = auditComplianceText(noticeToSave, true);
    if (!noticeCheck.ok) {
      setFeedback({ text: noticeCheck.reason || 'صياغة الإشعار غير متوافقة.', isError: true });
      return;
    }

    const nextGates = gates.map((g) => {
      if (g.id !== activeGate.id) return g;
      return {
        ...g,
        approvedPublisherCode: newCodeInput.trim() || g.approvedPublisherCode,
        badgeText: badgeToSave,
        noticeText: noticeToSave,
      };
    });
    setGates(nextGates);
    persistState(nextGates, posts);
    setNewCodeInput('');
    setNewBadgeInput('');
    setNewNoticeInput('');
    const msg = 'تم تحديث رمز البوابة وإشعار الاعتماد بنجاح.';
    setFeedback({ text: msg });
    onNotify?.(msg);
  };

  const handleToggleGateActive = () => {
    if (!activeGate) return;
    const nextGates = gates.map((g) =>
      g.id === activeGate.id ? { ...g, isActive: !g.isActive } : g
    );
    setGates(nextGates);
    persistState(nextGates, posts);
    const msg = activeGate.isActive
      ? 'تم إيقاف البوابة مؤقتاً.'
      : 'تم تفعيل البوابة للوكلاء المعتمدين.';
    setFeedback({ text: msg });
    onNotify?.(msg);
  };

  const handlePublishInGate = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!activeGate || !activeGate.isActive) {
      setFeedback({ text: 'هذه البوابة متوقفة حالياً.', isError: true });
      return;
    }

    if (
      activeGate.onlyApprovedCanPost &&
      enteredCode.trim() !== activeGate.approvedPublisherCode
    ) {
      setFeedback({
        text: 'النشر مقصور على الوكيل المعتمد صاحب الرمز الخاص بهذه البوابة.',
        isError: true,
      });
      return;
    }

    if (!postTitle.trim()) {
      setFeedback({ text: 'أدخل عنوان العرض أو المنشور قبل النشر.', isError: true });
      return;
    }

    const titleCheck = auditComplianceText(postTitle, true);
    if (!titleCheck.ok) {
      setFeedback({ text: titleCheck.reason || 'العنوان يحتوي على صياغة محظورة.', isError: true });
      return;
    }

    const publisherCheck = auditComplianceText(publisherNameInput, true);
    if (publisherNameInput.trim() && !publisherCheck.ok) {
      setFeedback({ text: publisherCheck.reason || 'اسم النشاط يحتوي على صياغة محظورة.', isError: true });
      return;
    }

    const newPost: GatePostItem = {
      id: `GP-${Date.now().toString().slice(-5)}`,
      gateId: activeGate.id,
      publisherName:
        publisherNameInput.trim() || activeGate.approvedPublisherName || 'وكيل معتمد',
      badgeText: activeGate.badgeText,
      title: postTitle.trim(),
      details: postDetails.trim() || 'إعلان وعرض خاص عبر البوابة المعتمدة في ساري X.',
      createdAt: new Date().toLocaleTimeString('ar-YE', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextPosts = [newPost, ...posts];
    setPosts(nextPosts);
    persistState(gates, nextPosts);
    setPostTitle('');
    setPostDetails('');
    const msg = 'تم نشر المحتوى في البوابة مع شارة الاعتماد بنجاح.';
    setFeedback({ text: msg });
    onNotify?.(msg);
  };

  const gatePosts = posts.filter((p) => p.gateId === activeGate?.id);

  return (
    <div
      dir="rtl"
      className="bg-zinc-950 text-white p-4 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-4 text-xs"
    >
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-amber-400">إدارة بوابات النشر المستقلة</h3>
        <p className="text-[11px] text-zinc-400">
          النشر مخصص للمشتركين المعتمدين في مجالاتهم مع شارة استقلالية واضحة.
        </p>
      </div>

      {/* اختيار البوابة */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {gates.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => {
              setSelectedGateId(g.id);
              setFeedback(null);
            }}
            className={`px-3 py-2 rounded-xl font-bold border shrink-0 cursor-pointer ${
              activeGate?.id === g.id
                ? 'bg-amber-500 text-black border-amber-500'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800'
            }`}
          >
            {g.gateName}
          </button>
        ))}
      </div>

      {activeGate && (
        <>
          {/* إشعار البوابة وشارة الاعتماد */}
          <div className="bg-zinc-900 border border-amber-500/30 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-amber-300">{activeGate.gateName}</span>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0">
                {activeGate.badgeText}
              </span>
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">{activeGate.noticeText}</p>
            <p className="text-[11px] text-zinc-400">
              المشترك المستقل المعتمد حالياً:{' '}
              <strong className="text-white">{activeGate.approvedPublisherName}</strong> | رمز
              البوابة:{' '}
              <span className="text-amber-300 font-mono">{activeGate.approvedPublisherCode}</span>
            </p>
            {!activeGate.isActive && (
              <p className="text-[11px] text-rose-400 font-bold">
                تنبيه: هذه البوابة متوقفة حالياً عن استقبال منشورات جديدة.
              </p>
            )}
          </div>

          {/* ضبط الرمز والشارة والإشعار من قبل المالك */}
          {showOwnerControls && (
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-bold text-zinc-200">
                  تخصيص رمز البوابة وإشعار الاعتماد (للمالك):
                </p>
                <button
                  type="button"
                  onClick={handleToggleGateActive}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border cursor-pointer ${
                    activeGate.isActive
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                  }`}
                >
                  {activeGate.isActive ? 'البوابة نشطة ✓' : 'متوقفة ⏸'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newCodeInput}
                  onChange={(e) => setNewCodeInput(e.target.value)}
                  placeholder="رمز جديد للمشترك المستقل..."
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
                />
                <input
                  type="text"
                  value={newBadgeInput}
                  onChange={(e) => setNewBadgeInput(e.target.value)}
                  placeholder="نص الشارة المستقلة..."
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>
              <input
                type="text"
                value={newNoticeInput}
                onChange={(e) => setNewNoticeInput(e.target.value)}
                placeholder="تحديث نص الإشعار التوضيحي للبوابة..."
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
              />
              <button
                type="button"
                onClick={handleSaveGateSettings}
                className="bg-zinc-800 hover:bg-zinc-700 text-amber-300 font-bold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                حفظ إعدادات البوابة
              </button>
            </div>
          )}

          {/* نموذج النشر المقيّد برمز المشترك */}
          <form
            onSubmit={handlePublishInGate}
            className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 space-y-2"
          >
            <p className="font-bold text-cyan-300">النشر في البوابة (برمز المشترك المستقل المعتمد):</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                value={enteredCode}
                onChange={(e) => setEnteredCode(e.target.value)}
                placeholder="أدخل رمز البوابة..."
                className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
              />
              <input
                type="text"
                value={publisherNameInput}
                onChange={(e) => setPublisherNameInput(e.target.value)}
                placeholder="اسم النشاط / المعرض..."
                className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>

            <input
              type="text"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder="عنوان العرض أو الموديل..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <input
              type="text"
              value={postDetails}
              onChange={(e) => setPostDetails(e.target.value)}
              placeholder="تفاصيل العرض أو التواصل..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
            />

            <button
              type="submit"
              className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2 rounded-xl cursor-pointer"
            >
              نشر في البوابة المعتمدة
            </button>
          </form>

          {feedback && (
            <p className={feedback.isError ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
              {feedback.text}
            </p>
          )}

          {/* المنشورات داخل البوابة */}
          {gatePosts.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold text-zinc-300">منشورات البوابة ({gatePosts.length}):</p>
              {gatePosts.map((item) => (
                <div
                  key={item.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{item.publisherName}</span>
                    <span className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[10px]">
                      {item.badgeText}
                    </span>
                  </div>
                  <p className="font-semibold text-amber-300">{item.title}</p>
                  <p className="text-zinc-300">{item.details}</p>
                  <p className="text-[10px] text-zinc-500">{item.createdAt}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SariRestrictedGateManager;
