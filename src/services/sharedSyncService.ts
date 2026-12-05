import { CommentItem, VideoPost } from '../types.ts';
import { apiUrl } from '../config/apiConfig.ts';

export interface SharedPostStats {
  likesDelta: number;
  comments: CommentItem[];
}

export interface SharedFeedSnapshot {
  posts: VideoPost[];
  deletedIds: string[];
  interactions: Record<string, SharedPostStats>;
  live: SharedLiveRoomState;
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

export type SharedSyncEvent =
  | { type: 'post_created'; post: VideoPost }
  | { type: 'post_deleted'; postId: string }
  | { type: 'post_liked'; postId: string; likesDelta: number }
  | { type: 'post_commented'; postId: string; comment: CommentItem }
  | { type: 'live_state'; live: SharedLiveRoomState }
  | { type: 'live_comment'; comment: SharedLiveComment };

const MAX_SYNC_MEDIA_BYTES = 48 * 1024 * 1024;
const IMAGE_DATA_OR_EXT_REGEX = /\.(jpg|jpeg|png|webp|gif|bmp|svg|avif|heic|heif)(\?|$)/i;

function isImageUrlOnly(url?: string | null): boolean {
  if (!url) return false;
  return url.startsWith('data:image/') || IMAGE_DATA_OR_EXT_REGEX.test(url);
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
    !isImageUrlOnly(hydratedMediaUrl);

  return {
    ...post,
    mediaUrl: hydratedMediaUrl,
    posterUrl: hydratedPosterUrl,
    mediaType: isImageUrlOnly(hydratedMediaUrl)
      ? 'image'
      : isSyncedVideo
      ? 'video'
      : post.mediaType,
  };
}

async function uploadBlobMediaForSync(
  blobUrl: string,
  fileFormat?: string
): Promise<string | null> {
  if (!blobUrl || !blobUrl.startsWith('blob:')) return null;
  try {
    const blobRes = await fetch(blobUrl);
    if (!blobRes.ok) return null;
    const blob = await blobRes.blob();
    if (!blob || blob.size === 0 || blob.size > MAX_SYNC_MEDIA_BYTES) {
      return null;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 35000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': blob.type || 'video/mp4',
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

function sanitizePostForTransport(post: VideoPost, uploadedMediaPath?: string | null): VideoPost {
  const safePosterUrl =
    post.posterUrl && !post.posterUrl.startsWith('blob:') ? post.posterUrl : undefined;

  if (uploadedMediaPath) {
    return {
      ...post,
      mediaUrl: uploadedMediaPath,
      posterUrl: safePosterUrl,
      mediaType: 'video',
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

const __SYNC_COOLDOWN_MS__ = 60000;
function __getSyncCooldownUntil__(): number {
  const w = typeof window !==  undefined  ? (window as any) : null;
  return w && typeof w.__SARI_SYNC_COOLDOWN_UNTIL__ ===  number  ? w.__SARI_SYNC_COOLDOWN_UNTIL__ : 0;
}
function __tripSyncCooldown__(): void {
  const w = typeof window !==  undefined  ? (window as any) : null;
  if (w) w.__SARI_SYNC_COOLDOWN_UNTIL__ = Date.now() + __SYNC_COOLDOWN_MS__;
}
function __isSyncCoolingDown__(): boolean {
  return Date.now() < __getSyncCooldownUntil__();
}
export async function fetchSharedFeed(): Promise<SharedFeedSnapshot | null> {
  try {
    const res = await fetch(apiUrl('/api/sync/feed'), { cache: 'no-store' });
    if (!res.ok) return null;
    const raw = (await res.json()) as SharedFeedSnapshot;
    return {
      ...raw,
      posts: Array.isArray(raw.posts) ? raw.posts.map(hydrateSharedPostUrls) : [],
    };
  } catch {
    return null;
  }
}

export async function publishSharedPost(post: VideoPost): Promise<VideoPost | null> {
  try {
    const uploadedPath =
      post.mediaType === 'video' && post.mediaUrl.startsWith('blob:')
        ? await uploadBlobMediaForSync(post.mediaUrl, post.fileFormat)
        : null;

    const payload = sanitizePostForTransport(post, uploadedPath);
    const res = await fetch(apiUrl('/api/sync/posts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ post: payload }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; post?: VideoPost };
    return data?.post ? hydrateSharedPostUrls(data.post) : null;
  } catch {
    // Offline fallback stays in local state
    return null;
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
    const safeComment: CommentItem = {
      ...comment,
      audioUrl: comment.audioUrl?.startsWith('blob:') ? undefined : comment.audioUrl,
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
            if (parsed.type === 'post_created' && parsed.post) {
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
