import React, { useEffect, useMemo, useState } from 'react';
import { VideoPost } from '../types.ts';
import { isVideoMediaUrl } from '../services/waveformService.ts';

export type StorySourceType = 'gallery_image' | 'gallery_video' | 'text_only' | 'from_post';

export interface StoryComment {
  id: string;
  author: string;
  text: string;
  time: string;
}

export interface SariStoryItem {
  id: string;
  sourceType: StorySourceType;
  mediaUrl?: string;
  mediaKind?: 'image' | 'video';
  caption: string;
  postRefTitle?: string;
  createdAt: string;
  likes: number;
  isLiked: boolean;
  isSaved: boolean;
  comments: StoryComment[];
}

export interface SamplePostOption {
  id: string;
  title: string;
  preview: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
}

export const STORIES_STORAGE_KEY = 'sari_x_stories_v1';
export const STORIES_UPDATED_EVENT = 'sari_x_stories_updated';

const SAMPLE_POSTS: SamplePostOption[] = [
  {
    id: 'POST-101',
    title: 'لقطات من حلبة الدريفت والسيارات الرياضية',
    preview: 'أقوى استعراض للأداء والمحركات داخل منصة ساري X.',
  },
  {
    id: 'POST-102',
    title: 'جولة تقنية سريعة — إعدادات ودوائر ذكية',
    preview: 'مشاركة أبرز التجارب والابتكارات التقنية في قسم العلوم والتقنية.',
  },
  {
    id: 'POST-103',
    title: 'حكمة اليوم وكلمة من القلب',
    preview: 'كلمات مختصرة تلامس الواقع وتبقى في الذاكرة.',
  },
];

