import React, { useEffect, useState } from 'react';
import {
  OPEN_PRIVACY_POLICY_EVENT,
  PRIVACY_POLICY_URL,
  openExternalUrlSafe,
} from '../utils/externalLinks.ts';
import { SariXBrandEmblem } from './SariXBrandEmblem.tsx';

export const PrivacyPolicyModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [targetUrl, setTargetUrl] = useState(PRIVACY_POLICY_URL);
  const [viewMode, setViewMode] = useState<'live' | 'summary'>('live');
  const [iframeLoaded, setIframeLoaded] = useState(false);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const custom = e as CustomEvent<{ url?: string }>;
      setTargetUrl(custom.detail?.url || PRIVACY_POLICY_URL);
      setViewMode('live');
      setIframeLoaded(false);
      setIsOpen(true);
    };
    window.addEventListener(OPEN_PRIVACY_POLICY_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_PRIVACY_POLICY_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      setIsOpen(false);
    };
    window.addEventListener('sari:hardware-back', onHardwareBack, true);
    return () => window.removeEventListener('sari:hardware-back', onHardwareBack, true);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[270] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in"
      onClick={() => setIsOpen(false)}
    >
      <div
        className="w-full max-w-2xl h-[88vh] bg-neutral-950 border border-neutral-800 rounded-3xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-neutral-900/90 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-bold text-white flex items-center gap-1 cursor-pointer shrink-0"
            >
              <i className="fa-solid fa-arrow-right text-cyan-400 text-[11px]" />
              <span>رجوع</span>
            </button>
            <SariXBrandEmblem size={20} />
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-black text-white truncate">
                سياسة الخصوصية وإخلاء المسؤولية
              </h3>
              <p className="text-[10px] text-cyan-400 font-mono truncate" dir="ltr">
                {targetUrl}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'live' ? 'summary' : 'live'))}
              className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-[11px] font-bold text-neutral-200 cursor-pointer"
            >
              {viewMode === 'live' ? 'عرض الملخص' : 'عرض الصفحة الرسمية'}
            </button>
            <button
              type="button"
              onClick={() => openExternalUrlSafe(targetUrl)}
              className="px-2.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-[11px] font-black flex items-center gap-1 cursor-pointer"
              title="فتح في المتصفح الخارجي"
            >
              <span>متصفح</span>
              <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" />
            </button>
          </div>
        </div>

        {/* Content */}
        {viewMode === 'live' ? (
          <div className="relative flex-1 bg-neutral-950">
            {!iframeLoaded && (
              <div className="absolute inset-0 bg-neutral-950 flex flex-col items-center justify-center gap-3 text-xs text-neutral-300 p-5 text-center z-10">
                <i className="fa-solid fa-shield-halved text-cyan-400 text-2xl" />
                <span className="font-bold text-white">جاري تحميل الوثيقة الرسمية لسياسة الخصوصية...</span>
                <span className="text-[11px] text-neutral-400 max-w-xs leading-relaxed">إذا لم تظهر الصفحة داخل النافذة، يمكنك عرض الملخص الداخلي فوراً أو فتحها في المتصفح.</span>
                <div className="flex items-center gap-2 pt-1">
                  <button type="button" onClick={() => setViewMode("summary")} className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white font-bold text-xs cursor-pointer">عرض الملخص</button>
                  <button type="button" onClick={() => openExternalUrlSafe(targetUrl)} className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs cursor-pointer">متصفح</button>
                </div>
              </div>
            )}
            <iframe src={targetUrl} title="سياسة الخصوصية وإخلاء المسؤولية — ساري X" onLoad={() => setIframeLoaded(true)} onError={() => setViewMode("summary")} className="w-full h-full border-0 bg-white" />
          </div>
            )}
            <iframe
              src={targetUrl}
              title="سياسة الخصوصية وإخلاء المسؤولية — ساري X"
              onLoad={() => setIframeLoaded(true)}
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-neutral-200 leading-relaxed text-right">
            <div className="p-4 rounded-2xl bg-neutral-900 border border-cyan-500/30 space-y-2">
              <h4 className="text-sm font-black text-cyan-400">
                سياسة الخصوصية وإخلاء المسؤولية — منصة ساري X
              </h4>
              <p>
                تلتزم منصة ساري X بحماية بيانات المستخدمين والتجار وصنّاع المحتوى وفق أعلى معايير الأمان والشفافية.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-neutral-900/70 border border-neutral-800 space-y-2">
              <p className="font-bold text-white">1. استخدام البيانات والأذونات</p>
              <p>
                تُستخدم أذونات الكاميرا والميكروفون والوسائط فقط لإنشاء الفيديوهات والقصص والبث المباشر وتخصيص صورة الملف الشخصي والغلاف بموافقة المستخدم.
              </p>
              <p className="font-bold text-white pt-2">2. استقلالية المنصة والتجار</p>
              <p>
                ساري X منصة تواصل وسوق مفتوح مستقلة، ويتحمل كل معلن أو تاجر كامل المسؤولية القانونية والتجارية عن عروضه ومنتجاته وبياناته المنشورة.
              </p>
              <p className="font-bold text-white pt-2">3. الرابط الرسمي المعتمد</p>
              <p className="font-mono text-cyan-300 break-all" dir="ltr">
                {targetUrl}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
