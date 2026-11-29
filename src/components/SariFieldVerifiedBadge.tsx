import React, { useState } from 'react';
import { GpsStoreVerification } from '../types.ts';
import { audioService } from '../services/audioService.ts';

interface SariFieldVerifiedBadgeProps {
  compact?: boolean;
  gps?: GpsStoreVerification;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * Clean luxury «موثق ميدانياً» (Field Verified) badge rendered inline next to store names
 * whenever the merchant has linked the store's geographic coordinates via GPS.
 */
const FieldVerifiedPinSvg: React.FC = () => (
  <svg
    width="11"
    height="11"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <path
      d="M12 2C7.86 2 4.5 5.36 4.5 9.5C4.5 14.85 10.64 20.64 11.48 21.41C11.78 21.68 12.22 21.68 12.52 21.41C13.36 20.64 19.5 14.85 19.5 9.5C19.5 5.36 16.14 2 12 2Z"
      fill="rgba(34, 211, 238, 0.2)"
      stroke="#fbbf24"
      strokeWidth="1.9"
    />
    <path
      d="M9.1 9.6L11.05 11.55L15.1 7.5"
      stroke="#22d3ee"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const SariFieldVerifiedBadge: React.FC<SariFieldVerifiedBadgeProps> = ({
  compact = false,
  gps,
  onClick,
}) => {
  const titleText = gps
    ? `موثق ميدانياً عبر GPS (${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)} · دقة ±${gps.accuracyMeters}م)`
    : 'موثق ميدانياً عبر ربط الموقع الجغرافي GPS';

  const baseClass = compact
    ? 'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-cyan-950/90 border border-cyan-400/55 text-[8px] font-black text-cyan-200 whitespace-nowrap shrink-0 transition-colors'
    : 'inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-950/90 border border-cyan-400/60 text-[9px] font-black text-cyan-200 whitespace-nowrap shrink-0 transition-colors';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={titleText}
        className={`${baseClass} hover:bg-cyan-900/90 hover:border-amber-400/70 cursor-pointer`}
      >
        <FieldVerifiedPinSvg />
        <span>موثق ميدانياً</span>
      </button>
    );
  }

  return (
    <span title={titleText} className={baseClass}>
      <FieldVerifiedPinSvg />
      <span>موثق ميدانياً</span>
    </span>
  );
};

interface SariGpsStoreLinkerProps {
  value: GpsStoreVerification | null;
  onChange: (gps: GpsStoreVerification | null) => void;
}

/**
 * Merchant GPS Geolocation Capture Control for linking a store's real geographic location
 * when publishing a new offer in the Market.
 */
export const SariGpsStoreLinker: React.FC<SariGpsStoreLinkerProps> = ({ value, onChange }) => {
  const [status, setStatus] = useState<'idle' | 'locating' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRequestGps = () => {
    audioService.playClickSound();
    setErrorMsg(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('error');
      setErrorMsg('المتصفح الحالي لا يدعم خدمة تحديد الموقع الجغرافي (GPS).');
      return;
    }

    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(5));
        const lng = Number(position.coords.longitude.toFixed(5));
        const accuracyMeters = Math.max(1, Math.round(position.coords.accuracy || 15));
        const verifiedAt = new Date().toLocaleTimeString('ar-SA', {
          hour: '2-digit',
          minute: '2-digit',
        });

        setStatus('idle');
        setErrorMsg(null);
        audioService.playCelebrationSound();
        onChange({
          lat,
          lng,
          accuracyMeters,
          verifiedAt: `اليوم · ${verifiedAt}`,
          source: 'gps',
        });
      },
      (err) => {
        setStatus('error');
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMsg('تم رفض إذن الموقع. فعّل صلاحية GPS من المتصفح لإصدار شارة «موثق ميدانياً».');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setErrorMsg('تعذر التقاط إشارة GPS حالياً. تأكد من تشغيل خدمة الموقع في جهازك.');
        } else {
          setErrorMsg('انتهت مهلة تحديد الموقع. حاول مرة أخرى في مكان مكشوف أو بشبكة مستقرة.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  };

  return (
    <div className="p-3 rounded-2xl bg-neutral-900/90 border border-cyan-500/35 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs font-black text-white flex items-center gap-1.5">
            <i className="fa-solid fa-location-crosshairs text-amber-300 text-[11px]" />
            <span>توثيق الموقع الجغرافي للمتجر (GPS)</span>
          </div>
          <p className="text-[10px] text-neutral-400 leading-relaxed">
            ربط موقع المتجر الفعلي عبر GPS يمنح عروضك شارة «موثق ميدانياً» بجانب اسم المتجر في السوق.
          </p>
        </div>
        {value && <SariFieldVerifiedBadge compact gps={value} />}
      </div>

      {value ? (
        <div className="p-2.5 rounded-xl bg-cyan-950/35 border border-cyan-500/40 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="font-black text-emerald-300 flex items-center gap-1">
              <i className="fa-solid fa-circle-check text-[10px]" />
              <span>تم ربط الموقع الجغرافي بنجاح</span>
            </span>
            <span className="font-mono text-amber-300 tabular-nums">{value.verifiedAt}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono tabular-nums">
            <div className="px-2 py-1 rounded-lg bg-neutral-950/90 border border-neutral-800 text-neutral-300">
              <span className="text-neutral-500 block text-[9px] font-sans">الإحداثيات:</span>
              <span className="text-cyan-300 font-bold" dir="ltr">
                {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
              </span>
            </div>
            <div className="px-2 py-1 rounded-lg bg-neutral-950/90 border border-neutral-800 text-neutral-300">
              <span className="text-neutral-500 block text-[9px] font-sans">دقة الالتقاط:</span>
              <span className="text-amber-300 font-bold">±{value.accuracyMeters} متر</span>
            </div>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleRequestGps}
              disabled={status === 'locating'}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-[10px] font-bold text-cyan-300 cursor-pointer disabled:opacity-60"
            >
              تحديث الإحداثيات
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="py-1.5 px-2.5 rounded-lg bg-neutral-950 hover:bg-neutral-900 border border-neutral-800 text-[10px] font-bold text-neutral-400 hover:text-rose-300 cursor-pointer"
            >
              إلغاء الربط
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleRequestGps}
            disabled={status === 'locating'}
            className="w-full min-h-[42px] py-2 px-3 rounded-xl bg-linear-to-r from-cyan-950 via-neutral-900 to-amber-950/60 hover:from-cyan-900/80 hover:to-amber-900/50 border border-cyan-500/50 text-xs font-black text-cyan-200 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] disabled:opacity-70"
          >
            {status === 'locating' ? (
              <>
                <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-400/30 border-t-amber-300 animate-spin" />
                <span>جاري تحديد موقع المتجر عبر GPS...</span>
              </>
            ) : (
              <>
                <i className="fa-solid fa-location-crosshairs text-amber-300" />
                <span>ربط الموقع الجغرافي للمتجر (GPS)</span>
              </>
            )}
          </button>

          {status === 'error' && errorMsg && (
            <div className="p-2 rounded-xl bg-rose-950/40 border border-rose-500/40 text-[10px] text-rose-200 flex items-start gap-1.5 leading-relaxed">
              <i className="fa-solid fa-triangle-exclamation text-amber-400 mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
