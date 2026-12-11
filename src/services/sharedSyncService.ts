import { CommentItem, VideoPost } from '../types.ts';
import { apiUrl } from '../config/apiConfig.ts';
import type { SariEmergencyState } from '../utils/emergencySystem.ts';

export interface SharedPostStats {
  likesDelta: number;
  comments: CommentItem[];
}

export interface SharedFeedSnapshot {
  posts: VideoPost[];
  deletedIds: string[];
  interactions: Record<string, SharedPostStats>;
  live: SharedLiveRoomState;
  serverTime?: number;
}

export interface SharedLiveComment {
  id: string;
  user: string;
  badge: string;
  text: string;
  isHost?: boolean;
  replyTo?: {
    user: string;
    text: string;
  };
  createdAt: number;
}

export interface SharedLiveRoomState {
  isActive: boolean;
  title: string;
  hostName: string;
  viewersCount: number;
  likesCount: number;
  comments: SharedLiveComment[];
  updatedAt: number;
}

export interface SharedSyncUserPayload {
  id?: string;
  phone: string;
  email: string;
  name: string;
  handle: string;
  avatar?: string;
}

export type SharedSyncEvent =
  | { type: 'post_created'; post: VideoPost }
  | { type: 'post_updated'; post: VideoPost }
  | { type: 'post_deleted'; postId: string }
  | { type: 'post_liked'; postId: string; likesDelta: number }
  | { type: 'post_commented'; postId: string; comment: CommentItem }
  | { type: 'live_state'; live: SharedLiveRoomState }
  | { type: 'live_comment'; comment: SharedLiveComment }
  | { type: 'emergency_state'; emergencyState: SariEmergencyState };

const MAX_SYNC_MEDIA_BYTES = 58 * 1024 * 1024;
const IMAGE_DATA_OR_EXT_REGEX = /\.(jpg|jpeg|png|webp|gif|bmp|svg|avif|heic|heif)(\?|$)/i;
const CACHED_CLOUD_POSTS_KEY = 'sari_x_cached_cloud_posts_v1';
const PENDING_SYNC_POSTS_KEY = 'sari_x_pending_sync_posts_v1';

function isImageUrlOnly(url?: string | null): boolean {
  if (!url) return false;
  return url.startsWith('data:image/') || IMAGE_DATA_OR_EXT_REGEX.test(url);
}

function isAudioUrlOnly(url?: string | null): boolean {
  if (!url) return false;
  return (
    url.startsWith('data:audio/') ||
    /\.(mp3|wav|m4a|weba|aac|ogg)(\?|$)/i.test(url)
  );
}

function resolveMediaEndpointUrl(url?: string): string | undefined {
  if (!url) return url;
  if (url.startsWith('/api/sync/media/')) {
    return apiUrl(url);
  }
  return url;
}

export function hydrateSharedPostUrls(post: VideoPost): VideoPost {
  const hydratedMediaUrl = resolveMediaEndpointUrl(post.mediaUrl) || post.mediaUrl;
  const hydratedPosterUrl = resolveMediaEndpointUrl(post.posterUrl);
  const isSyncedVideo =
    typeof hydratedMediaUrl === 'string' &&
    hydratedMediaUrl.includes('/api/sync/media/') &&
    !isImageUrlOnly(hydratedMediaUrl) &&
    !isAudioUrlOnly(hydratedMediaUrl);

  const hydratedAudioEng = post.audioEngineering
    ? {
        ...post.audioEngineering,
        voiceoverTracks: Array.isArray(post.audioEngineering.voiceoverTracks)
          ? post.audioEngineering.voiceoverTracks.map((t) => ({
              ...t,
              audioUrl: resolveMediaEndpointUrl(t.audioUrl) || t.audioUrl,
            }))
          : post.audioEngineering.voiceoverTracks,
        audioLayers: Array.isArray(post.audioEngineering.audioLayers)
          ? post.audioEngineering.audioLayers.map((layer) => ({
              ...layer,
              audioUrl: resolveMediaEndpointUrl(layer.audioUrl),
            }))
          : post.audioEngineering.audioLayers,
      }
    : undefined;

  return {
    ...post,
    mediaUrl: hydratedMediaUrl,
    posterUrl: hydratedPosterUrl,
    audioEngineering: hydratedAudioEng,
    mediaType: isImageUrlOnly(hydratedMediaUrl)
      ? 'image'
      : isSyncedVideo
      ? 'video'
      : post.mediaType,
  };
}