export function readStoredStories(): SariStoryItem[] {
  try {
    const saved = localStorage.getItem(STORIES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read error
  }
  return [];
}

interface SariStorySystemProps {
  availablePosts?: VideoPost[];
  authorName?: string;
  initialOpenCreator?: boolean;
  initialStoryId?: string | null;
  onNotify?: (msg: string) => void;
}

export const SariStorySystem: React.FC<SariStorySystemProps> = ({
  availablePosts,
  authorName = 'مستخدم ساري X',
  initialOpenCreator = false,
  initialStoryId = null,
  onNotify,
}) => {
  const [stories, setStories] = useState<SariStoryItem[]>(() => readStoredStories());

  const [isCreatorOpen, setIsCreatorOpen] = useState<boolean>(initialOpenCreator);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(initialStoryId);

  const postOptions: SamplePostOption[] = useMemo(() => {
    if (availablePosts && availablePosts.length > 0) {
      return availablePosts.slice(0, 12).map((p) => ({
        id: p.id,
        title: p.postTitle || p.carSpecs?.model || p.caption.slice(0, 42) || 'منشور ساري X',
        preview: p.caption,
        mediaUrl: p.mediaUrl,
        mediaType: p.mediaType,
      }));
    }
    return SAMPLE_POSTS;
  }, [availablePosts]);

  // حقول إنشاء القصة
  const [sourceType, setSourceType] = useState<StorySourceType>('gallery_image');
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [mediaKind, setMediaKind] = useState<'image' | 'video' | null>(null);
  const [caption, setCaption] = useState<string>('');
  const [selectedPostId, setSelectedPostId] = useState<string>(
    () => postOptions[0]?.id || SAMPLE_POSTS[0].id
  );
  const [commentDraft, setCommentDraft] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialOpenCreator) {
      setIsCreatorOpen(true);
    }
  }, [initialOpenCreator]);

  useEffect(() => {
    if (initialStoryId) {
      setActiveStoryId(initialStoryId);
    }
  }, [initialStoryId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORIES_STORAGE_KEY, JSON.stringify(stories));
      window.dispatchEvent(new Event(STORIES_UPDATED_EVENT));
    } catch {
      // Ignore storage write error
    }
  }, [stories]);

  const handleOpenCreator = () => {
    setErrorMsg(null);
    setIsCreatorOpen(true);
  };

  const handlePickFromGallery = (
    e: React.ChangeEvent<HTMLInputElement>,
    expectedKind: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setMediaKind(expectedKind);
    setSourceType(expectedKind === 'image' ? 'gallery_image' : 'gallery_video');
    setErrorMsg(null);

    if (expectedKind === 'image' && file.size <= 2 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMediaUrl(reader.result);
        } else {
          setMediaUrl(URL.createObjectURL(file));
        }
      };
      reader.readAsDataURL(file);
    } else {
      setMediaUrl(URL.createObjectURL(file));
    }
  };

  const handlePublishStory = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedCaption = caption.trim();
    const chosenPost =
      postOptions.find((p) => p.id === selectedPostId) ||
      SAMPLE_POSTS.find((p) => p.id === selectedPostId);

    if (sourceType === 'gallery_image' || sourceType === 'gallery_video') {
      if (!mediaUrl) {
        setErrorMsg('اختر صورة أو فيديو من المعرض أولاً.');
        return;
      }
    } else if (sourceType === 'text_only') {
      if (!trimmedCaption) {
        setErrorMsg('اكتب نص القصة قبل النشر.');
        return;
      }
    }

    const postIsVideo =
      sourceType === 'from_post' && chosenPost?.mediaUrl
        ? isVideoMediaUrl(chosenPost.mediaUrl, chosenPost.mediaType)
        : false;

    const newStory: SariStoryItem = {
      id: `STY-${Date.now().toString().slice(-6)}`,
      sourceType,
      mediaUrl:
        sourceType === 'gallery_image' || sourceType === 'gallery_video'
          ? mediaUrl
          : sourceType === 'from_post'
          ? chosenPost?.mediaUrl
          : undefined,
      mediaKind:
        sourceType === 'gallery_video'
          ? 'video'
          : sourceType === 'gallery_image'
          ? 'image'
          : sourceType === 'from_post' && chosenPost?.mediaUrl
          ? postIsVideo
            ? 'video'
            : 'image'
          : undefined,
      caption:
        trimmedCaption ||
        (sourceType === 'from_post' && chosenPost
          ? chosenPost.preview
          : 'قصة جديدة على ساري X'),
      postRefTitle: sourceType === 'from_post' && chosenPost ? chosenPost.title : undefined,
      createdAt: new Date().toLocaleTimeString('ar-YE', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      likes: 0,
      isLiked: false,
      isSaved: false,
      comments: [],
    };

    setStories((prev) => [newStory, ...prev]);
    setActiveStoryId(newStory.id);
    setCaption('');
    setMediaUrl('');
    setMediaKind(null);
    setIsCreatorOpen(false);
    onNotify?.('تم نشر وحفظ القصة في لحظاتك المميزة ✨');
  };

  const toggleLike = (id: string) => {
    setStories((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextLiked = !item.isLiked;
        return {
          ...item,
          isLiked: nextLiked,
          likes: nextLiked ? item.likes + 1 : Math.max(0, item.likes - 1),
        };
      })
    );
  };

  const toggleSaveStory = (id: string) => {
    setStories((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextSaved = !item.isSaved;
        onNotify?.(nextSaved ? 'تم حفظ القصة في المفضلة ✓' : 'تمت إزالة القصة من المحفوظات');
        return { ...item, isSaved: nextSaved };
      })
    );
  };

  const handleAddComment = (id: string, e: React.FormEvent) => {
    e.preventDefault();
    const cleanComment = commentDraft.trim();
    if (!cleanComment) return;

    const newComment: StoryComment = {
      id: `CMT-${Date.now().toString().slice(-5)}`,
      author: authorName || 'مستخدم ساري X',
      text: cleanComment,
      time: new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
    };

    setStories((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, comments: [...item.comments, newComment] } : item
      )
    );
    setCommentDraft('');
  };

  const currentStory = stories.find((s) => s.id === activeStoryId) || stories[0] || null;
  const currentStoryIsVideo = currentStory?.mediaUrl
    ? currentStory.sourceType === 'gallery_video' ||
      currentStory.mediaKind === 'video' ||
      isVideoMediaUrl(currentStory.mediaUrl, currentStory.mediaKind)
    : false;

  return (
    <div className="bg-zinc-950 text-white p-4 rounded-2xl border border-zinc-800 max-w-md mx-auto space-y-4 text-xs">
      {/* زر فتح إضافة قصة */}
      <button
        type="button"
        onClick={handleOpenCreator}
        className="w-full flex items-center justify-between bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 px-4 py-3 rounded-xl transition cursor-pointer"
      >
        <span className="font-bold text-amber-300">
          افتح لإضافة قصة جديدة إلى لحظاتك المميزة
        </span>
        <span className="bg-amber-500 text-black font-bold px-2.5 py-1 rounded-lg text-[11px] shrink-0">
          + قصة
        </span>
      </button>

      {/* نافذة إنشاء القصة */}
      {isCreatorOpen && (
        <form
          onSubmit={handlePublishStory}
          className="bg-zinc-900 border border-zinc-700 p-3.5 rounded-2xl space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-amber-400">إنشاء قصة جديدة</h4>
            <button
              type="button"
              onClick={() => setIsCreatorOpen(false)}
              className="text-zinc-400 hover:text-white px-2 py-1 cursor-pointer"
            >
              إغلاق ✕
            </button>
          </div>

          {/* اختيار مصدر القصة */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSourceType('gallery_image');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-lg font-bold border cursor-pointer ${
                sourceType === 'gallery_image'
                  ? 'bg-amber-500 text-black border-amber-500'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              صورة من المعرض
            </button>

            <button
              type="button"
              onClick={() => {
                setSourceType('gallery_video');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-lg font-bold border cursor-pointer ${
                sourceType === 'gallery_video'
                  ? 'bg-amber-500 text-black border-amber-500'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              فيديو من المعرض
            </button>

            <button
              type="button"
              onClick={() => {
                setSourceType('text_only');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-lg font-bold border cursor-pointer ${
                sourceType === 'text_only'
                  ? 'bg-amber-500 text-black border-amber-500'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              قصة نصية
            </button>

            <button
              type="button"
              onClick={() => {
                setSourceType('from_post');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-lg font-bold border cursor-pointer ${
                sourceType === 'from_post'
                  ? 'bg-amber-500 text-black border-amber-500'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              من المنشورات
            </button>
          </div>

          {/* التقاط ملف من المعرض */}
          {sourceType === 'gallery_image' && (
            <div>
              <label className="block text-zinc-300 mb-1">اختر صورة من المعرض:</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handlePickFromGallery(e, 'image')}
                className="w-full text-[11px] text-zinc-300 file:ml-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-amber-500 file:text-black file:font-bold cursor-pointer"
              />
            </div>
          )}

          {sourceType === 'gallery_video' && (
            <div>
              <label className="block text-zinc-300 mb-1">اختر فيديو من المعرض:</label>
              <input
                type="file"
                accept="video/*"
                onChange={(e) => handlePickFromGallery(e, 'video')}
                className="w-full text-[11px] text-zinc-300 file:ml-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-amber-500 file:text-black file:font-bold cursor-pointer"
              />
            </div>
          )}

          {/* اختيار منشور جاهز */}
          {sourceType === 'from_post' && (
            <div>
              <label className="block text-zinc-300 mb-1">اختر منشوراً لإضافته كقصة:</label>
              <select
                value={selectedPostId}
                onChange={(e) => setSelectedPostId(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white"
              >
                {postOptions.map((post) => (
                  <option key={post.id} value={post.id}>
                    {post.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* معاينة الوسائط المختارة */}
          {mediaUrl && (sourceType === 'gallery_image' || sourceType === 'gallery_video') && (
            <div className="rounded-xl overflow-hidden border border-zinc-700 bg-black">
              {mediaKind === 'video' ? (
                <video src={mediaUrl} controls className="w-full max-h-48 object-contain" />
              ) : (
                <img src={mediaUrl} alt="معاينة القصة" className="w-full max-h-48 object-contain" />
              )}
            </div>
          )}

          {/* إضافة نص أو تعليق */}
          <div>
            <label className="block text-zinc-300 mb-1">نص القصة / تعليق:</label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="اكتب نصاً أو تعليقاً على القصة..."
              className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2 text-white focus:border-amber-400 focus:outline-hidden"
            />
          </div>

          {errorMsg && <p className="text-rose-400 font-semibold">{errorMsg}</p>}

          <button
            type="submit"
            className="w-full bg-amber-500 hover:bg-amber-400 text-black font-bold py-2.5 rounded-xl transition cursor-pointer"
          >
            نشر وحفظ القصة
          </button>
        </form>
      )}

      {/* شريط القصص المحفوظة */}
      {stories.length > 0 && (
        <div className="space-y-2">
          <p className="font-bold text-zinc-300">القصص ({stories.length})</p>
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {stories.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveStoryId(st.id)}
                className={`px-3 py-1.5 rounded-full border shrink-0 font-semibold cursor-pointer ${
                  currentStory?.id === st.id
                    ? 'bg-amber-500 text-black border-amber-500'
                    : 'bg-zinc-900 text-zinc-200 border-zinc-700'
                }`}
              >
                {st.postRefTitle ? 'منشور' : st.sourceType === 'gallery_video' ? 'فيديو' : 'قصة'} •{' '}
                {st.createdAt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* عرض القصة والتفاعل معها (إعجاب، تعليق، حفظ) */}
      {currentStory && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="truncate">{currentStory.postRefTitle || 'قصة مباشرة'}</span>
            <span className="shrink-0">{currentStory.createdAt}</span>
          </div>

          {currentStory.mediaUrl && currentStoryIsVideo && (
            <video
              src={currentStory.mediaUrl}
              controls
              playsInline
              className="w-full max-h-56 rounded-xl bg-black object-contain"
            />
          )}

          {currentStory.mediaUrl && !currentStoryIsVideo && (
            <img
              src={currentStory.mediaUrl}
              alt="قصة"
              className="w-full max-h-56 rounded-xl bg-black object-contain"
            />
          )}

          <p className="text-sm font-semibold text-white leading-relaxed">{currentStory.caption}</p>

          {/* أزرار الإعجاب والحفظ */}
          <div className="flex items-center gap-2 pt-1 border-t border-zinc-800">
            <button
              type="button"
              onClick={() => toggleLike(currentStory.id)}
              className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                currentStory.isLiked
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-700'
              }`}
            >
              إعجاب ({currentStory.likes})
            </button>

            <button
              type="button"
              onClick={() => toggleSaveStory(currentStory.id)}
              className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                currentStory.isSaved
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-700'
              }`}
            >
              {currentStory.isSaved ? 'محفوظة ✓' : 'حفظ القصة'}
            </button>
          </div>

          {/* التعليقات */}
          <div className="space-y-2 pt-1">
            <form onSubmit={(e) => handleAddComment(currentStory.id, e)} className="flex gap-1.5">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="اكتب تعليقاً على القصة..."
                className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white focus:border-amber-400 focus:outline-hidden"
              />
              <button
                type="submit"
                className="bg-zinc-800 hover:bg-zinc-700 text-amber-300 font-bold px-3 rounded-lg cursor-pointer shrink-0"
              >
                تعليق
              </button>
            </form>

            {currentStory.comments.length > 0 && (
              <div className="space-y-1 max-h-28 overflow-y-auto no-scrollbar">
                {currentStory.comments.map((c) => (
                  <div
                    key={c.id}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 flex justify-between gap-2 text-[11px]"
                  >
                    <span className="min-w-0 break-words">
                      <strong className="text-amber-300">{c.author}:</strong> {c.text}
                    </span>
                    <span className="text-zinc-500 shrink-0">{c.time}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
