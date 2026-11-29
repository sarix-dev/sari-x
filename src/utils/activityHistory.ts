import { VideoPost } from '../types.ts';

export type ActivityCategory = 'interaction' | 'watch' | 'wallet';
export type InteractionActionType = 'like' | 'save' | 'follow' | 'comment' | 'share';

export interface ActivityHistoryEntry {
  id: string;
  category: ActivityCategory;
  actionType?: InteractionActionType | 'deposit' | 'withdraw' | 'transfer' | 'settlement';
  title: string;
  subtitle: string;
  videoId?: string;
  targetHandle?: string;
  mediaUrl?: string;
  mediaType?: 'video' | 'image';
  amountLabel?: string;
  statusLabel?: string;
  referenceId?: string;
  createdAt: number;
}

export interface PersistedWalletRequest {
  id: string;
  type: 'withdraw' | 'deposit';
  amountSar: number;
  methodName: string;
  channelDetail: string;
  statusLabel: string;
  createdAt: number;
}

const ACTIVITY_STORAGE_KEY = 'sari_x_activity_history_v1';
const ACTIVITY_SEEDED_KEY = 'sari_x_activity_seeded_v1';
const WALLET_REQUESTS_STORAGE_KEY = 'sari_x_wallet_requests_v1';
const INTERNAL_WALLET_STORAGE_KEY = 'sari_x_internal_wallet_future_v1';

export const ACTIVITY_UPDATED_EVENT = 'sari-x-activity-updated';

function emitActivityUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACTIVITY_UPDATED_EVENT));
  }
}

