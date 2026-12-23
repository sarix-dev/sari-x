import React, { useState, useEffect } from "react";
import { VideoPost } from "../types.ts";
import { SariXBrandEmblem } from "./SariXBrandEmblem.tsx";
import { aiService } from "../services/aiService.ts";
import { isSecretOwnerCommand } from "../utils/emergencySystem.ts";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  videos: VideoPost[];
  onSelectVideo: (videoId: string) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  videos,
  onSelectVideo,
}) => {
  const [query, setQuery] = useState("");
  const [searchHistory, setSearchHistory] = useState<string[]>([
    "استوديو التصوير 4K",
    "تقنيات الذكاء الاصطناعي",
    "ساعات وإكسسوارات عصرية",
    "عطور شرقية وعود أصيل",
  ]);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);

  useEffect(() => {
    const predictions = aiService.predictSearchQueries(searchHistory, query);
    setAiSuggestions(predictions);
  }, [query, searchHistory]);

  useEffect(() => {
    if (!isOpen) return;
    const onHardwareBack = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("sari:hardware-back", onHardwareBack, true);
    return () => window.removeEventListener("sari:hardware-back", onHardwareBack, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const triggerSecretOwnerGate = () => {
    setQuery("");
    onClose();
    window.dispatchEvent(new CustomEvent("sari:open-secret-owner-gate"));
  };

  const handleSearchExecute = (q: string) => {
    if (!q.trim()) return;
    if (isSecretOwnerCommand(q)) {
      triggerSecretOwnerGate();
      return;
    }
    setQuery(q);
    if (!searchHistory.includes(q.trim())) {
      setSearchHistory((prev) => [q.trim(), ...prev.slice(0, 9)]);
    }
  };

  const handleRemoveHistoryItem = (itemToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSearchHistory((prev) => prev.filter((item) => item !== itemToRemove));
  };

  const handleClearAllHistory = () => {
    setSearchHistory([]);
  };

  const trendingTags = [
    "#ساري_X",
    "#السوق_المفتوح",
    "#العلوم_والتقنية",
    "#إكسسوارات",
    "#قصص_وروايات",
    "#طاقة_شمسية",
  ];

  const filteredVideos = videos.filter((v) => {
    const q = query.toLowerCase().trim();
    if (!q) return false;
    return (
      v.caption.toLowerCase().includes(q) ||
      v.creator.name.toLowerCase().includes(q) ||
      v.creator.handle.toLowerCase().includes(q) ||
      v.carSpecs.model.toLowerCase().includes(q) ||
      v.tags.some((t) => t.toLowerCase().includes(q.replace("#", "")))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 backdrop-blur-md p-4 pt-10 animate-in fade-in">
      <div className="w-full max-w-[440px] bg-neutral-900 border border-neutral-800 rounded-3xl p-4 shadow-2xl flex flex-col max-h-[88vh]">
        {/* Search header */}
        <div className="flex items-center gap-3 pb-3 border-b border-neutral-800">
          <SariXBrandEmblem size={24} />
          <div className="relative flex-1">
            <i className="fa-solid fa-magnifying-glass absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                if (isSecretOwnerCommand(next)) {
                  triggerSecretOwnerGate();
                  return;
                }
                setQuery(next);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const val = e.currentTarget.value || query;
                  if (isSecretOwnerCommand(val)) {
                    e.preventDefault();
                    triggerSecretOwnerGate();
                    return;
                  }
                  if (e.nativeEvent.isComposing) return;
                  handleSearchExecute(val);
                }
              }}
              placeholder="ابحث عن منتج، فيديو، مبدع، أو قسم..."
              className="w-full bg-neutral-950 text-white placeholder-neutral-500 text-xs rounded-full pr-9 pl-8 py-2.5 border border-neutral-800 focus:outline-hidden focus:border-cyan-500 transition-colors"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs hover:text-white"
              >
                ✕
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-xs font-bold text-neutral-400 hover:text-white"
          >
            إلغاء
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3.5 mt-2.5 no-scrollbar">
          {/* AI SEARCH ASSISTANT BANNER & PREDICTIVE QUERIES */}
          <div className="p-3 bg-linear-to-r from-neutral-950 via-cyan-950/40 to-neutral-950 rounded-2xl border border-cyan-800/60">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 rounded-lg bg-cyan-500 text-black flex items-center justify-center text-[10px]">
                  <i className="fa-solid fa-microchip" />
                </div>
                <span className="text-xs font-bold text-cyan-300">
                  توصيات الذكاء الاصطناعي الذكية (AI Search)
                </span>
              </div>
              <span className="text-[9px] text-cyan-400 font-mono bg-cyan-950 px-1.5 py-0.5 rounded-sm border border-cyan-800">
                Predictive AI
              </span>
            </div>

            <div className="space-y-1.5">
              {aiSuggestions.map((suggestion, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSearchExecute(suggestion.replace("#", ""))}
                  className="w-full text-right p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800/80 text-xs text-neutral-200 hover:text-cyan-400 flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 truncate">
                    <i className="fa-solid fa-sparkles text-cyan-400 text-[10px]" />
                    <span className="truncate">{suggestion}</span>
                  </div>
                  <i className="fa-solid fa-arrow-turn-down-left text-[10px] text-neutral-500" />
                </button>
              ))}
            </div>
          </div>

          {/* SEARCH HISTORY */}
          {searchHistory.length > 0 && !query && (
            <div className="p-3 bg-neutral-950/60 rounded-2xl border border-neutral-800/80">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-300">
                  <i className="fa-solid fa-clock-rotate-left text-neutral-500 text-[11px]" />
                  <span>سجل الاستعلامات السابقة</span>
                </div>
                <button
                  onClick={handleClearAllHistory}
                  className="text-[10px] text-red-400 hover:text-red-300 font-bold transition-colors cursor-pointer"
                >
                  مسح السجل
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {searchHistory.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => handleSearchExecute(item)}
                    className="flex items-center gap-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 rounded-lg px-2.5 py-1 text-xs text-neutral-300 cursor-pointer transition-colors group"
                  >
                    <span>{item}</span>
                    <button
                      onClick={(e) => handleRemoveHistoryItem(item, e)}
                      className="text-neutral-500 hover:text-red-400 text-[10px] ml-1"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Trending Tags pills */}
          {!query && (
            <div className="py-1">
              <div className="text-[11px] font-bold text-neutral-400 mb-2">
                الأكثر بحثاً في عالم ساري X
              </div>
              <div className="flex flex-wrap gap-1.5">
                {trendingTags.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => handleSearchExecute(tag.replace("#", ""))}
                    className="text-[11px] bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 rounded-lg px-2.5 py-1 transition-colors cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Search Results */}
          {query && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-neutral-400 mb-1">
                نتائج البحث عن "{query}": ({filteredVideos.length})
              </div>
              {filteredVideos.length === 0 ? (
                <div className="text-center py-10 text-neutral-500 text-xs">
                  لم يتم العثور على نتائج لـ "{query}" في مرآب ساري X
                </div>
              ) : (
                filteredVideos.map((video) => (
                  <div
                    key={video.id}
                    onClick={() => {
                      onSelectVideo(video.id);
                      onClose();
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-neutral-800/70 transition-colors cursor-pointer border border-transparent hover:border-neutral-700"
                  >
                    <img
                      src={video.mediaUrl}
                      alt={video.carSpecs.model}
                      className="w-14 h-18 object-cover rounded-lg shrink-0 border border-neutral-700"
                    />
                    <div className="flex-1 min-w-0 text-right">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white truncate">
                          {video.carSpecs.model}
                        </span>
                        <span className="text-[10px] text-cyan-400 font-bold bg-cyan-950/80 px-1.5 py-0.5 rounded-sm">
                          {video.carSpecs.horsepower}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400 truncate mt-1">
                        @{video.creator.handle} · {video.creator.name}
                      </p>
                      <p className="text-[10px] text-neutral-500 truncate mt-0.5">
                        {video.caption}
                      </p>
                    </div>
                    <div className="text-neutral-500 text-xs">
                      <i className="fa-solid fa-chevron-left" />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
