import React, { useEffect, useMemo, useState } from 'react';
import { VideoPost } from '../types.ts';
import { audioService } from '../services/audioService.ts';
import { isVideoMediaUrl } from '../services/waveformService.ts';
import {
  ACTIVITY_UPDATED_EVENT,
  ActivityCategory,
  ActivityHistoryEntry,
  clearPersonalBrowsingHistory,
  formatActivityRelativeTime,
  readCombinedActivityHistory,
} from '../utils/activityHistory.ts';

interface ActivityHistoryViewProps {
  videos: VideoPost[];
  onSelectVideo: (videoId: string) => void;
  onOpenMonetization?: () => void;
  onShowToast?: (message: string) => void;
}

type ActivityFilter = 'all' | ActivityCategory;

export const ActivityHistoryView: React.FC<ActivityHistoryViewProps> = ({
  videos,
  onSelectVideo,
  onOpenMonetization,
  onShowToast,
}) => {
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [entries, setEntries] = useState<ActivityHistoryEntry[]>(() =>
    readCombinedActivityHistory(videos)
  );

  useEffect(() => {
    const refresh = () => setEntries(readCombinedActivityHistory(videos));
    refresh();
    window.addEventListener(ACTIVITY_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(ACTIVITY_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [videos]);

  const counts = useMemo(() => {
    let interactions = 0;
    let watches = 0;
    let wallet = 0;
    entries.forEach((item) => {
      if (item.category === 'interaction') interactions += 1;
      else if (item.category === 'watch') watches += 1;
      else if (item.category === 'wallet') wallet += 1;
    });
    return {
      all: entries.length,
      interaction: interactions,
      watch: watches,
      wallet,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        (item.referenceId || '').toLowerCase().includes(q) ||
        (item.statusLabel || '').toLowerCase().includes(q)
      );
    });
  }, [entries, filter, searchQuery]);

  const handleEntryClick = (entry: ActivityHistoryEntry) => {
    audioService.playClickSound();
    if (entry.category === 'wallet') {
      onOpenMonetization?.();
      return;
    }
    if (entry.videoId) {
      onSelectVideo(entry.videoId);
    }
  };

  const getEntryIcon = (entry: ActivityHistoryEntry) => {
    if (entry.category === 'watch') {
      return { icon: 'fa-solid fa-play', color: 'text-cyan-400', bg: 'bg-cyan-500/15 border-cyan-500/30' };
    }
    if (entry.category === 'wallet') {
      if (entry.actionType === 'withdraw' || entry.actionType === 'transfer') {
        return {
          icon: 'fa-solid fa-arrow-up-right-from-square',
          color: 'text-amber-300',
          bg: 'bg-amber-500/15 border-amber-500/35',
        };
      }
      return {
        icon: 'fa-solid fa-wallet',
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/15 border-emerald-500/35',
      };
    }
    switch (entry.actionType) {
      case 'like':
        return { icon: 'fa-solid fa-heart', color: 'text-rose-400', bg: 'bg-rose-500/15 border-rose-500/30' };
      case 'save':
        return { icon: 'fa-solid fa-bookmark', color: 'text-cyan-400', bg: 'bg-cyan-500/15 border-cyan-500/30' };
      case 'follow':
        return { icon: 'fa-solid fa-user-plus', color: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/30' };
      case 'comment':
        return { icon: 'fa-solid fa-comment-dots', color: 'text-amber-300', bg: 'bg-amber-500/15 border-amber-500/30' };
      case 'share':
      default:
        return { icon: 'fa-solid fa-share-nodes', color: 'text-cyan-300', bg: 'bg-cyan-500/15 border-cyan-500/30' };
    }
  };

  return (
    <div className="p-3 space-y-3 text-right animate-in fade-in">
      {/* Header & Overview Metrics */}
      <div className="p-3.5 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <i className="fa-solid fa-clock-rotate-left text-cyan-400 text-xs" />
              <span>سجل النشاط التاريخي</span>
            </h3>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              مراجعة شخصية للمشاهدات، التفاعلات السابقة، وطلبات محفظة ساري X
            </p>
          </div>

          {(counts.interaction > 0 || counts.watch > 0) && (
            <div className="shrink-0">
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-[10px] font-bold text-neutral-300 hover:text-rose-300 transition-colors cursor-pointer"
                >
                  مسح التصفح
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playClickSound();
                      clearPersonalBrowsingHistory();
                      setConfirmClear(false);
                      onShowToast?.('تم مسح سجل المشاهدات والتفاعلات (مع الإبقاء على سجلات المحفظة)');
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-[10px] font-black text-white cursor-pointer"
                  >
                    تأكيد
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[34px] px-2 py-1 rounded-lg bg-neutral-800 text-[10px] font-bold text-neutral-300 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clean Unboxed Typographic Counters */}
        <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-neutral-800/80 text-center">
          <div>
            <div className="text-sm font-black font-mono tabular-nums text-cyan-300">
              {counts.watch}
            </div>
            <div className="text-[10px] text-neutral-400">مشاهدات مسجلة</div>
          </div>
          <div className="border-x border-neutral-800">
            <div className="text-sm font-black font-mono tabular-nums text-rose-300">
              {counts.interaction}
            </div>
            <div className="text-[10px] text-neutral-400">تفاعلات سابقة</div>
          </div>
          <div>
            <div className="text-sm font-black font-mono tabular-nums text-amber-300">
              {counts.wallet}
            </div>
            <div className="text-[10px] text-neutral-400">طلبات المحفظة</div>
          </div>
        </div>
      </div>

      {/* Filter Tabs (Interactive Segmented Control) */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-neutral-900 border border-neutral-800 text-[11px] font-bold">
        {[
          { id: 'all' as const, label: 'الكل', count: counts.all },
          { id: 'interaction' as const, label: 'التفاعلات', count: counts.interaction },
          { id: 'watch' as const, label: 'المشاهدات', count: counts.watch },
          { id: 'wallet' as const, label: 'المحفظة', count: counts.wallet },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              audioService.playClickSound();
              setFilter(tab.id);
            }}
            className={`min-h-[36px] py-1.5 px-1 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap ${
              filter === tab.id
                ? 'bg-neutral-800 text-cyan-300 shadow-xs'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <span>{tab.label}</span>
            <span className="font-mono tabular-nums text-[10px] opacity-80">({tab.count})</span>
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="relative">
        <i className="fa-solid fa-magnifying-glass absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 text-xs" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ابحث في السجل، الفيديوهات، أو أرقام طلبات المحفظة..."
          className="w-full bg-neutral-900 border border-neutral-800 focus:border-cyan-500 rounded-xl pr-9 pl-8 py-2.5 text-xs text-white focus:outline-hidden"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="مسح البحث"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-neutral-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <i className="fa-solid fa-xmark text-xs" />
          </button>
        )}
      </div>

      {/* Activity Timeline List */}
      {filteredEntries.length === 0 ? (
        <div className="p-10 rounded-2xl bg-neutral-900/50 border border-neutral-800/80 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-full bg-neutral-900 border border-neutral-800 mx-auto flex items-center justify-center text-neutral-500 text-lg">
            <i
              className={`fa-solid ${
                filter === 'wallet'
                  ? 'fa-wallet'
                  : filter === 'watch'
                  ? 'fa-film'
                  : 'fa-clock-rotate-left'
              }`}
            />
          </div>
          <p className="text-xs font-bold text-neutral-300">
            {searchQuery
              ? 'لا توجد نتائج مطابقة لبحثك في السجل التاريخي'
              : filter === 'wallet'
              ? 'لم يتم تسجيل أي طلبات سحب أو شحن أو تحويل في محفظة ساري X بعد'
              : filter === 'watch'
              ? 'لا توجد مقاطع فيديو مشاهدة في السجل حالياً'
              : filter === 'interaction'
              ? 'لا توجد تفاعلات مسجلة بعد — تصفح الفيديوهات وتفاعل لتظهر هنا فوراً'
              : 'سجل النشاط التاريخي فارغ حالياً'}
          </p>
          {filter === 'wallet' && onOpenMonetization && (
            <button
              type="button"
              onClick={onOpenMonetization}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black cursor-pointer transition-transform active:scale-95"
            >
              فتح محفظة ساري X
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredEntries.map((entry) => {
            const meta = getEntryIcon(entry);
            const isClickable = entry.category === 'wallet' || Boolean(entry.videoId);
            return (
              <div
                key={entry.id}
                onClick={() => isClickable && handleEntryClick(entry)}
                className={`p-3 rounded-2xl bg-neutral-900/80 border border-neutral-800 flex items-center gap-3 transition-colors ${
                  isClickable ? 'hover:border-cyan-500/45 hover:bg-neutral-900 cursor-pointer' : ''
                }`}
              >
                {/* Thumbnail or Action Icon */}
                {entry.mediaUrl ? (
                  <div className="relative w-12 h-14 rounded-xl overflow-hidden bg-neutral-950 border border-neutral-800 shrink-0">
                    {isVideoMediaUrl(entry.mediaUrl, entry.mediaType) ? (
                      <video
                        src={entry.mediaUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={entry.mediaUrl}
                        alt={entry.title}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div
                      className={`absolute bottom-1 right-1 w-5 h-5 rounded-md border flex items-center justify-center text-[9px] backdrop-blur-md ${meta.bg} ${meta.color}`}
                    >
                      <i className={meta.icon} />
                    </div>
                  </div>
                ) : (
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center text-sm shrink-0 ${meta.bg} ${meta.color}`}
                  >
                    <i className={meta.icon} />
                  </div>
                )}

                {/* Content */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-bold text-white truncate">{entry.title}</h4>
                    {entry.amountLabel && (
                      <span
                        dir="ltr"
                        className={`text-xs font-black font-mono tabular-nums shrink-0 ${
                          entry.amountLabel.startsWith('-') ? 'text-amber-300' : 'text-emerald-400'
                        }`}
                      >
                        {entry.amountLabel}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-neutral-400 truncate">{entry.subtitle}</p>

                  <div className="flex items-center gap-1.5 text-[10px] text-neutral-500 flex-wrap">
                    {entry.statusLabel && (
                      <span
                        className={
                          entry.category === 'wallet' ? 'text-amber-300/90 font-semibold' : 'text-neutral-300'
                        }
                      >
                        {entry.statusLabel}
                      </span>
                    )}
                    {entry.referenceId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span dir="ltr" className="font-mono text-neutral-400">
                          {entry.referenceId}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatActivityRelativeTime(entry.createdAt)}
                    </span>
                  </div>
                </div>

                {isClickable && (
                  <i className="fa-solid fa-chevron-left text-[10px] text-neutral-500 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