export function formatActivityRelativeTime(createdAt: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - createdAt) / 1000));
  if (diffSec < 45) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin} د`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `منذ ${diffHours} س`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `منذ ${diffDays} ي`;
  return new Date(createdAt).toLocaleDateString('ar-YE', {
    month: 'short',
    day: 'numeric',
  });
}

export function ensureActivitySeeded(videos: VideoPost[]): void {
  try {
    if (localStorage.getItem(ACTIVITY_SEEDED_KEY) === 'true') return;
    const existingRaw = localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (existingRaw) {
      const parsed = JSON.parse(existingRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        localStorage.setItem(ACTIVITY_SEEDED_KEY, 'true');
        return;
      }
    }

    const now = Date.now();
    const seeded: ActivityHistoryEntry[] = [];

    videos.slice(0, 3).forEach((v, idx) => {
      seeded.push({
        id: `seed-watch-${v.id}`,
        category: 'watch',
        title: v.postTitle || v.carSpecs.model || 'مقطع فيديو على ساري X',
        subtitle: `مشاهدة محتوى من @${v.creator.handle}`,
        videoId: v.id,
        targetHandle: v.creator.handle,
        mediaUrl: v.mediaUrl,
        mediaType: v.mediaType,
        statusLabel: 'تمت المشاهدة',
        createdAt: now - (idx + 1) * 8 * 60 * 1000,
      });
    });

    videos
      .filter((v) => v.isLiked)
      .slice(0, 3)
      .forEach((v, idx) => {
        seeded.push({
          id: `seed-like-${v.id}`,
          category: 'interaction',
          actionType: 'like',
          title: `أعجبت بـ ${v.postTitle || v.carSpecs.model}`,
          subtitle: `حساب @${v.creator.handle}`,
          videoId: v.id,
          targetHandle: v.creator.handle,
          mediaUrl: v.mediaUrl,
          mediaType: v.mediaType,
          statusLabel: 'إعجاب',
          createdAt: now - (idx + 1) * 15 * 60 * 1000,
        });
      });

    videos
      .filter((v) => v.isSaved)
      .slice(0, 2)
      .forEach((v, idx) => {
        seeded.push({
          id: `seed-save-${v.id}`,
          category: 'interaction',
          actionType: 'save',
          title: `حفظت ${v.postTitle || v.carSpecs.model} في المحفوظات`,
          subtitle: `حساب @${v.creator.handle}`,
          videoId: v.id,
          targetHandle: v.creator.handle,
          mediaUrl: v.mediaUrl,
          mediaType: v.mediaType,
          statusLabel: 'حفظ',
          createdAt: now - (idx + 2) * 22 * 60 * 1000,
        });
      });

    seeded.sort((a, b) => b.createdAt - a.createdAt);
    localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(seeded));
    localStorage.setItem(ACTIVITY_SEEDED_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

function readStoredActivityList(): ActivityHistoryEntry[] {
  try {
    const raw = localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredActivityList(items: ActivityHistoryEntry[]): void {
  try {
    localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify(items.slice(0, 120)));
    localStorage.setItem(ACTIVITY_SEEDED_KEY, 'true');
    emitActivityUpdated();
  } catch {
    // Ignore storage quota errors
  }
}

export function recordVideoWatch(video: VideoPost): void {
  if (!video || !video.id) return;
  const now = Date.now();
  const list = readStoredActivityList();

  // Avoid duplicate consecutive watch entries within 45 seconds for the same video
  const recentIdx = list.findIndex(
    (item) => item.category === 'watch' && item.videoId === video.id && now - item.createdAt < 45000
  );

  const entry: ActivityHistoryEntry = {
    id: recentIdx >= 0 ? list[recentIdx].id : `watch-${video.id}-${now}`,
    category: 'watch',
    title: video.postTitle || video.carSpecs.model || 'مقطع فيديو على ساري X',
    subtitle: `مشاهدة محتوى من @${video.creator.handle}`,
    videoId: video.id,
    targetHandle: video.creator.handle,
    mediaUrl: video.mediaUrl,
    mediaType: video.mediaType,
    statusLabel: 'تمت المشاهدة',
    createdAt: now,
  };

  const filtered = list.filter((item) => !(item.category === 'watch' && item.videoId === video.id));
  writeStoredActivityList([entry, ...filtered]);
}

export function recordUserInteraction(params: {
  actionType: InteractionActionType;
  video?: VideoPost;
  title: string;
  subtitle: string;
  statusLabel: string;
  targetHandle?: string;
}): void {
  const now = Date.now();
  const list = readStoredActivityList();
  const entry: ActivityHistoryEntry = {
    id: `int-${params.actionType}-${now}-${Math.floor(Math.random() * 1000)}`,
    category: 'interaction',
    actionType: params.actionType,
    title: params.title,
    subtitle: params.subtitle,
    videoId: params.video?.id,
    targetHandle: params.targetHandle || params.video?.creator.handle,
    mediaUrl: params.video?.mediaUrl,
    mediaType: params.video?.mediaType,
    statusLabel: params.statusLabel,
    createdAt: now,
  };
  writeStoredActivityList([entry, ...list]);
}

export function recordWalletRequest(req: PersistedWalletRequest): void {
  try {
    const raw = localStorage.getItem(WALLET_REQUESTS_STORAGE_KEY);
    const existing: PersistedWalletRequest[] = raw ? JSON.parse(raw) : [];
    const next = [req, ...(Array.isArray(existing) ? existing : [])].slice(0, 60);
    localStorage.setItem(WALLET_REQUESTS_STORAGE_KEY, JSON.stringify(next));
    emitActivityUpdated();
  } catch {
    // Ignore storage errors
  }
}

export function readWalletActivityEntries(): ActivityHistoryEntry[] {
  const entries: ActivityHistoryEntry[] = [];

  // 1) Read withdrawal & deposit requests submitted in MonetizationModal
  try {
    const rawReq = localStorage.getItem(WALLET_REQUESTS_STORAGE_KEY);
    if (rawReq) {
      const parsedReq = JSON.parse(rawReq) as PersistedWalletRequest[];
      if (Array.isArray(parsedReq)) {
        parsedReq.forEach((req) => {
          entries.push({
            id: `wreq-${req.id}`,
            category: 'wallet',
            actionType: req.type,
            title:
              req.type === 'withdraw'
                ? `طلب سحب عبر ${req.methodName}`
                : `طلب شحن رصيد عبر ${req.methodName}`,
            subtitle: req.channelDetail || 'معالجة عبر ساري X',
            amountLabel: `${req.type === 'withdraw' ? '-' : '+'}${req.amountSar.toLocaleString()} ر.س`,
            statusLabel: req.statusLabel || 'قيد المراجعة والمعالجة عبر ساري X',
            referenceId: req.id,
            createdAt: typeof req.createdAt === 'number' ? req.createdAt : Date.now(),
          });
        });
      }
    }
  } catch {
    // Ignore parse errors
  }

  // 2) Read internal Sari X wallet records (transfers, deposits, settlements)
  try {
    const rawInternal = localStorage.getItem(INTERNAL_WALLET_STORAGE_KEY);
    if (rawInternal) {
      const parsed = JSON.parse(rawInternal) as {
        records?: Array<{
          id: string;
          type: 'transfer' | 'deposit' | 'commission_settlement';
          targetOrSource: string;
          currency: string;
          grossAmount: number;
          feeAmount: number;
          netAmount: number;
          timestamp: string;
          bridgeStatus: string;
        }>;
      };
      if (Array.isArray(parsed.records)) {
        parsed.records.forEach((rec, idx) => {
          const actionType =
            rec.type === 'transfer'
              ? 'transfer'
              : rec.type === 'deposit'
              ? 'deposit'
              : 'settlement';
          const title =
            rec.type === 'transfer'
              ? `تحويل من المحفظة الداخلية إلى ${rec.targetOrSource}`
              : rec.type === 'deposit'
              ? 'إيداع في محفظة ساري X الداخلية'
              : 'تسوية عمولة المنصة من المحفظة الداخلية';
          entries.push({
            id: `iw-${rec.id}-${idx}`,
            category: 'wallet',
            actionType,
            title,
            subtitle: `${rec.bridgeStatus || 'محفظة داخلية'} • ${rec.timestamp}`,
            amountLabel: `${rec.type === 'transfer' ? '-' : '+'}${rec.grossAmount.toLocaleString()} ${rec.currency}`,
            statusLabel: rec.feeAmount > 0 ? `عمولة: ${rec.feeAmount} ${rec.currency}` : 'محفظة ساري X',
            referenceId: rec.id,
            createdAt: Date.now() - (idx + 1) * 1000,
          });
        });
      }
    }
  } catch {
    // Ignore parse errors
  }

  return entries;
}

export function readCombinedActivityHistory(videos: VideoPost[]): ActivityHistoryEntry[] {
  ensureActivitySeeded(videos);
  const stored = readStoredActivityList();
  const wallet = readWalletActivityEntries();
  return [...stored, ...wallet].sort((a, b) => b.createdAt - a.createdAt);
}

export function clearPersonalBrowsingHistory(): void {
  try {
    localStorage.setItem(ACTIVITY_STORAGE_KEY, JSON.stringify([]));
    localStorage.setItem(ACTIVITY_SEEDED_KEY, 'true');
    emitActivityUpdated();
  } catch {
    // Ignore storage errors
  }
}