export function readCachedCloudPosts(): VideoPost[] {
  try {
    const raw = localStorage.getItem(CACHED_CLOUD_POSTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p): p is VideoPost => Boolean(p && typeof p.id === 'string'))
      .map(hydrateSharedPostUrls);
  } catch {
    return [];
  }
}

export function writeCachedCloudPosts(posts: VideoPost[]): void {
  try {
    const clean = posts
      .filter((p) => !p.id.startsWith('v') || p.id.length > 4)
      .slice(0, 120)
      .map((p) => ({
        ...p,
        mediaUrl: p.mediaUrl?.startsWith('blob:') ? p.posterUrl || p.mediaUrl : p.mediaUrl,
      }));
    localStorage.setItem(CACHED_CLOUD_POSTS_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

function readPendingSyncQueue(): VideoPost[] {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_POSTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function enqueuePendingSyncPost(post: VideoPost): void {
  try {
    if (post.mediaUrl?.startsWith('blob:')) {
      // Cannot serialize ephemeral blob across full app restarts, still keep metadata/poster if available
      const safe = sanitizePostForTransport(post, null, null);
      const current = readPendingSyncQueue().filter((p) => p.id !== safe.id);
      localStorage.setItem(PENDING_SYNC_POSTS_KEY, JSON.stringify([safe, ...current].slice(0, 20)));
      return;
    }
    const current = readPendingSyncQueue().filter((p) => p.id !== post.id);
    localStorage.setItem(PENDING_SYNC_POSTS_KEY, JSON.stringify([post, ...current].slice(0, 20)));
  } catch {
    // Ignore quota errors
  }
}

function removePendingSyncPost(postId: string): void {
  try {
    const next = readPendingSyncQueue().filter((p) => p.id !== postId);
    localStorage.setItem(PENDING_SYNC_POSTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

async function uploadMediaForSync(
  sourceUrl?: string,
  fileFormat?: string,
  fallbackMime = 'video/mp4'
): Promise<string | null> {
  if (!sourceUrl) return null;
  const shouldUpload =
    sourceUrl.startsWith('blob:') ||
    (sourceUrl.startsWith('data:') && sourceUrl.length > 65000);
  if (!shouldUpload) return null;

  try {
    const blobRes = await fetch(sourceUrl);
    if (!blobRes.ok) return null;
    const blob = await blobRes.blob();
    if (!blob || blob.size === 0 || blob.size > MAX_SYNC_MEDIA_BYTES) {
      return null;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 90000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': blob.type || fallbackMime,
      };
      const extHint = (fileFormat || '').split(/[·\s/]/)[0]?.trim();
      if (extHint) {
        headers['X-File-Ext'] = extHint;
      }

      const uploadRes = await fetch(apiUrl('/api/sync/media'), {
        method: 'POST',
        headers,
        body: blob,
        signal: controller.signal,
      });
      if (!uploadRes.ok) return null;
      const data = (await uploadRes.json()) as { ok?: boolean; url?: string };
      if (data?.ok && typeof data.url === 'string' && data.url.startsWith('/api/sync/media/')) {
        return data.url;
      }
      return null;
    } finally {
      window.clearTimeout(timeoutId);
    }
  } catch {
    return null;
  }
}

function sanitizePostForTransport(
  post: VideoPost,
  uploadedMediaPath?: string | null,
  uploadedPosterPath?: string | null
): VideoPost {
  const safePosterUrl =
    uploadedPosterPath ||
    (post.posterUrl && !post.posterUrl.startsWith('blob:') ? post.posterUrl : undefined);

  if (uploadedMediaPath) {
    const isUploadedImage = post.mediaType === 'image' || isImageUrlOnly(uploadedMediaPath);
    return {
      ...post,
      mediaUrl: uploadedMediaPath,
      posterUrl: safePosterUrl,
      mediaType: isUploadedImage ? 'image' : 'video',
    };
  }

  const safeMediaUrl =
    post.mediaUrl && !post.mediaUrl.startsWith('blob:')
      ? post.mediaUrl
      : safePosterUrl || '/src/assets/images/clean_media_studio_1795292281651.jpg';

  return {
    ...post,
    mediaUrl: safeMediaUrl,
    posterUrl: safePosterUrl,
    mediaType: isImageUrlOnly(safeMediaUrl) ? 'image' : post.mediaType,
  };
}

export async function fetchSharedFeed(): Promise<SharedFeedSnapshot | null> {
  try {
    const res = await fetch(apiUrl('/api/sync/feed'), { cache: 'no-store' });
    if (!res.ok) return null;
    const raw = (await res.json()) as SharedFeedSnapshot;
    const hydratedPosts = Array.isArray(raw.posts) ? raw.posts.map(hydrateSharedPostUrls) : [];
    writeCachedCloudPosts(hydratedPosts);
    return {
      ...raw,
      posts: hydratedPosts,
    };
  } catch {
    return null;
  }
}

export async function publishSharedPost(post: VideoPost): Promise<VideoPost | null> {
  try {
    const fallbackMime =
      post.mediaType === 'image' ? 'image/jpeg' : 'video/mp4';
    const mediaExtHint =
      post.mediaType === 'image' ? 'jpg' : post.fileFormat || 'mp4';

    const [uploadedMediaPath, uploadedPosterPath] = await Promise.all([
      uploadMediaForSync(post.mediaUrl, mediaExtHint, fallbackMime),
      post.posterUrl && (post.posterUrl.startsWith('blob:') || post.posterUrl.startsWith('data:image/'))
        ? uploadMediaForSync(post.posterUrl, 'jpg', 'image/jpeg')
        : Promise.resolve(null),
    ]);

    let preparedAudioEng = post.audioEngineering;
    if (preparedAudioEng) {
      const nextVoiceoverTracks = Array.isArray(preparedAudioEng.voiceoverTracks)
        ? (
            await Promise.all(
              preparedAudioEng.voiceoverTracks.map(async (track) => {
                if (!track.audioUrl?.startsWith('blob:') && !track.audioUrl?.startsWith('data:')) {
                  return track;
                }
                const uploadedUrl = await uploadMediaForSync(track.audioUrl, 'weba', 'audio/webm');
                if (!uploadedUrl && track.audioUrl.startsWith('blob:')) return null;
                return {
                  ...track,
                  audioUrl: uploadedUrl || track.audioUrl,
                };
              })
            )
          ).filter((t): t is NonNullable<typeof t> => t !== null)
        : preparedAudioEng.voiceoverTracks;

      const nextAudioLayers = Array.isArray(preparedAudioEng.audioLayers)
        ? await Promise.all(
            preparedAudioEng.audioLayers.map(async (layer) => {
              if (!layer.audioUrl?.startsWith('blob:') && !layer.audioUrl?.startsWith('data:')) {
                return layer;
              }
              const uploadedUrl = await uploadMediaForSync(layer.audioUrl, 'mp3', 'audio/mpeg');
              return {
                ...layer,
                audioUrl: uploadedUrl || (layer.audioUrl.startsWith('blob:') ? undefined : layer.audioUrl),
              };
            })
          )
        : preparedAudioEng.audioLayers;

      preparedAudioEng = {
        ...preparedAudioEng,
        voiceoverTracks: nextVoiceoverTracks,
        audioLayers: nextAudioLayers,
      };
    }

    const postWithAudio = preparedAudioEng
      ? { ...post, audioEngineering: preparedAudioEng }
      : post;
    const payload = sanitizePostForTransport(
      postWithAudio,
      uploadedMediaPath,
      uploadedPosterPath
    );

    const res = await fetch(apiUrl('/api/sync/posts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ post: payload }),
    });
    if (!res.ok) {
      enqueuePendingSyncPost(payload);
      return null;
    }
    const data = (await res.json()) as { ok?: boolean; post?: VideoPost };
    if (data?.post) {
      removePendingSyncPost(post.id);
      return hydrateSharedPostUrls(data.post);
    }
    return null;
  } catch {
    enqueuePendingSyncPost(post);
    return null;
  }
}

export async function flushPendingSharedPosts(): Promise<VideoPost[]> {
  const queue = readPendingSyncQueue();
  if (queue.length === 0) return [];
  const synced: VideoPost[] = [];
  for (const item of queue) {
    try {
      const res = await fetch(apiUrl('/api/sync/posts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post: item }),
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; post?: VideoPost };
        removePendingSyncPost(item.id);
        if (data?.post) {
          synced.push(hydrateSharedPostUrls(data.post));
        }
      }
    } catch {
      // Keep remaining items in queue for next reconnect
      break;
    }
  }
  return synced;
}

export async function updateSharedPost(
  postId: string,
  patch: Partial<VideoPost>
): Promise<void> {
  try {
    await fetch(apiUrl(`/api/sync/posts/${encodeURIComponent(postId)}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patch }),
    });
  } catch {
    // Non-fatal
  }
}

export async function registerSharedUser(
  user: SharedSyncUserPayload
): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('/api/sync/users'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncSharedPostLike(postId: string, liked: boolean): Promise<void> {
  try {
    await fetch(apiUrl(`/api/sync/posts/${encodeURIComponent(postId)}/like`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta: liked ? 1 : -1 }),
    });
  } catch {
    // Non-fatal
  }
}

export async function syncSharedPostComment(
  postId: string,
  comment: CommentItem
): Promise<void> {
  try {
    const uploadedAudio =
      comment.audioUrl && (comment.audioUrl.startsWith('blob:') || comment.audioUrl.startsWith('data:'))
        ? await uploadMediaForSync(comment.audioUrl, 'weba', 'audio/webm')
        : null;
    const safeComment: CommentItem = {
      ...comment,
      audioUrl: uploadedAudio || (comment.audioUrl?.startsWith('blob:') ? undefined : comment.audioUrl),
    };
    await fetch(apiUrl(`/api/sync/posts/${encodeURIComponent(postId)}/comments`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment: safeComment }),
    });
  } catch {
    // Non-fatal
  }
}

export async function deleteSharedPost(postId: string): Promise<void> {
  removePendingSyncPost(postId);
  try {
    await fetch(apiUrl(`/api/sync/posts/${encodeURIComponent(postId)}`), {
      method: 'DELETE',
    });
  } catch {
    // Non-fatal
  }
}

export async function updateSharedLiveState(patch: {
  isActive?: boolean;
  title?: string;
  hostName?: string;
  viewersCount?: number;
  likesDelta?: number;
}): Promise<void> {
  try {
    await fetch(apiUrl('/api/sync/live/state'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  } catch {
    // Non-fatal
  }
}

export async function sendSharedLiveComment(comment: Omit<SharedLiveComment, 'createdAt'>): Promise<void> {
  try {
    await fetch(apiUrl('/api/sync/live/comments'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        comment: {
          ...comment,
          createdAt: Date.now(),
        },
      }),
    });
  } catch {
    // Non-fatal
  }
}

export function subscribeSharedSyncEvents(
  onEvent: (event: SharedSyncEvent) => void
): () => void {
  if (typeof EventSource === 'undefined') {
    return () => {};
  }

  let closed = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;

  const connect = () => {
    if (closed) return;
    try {
      source = new EventSource(apiUrl('/api/sync/events'));
      source.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as SharedSyncEvent;
          if (parsed && typeof parsed === 'object' && 'type' in parsed) {
            if ((parsed.type === 'post_created' || parsed.type === 'post_updated') && parsed.post) {
              onEvent({
                ...parsed,
                post: hydrateSharedPostUrls(parsed.post),
              });
              return;
            }
            onEvent(parsed);
          }
        } catch {
          // Ignore heartbeat or malformed chunks
        }
      };
      source.onerror = () => {
        source?.close();
        source = null;
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 4500);
        }
      };
    } catch {
      if (!closed) {
        reconnectTimer = window.setTimeout(connect, 5000);
      }
    }
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    source?.close();
    source = null;
  };
}
