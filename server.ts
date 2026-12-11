import "dotenv/config";
import fs from "fs";
import http from "http";
import os from "os";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";
import * as webpush from "web-push";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TRANSCRIBE_MODEL = "gemini-3.5-transcribe";

interface SpeechWindow {
  startSec: number;
  endSec: number;
}

interface CaptionSegmentOutput {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  style: "cyan" | "gold" | "minimal";
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

interface StoredPushSubscriber {
  subscription: webpush.PushSubscription;
  userHandle: string;
  prefs: {
    muted: boolean;
    likes: boolean;
    comments: boolean;
  };
  updatedAt: number;
}

const VAPID_CACHE_PATH = path.join(os.tmpdir(), "sari-x-vapid-keys.json");

function resolveVapidKeys(): { publicKey: string; privateKey: string } {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate };
  }
  try {
    if (fs.existsSync(VAPID_CACHE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_CACHE_PATH, "utf-8")) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed.publicKey && parsed.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    }
  } catch {
    // Regenerate on cache read failure
  }
  const generated = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_CACHE_PATH, JSON.stringify(generated), "utf-8");
  } catch {
    // Non-fatal if /tmp write is restricted
  }
  return generated;
}

const vapidKeys = resolveVapidKeys();
webpush.setVapidDetails(
  "mailto:bdalkrymsary165@gmail.com",
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

const pushSubscribers = new Map<string, StoredPushSubscriber>();

interface SharedPostStatsStore {
  likesDelta: number;
  comments: Array<Record<string, unknown>>;
}

interface SharedLiveCommentStore {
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

interface SharedUserRecord {
  id: string;
  phone: string;
  email: string;
  name: string;
  handle: string;
  avatar?: string;
  createdAt: number;
  updatedAt: number;
}

interface SharedEmergencyStateStore {
  isEmergencyLocked: boolean;
  lockReason: string;
  triggeredBy: "owner_manual" | "auto_security_shield" | "central_remote";
  autoProtectEnabled: boolean;
  failedAttemptsCount: number;
  failedThreshold: number;
  lastAttemptAt: number | null;
  lockedAt: number | null;
  updatedAt: number;
  securityLogs: Array<{
    id: string;
    source: string;
    detail: string;
    severity: "warning" | "critical" | "resolved";
    timestamp: number;
  }>;
}

interface SharedSyncStore {
  posts: Array<Record<string, unknown> & { id: string }>;
  deletedIds: string[];
  interactions: Record<string, SharedPostStatsStore>;
  users: SharedUserRecord[];
  adOrders: Array<Record<string, unknown> & { id: string }>;
  adChannels: Array<Record<string, unknown> & { id: string }>;
  adAdminWhatsApp: string;
  ownerPin: string;
  emergencyState: SharedEmergencyStateStore;
  live: {
    isActive: boolean;
    title: string;
    hostName: string;
    viewersCount: number;
    likesCount: number;
    comments: SharedLiveCommentStore[];
    updatedAt: number;
  };
}

function normalizeServerOwnerPin(raw: string): string {
  return (raw || "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
}

function createDefaultEmergencyState(): SharedEmergencyStateStore {
  return {
    isEmergencyLocked: false,
    lockReason: "التطبيق متوقف مؤقتاً لأعمال الصيانة والتحديث الأمني الشامل. نعود إليكم قريباً.",
    triggeredBy: "owner_manual",
    autoProtectEnabled: true,
    failedAttemptsCount: 0,
    failedThreshold: 5,
    lastAttemptAt: null,
    lockedAt: null,
    updatedAt: 0,
    securityLogs: [],
  };
}

function resolvePersistentDataDir(): string {
  const candidates = [
    process.env.SARI_DATA_DIR?.trim(),
    path.join(__dirname, ".sari-data"),
    path.join(os.tmpdir(), "sari-x-data"),
  ].filter((c): c is string => Boolean(c));

  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next storage directory candidate
    }
  }
  return os.tmpdir();
}

const PERSISTENT_DATA_DIR = resolvePersistentDataDir();
const SHARED_SYNC_PATH = path.join(PERSISTENT_DATA_DIR, "sari-x-shared-sync.json");
const SHARED_MEDIA_DIR = path.join(PERSISTENT_DATA_DIR, "media");
const LEGACY_SHARED_SYNC_PATH = path.join(os.tmpdir(), "sari-x-shared-sync.json");
const LEGACY_SHARED_MEDIA_DIR = path.join(os.tmpdir(), "sari-x-media");

try {
  fs.mkdirSync(SHARED_MEDIA_DIR, { recursive: true });
  if (!fs.existsSync(SHARED_SYNC_PATH) && fs.existsSync(LEGACY_SHARED_SYNC_PATH)) {
    fs.copyFileSync(LEGACY_SHARED_SYNC_PATH, SHARED_SYNC_PATH);
  }
  if (fs.existsSync(LEGACY_SHARED_MEDIA_DIR)) {
    for (const file of fs.readdirSync(LEGACY_SHARED_MEDIA_DIR)) {
      const src = path.join(LEGACY_SHARED_MEDIA_DIR, file);
      const dst = path.join(SHARED_MEDIA_DIR, file);
      if (!fs.existsSync(dst) && fs.statSync(src).isFile()) {
        fs.copyFileSync(src, dst);
      }
    }
  }
} catch {
  // Non-fatal if legacy migration fails
}

const MIME_BY_EXT: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  "3gp": "video/3gpp",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  weba: "audio/webm",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function resolveUploadExtAndMime(
  contentTypeHeader?: string,
  hintExt?: string
): { ext: string; mime: string } {
  const cleanHint = (hintExt || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 8);
  const baseMime = (contentTypeHeader || "").split(";")[0].trim().toLowerCase();

  if (baseMime === "video/webm") return { ext: "webm", mime: "video/webm" };
  if (baseMime === "video/quicktime") return { ext: "mov", mime: "video/quicktime" };
  if (baseMime === "video/x-matroska") return { ext: "mkv", mime: "video/x-matroska" };
  if (baseMime === "video/3gpp") return { ext: "3gp", mime: "video/3gpp" };
  if (baseMime === "video/ogg") return { ext: "ogv", mime: "video/ogg" };
  if (baseMime === "video/mp4") return { ext: "mp4", mime: "video/mp4" };
  if (baseMime === "audio/mpeg") return { ext: "mp3", mime: "audio/mpeg" };
  if (baseMime === "audio/webm") return { ext: "weba", mime: "audio/webm" };
  if (baseMime === "image/jpeg") return { ext: "jpg", mime: "image/jpeg" };
  if (baseMime === "image/png") return { ext: "png", mime: "image/png" };
  if (baseMime === "image/webp") return { ext: "webp", mime: "image/webp" };

  if (cleanHint && MIME_BY_EXT[cleanHint]) {
    return { ext: cleanHint, mime: MIME_BY_EXT[cleanHint] };
  }
  return { ext: "mp4", mime: "video/mp4" };
}

function createDefaultSyncStore(): SharedSyncStore {
  return {
    posts: [],
    deletedIds: [],
    interactions: {},
    users: [],
    adOrders: [],
    adChannels: [],
    adAdminWhatsApp: "730344734",
    ownerPin: "2026",
    emergencyState: createDefaultEmergencyState(),
    live: {
      isActive: false,
      title: "بث ساري X المباشر",
      hostName: "ساري العتيبي",
      viewersCount: 1,
      likesCount: 0,
      comments: [],
      updatedAt: Date.now(),
    },
  };
}

function loadSharedSyncStore(): SharedSyncStore {
  try {
    if (fs.existsSync(SHARED_SYNC_PATH)) {
      const raw = JSON.parse(fs.readFileSync(SHARED_SYNC_PATH, "utf-8")) as Partial<SharedSyncStore>;
      const defaultEmergency = createDefaultEmergencyState();
      const rawEmergency = raw.emergencyState;
      const cleanPin =
        typeof raw.ownerPin === "string"
          ? normalizeServerOwnerPin(raw.ownerPin)
          : "";
      return {
        posts: Array.isArray(raw.posts) ? raw.posts : [],
        deletedIds: Array.isArray(raw.deletedIds) ? raw.deletedIds : [],
        interactions: raw.interactions && typeof raw.interactions === "object" ? raw.interactions : {},
        users: Array.isArray(raw.users) ? raw.users : [],
        adOrders: Array.isArray(raw.adOrders) ? raw.adOrders : [],
        adChannels: Array.isArray(raw.adChannels) ? raw.adChannels : [],
        adAdminWhatsApp:
          typeof raw.adAdminWhatsApp === "string" && raw.adAdminWhatsApp.trim()
            ? raw.adAdminWhatsApp.trim()
            : "730344734",
        ownerPin: cleanPin.length >= 4 ? cleanPin : "2026",
        emergencyState:
          rawEmergency && typeof rawEmergency === "object"
            ? {
                ...defaultEmergency,
                ...rawEmergency,
                isEmergencyLocked: Boolean(rawEmergency.isEmergencyLocked),
                autoProtectEnabled: rawEmergency.autoProtectEnabled !== false,
                failedAttemptsCount: Math.max(0, Number(rawEmergency.failedAttemptsCount) || 0),
                failedThreshold: Math.max(3, Math.min(10, Number(rawEmergency.failedThreshold) || 5)),
                lockReason:
                  typeof rawEmergency.lockReason === "string" && rawEmergency.lockReason.trim()
                    ? rawEmergency.lockReason.trim().slice(0, 320)
                    : defaultEmergency.lockReason,
                securityLogs: Array.isArray(rawEmergency.securityLogs)
                  ? rawEmergency.securityLogs.slice(0, 25)
                  : [],
              }
            : defaultEmergency,
        live:
          raw.live && typeof raw.live === "object"
            ? {
                isActive: Boolean(raw.live.isActive),
                title: typeof raw.live.title === "string" ? raw.live.title : "بث ساري X المباشر",
                hostName: typeof raw.live.hostName === "string" ? raw.live.hostName : "ساري العتيبي",
                viewersCount: Number(raw.live.viewersCount) || 1,
                likesCount: Number(raw.live.likesCount) || 0,
                comments: Array.isArray(raw.live.comments) ? raw.live.comments : [],
                updatedAt: Number(raw.live.updatedAt) || Date.now(),
              }
            : createDefaultSyncStore().live,
      };
    }
  } catch {
    // Fallback to clean store
  }
  return createDefaultSyncStore();
}

const sharedStore: SharedSyncStore = loadSharedSyncStore();
const sseClients = new Set<Response>();

function persistSharedSyncStore(): void {
  try {
    fs.mkdirSync(PERSISTENT_DATA_DIR, { recursive: true });
    const tmpPath = `${SHARED_SYNC_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(sharedStore), "utf-8");
    fs.renameSync(tmpPath, SHARED_SYNC_PATH);
  } catch {
    // Non-fatal if persistence write fails
  }
}

function broadcastSyncEvent(payload: unknown): void {
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(line);
    } catch {
      sseClients.delete(client);
    }
  }
}

function parseTimestampToSeconds(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  const parts = cleaned.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function parseTimestampedTranscript(
  rawText: string,
  durationSec: number,
  style: "cyan" | "gold" | "minimal"
): CaptionSegmentOutput[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rangeRegex =
    /^[\[\(]?\s*(\d{1,2}(?::\d{2}){0,2}(?:[.,]\d+)?)\s*(?:-|–|—|to|-->)\s*(\d{1,2}(?::\d{2}){0,2}(?:[.,]\d+)?)\s*[\]\):]?\s*(.+)$/i;
  const singleRegex =
    /^[\[\(]?\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?)\s*[\]\):]\s*(.+)$/i;

  const parsed: CaptionSegmentOutput[] = [];
  const nowSeed = Date.now();

  for (const line of lines) {
    const matchRange = line.match(rangeRegex);
    if (matchRange) {
      const s = parseTimestampToSeconds(matchRange[1]);
      const e = parseTimestampToSeconds(matchRange[2]);
      const text = matchRange[3].replace(/^[-–—:\s]+/, "").trim();
      if (s !== null && e !== null && text && !/\[?NO_SPEECH\]?/i.test(text)) {
        const clampedStart = Number(Math.max(0, Math.min(durationSec - 0.3, s)).toFixed(1));
        const clampedEnd = Number(
          Math.min(durationSec, Math.max(clampedStart + 0.4, e)).toFixed(1)
        );
        parsed.push({
          id: `cap-ai-${nowSeed}-${parsed.length + 1}`,
          startSec: clampedStart,
          endSec: clampedEnd,
          text,
          style,
        });
      }
      continue;
    }

    const matchSingle = line.match(singleRegex);
    if (matchSingle) {
      const s = parseTimestampToSeconds(matchSingle[1]);
      const text = matchSingle[2].replace(/^[-–—:\s]+/, "").trim();
      if (s !== null && text && !/\[?NO_SPEECH\]?/i.test(text)) {
        const clampedStart = Number(Math.max(0, Math.min(durationSec - 0.4, s)).toFixed(1));
        parsed.push({
          id: `cap-ai-${nowSeed}-${parsed.length + 1}`,
          startSec: clampedStart,
          endSec: Number(Math.min(durationSec, clampedStart + 2.5).toFixed(1)),
          text,
          style,
        });
      }
    }
  }

  // Fix overlaps between consecutive single-timestamp entries
  for (let i = 0; i < parsed.length - 1; i++) {
    if (parsed[i].endSec > parsed[i + 1].startSec) {
      parsed[i].endSec = Number(
        Math.max(parsed[i].startSec + 0.4, parsed[i + 1].startSec).toFixed(1)
      );
    }
  }

  return parsed;
}

function segmentPlainTranscriptAcrossWindows(
  transcript: string,
  durationSec: number,
  speechWindows: SpeechWindow[],
  style: "cyan" | "gold" | "minimal"
): CaptionSegmentOutput[] {
  const cleaned = transcript
    .replace(/\[?NO_SPEECH\]?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];

  // Split first by sentence punctuation, then chunk long sentences into crisp 4-7 word subtitle lines
  const rawClauses = cleaned
    .split(/(?<=[.!؟،,\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const phrases: string[] = [];
  for (const clause of rawClauses) {
    const words = clause.split(/\s+/).filter(Boolean);
    if (words.length <= 7) {
      phrases.push(clause);
    } else {
      for (let i = 0; i < words.length; i += 6) {
        phrases.push(words.slice(i, i + 6).join(" "));
      }
    }
  }

  if (phrases.length === 0) return [];

  const validWindows =
    speechWindows.length > 0
      ? speechWindows
          .filter((w) => Number.isFinite(w.startSec) && Number.isFinite(w.endSec) && w.endSec > w.startSec)
          .map((w) => ({
            startSec: Math.max(0, w.startSec),
            endSec: Math.min(durationSec, w.endSec),
          }))
      : [{ startSec: 0, endSec: Math.max(1, durationSec) }];

  const totalActiveSec = validWindows.reduce((acc, w) => acc + Math.max(0.4, w.endSec - w.startSec), 0);
  const totalChars = phrases.reduce((acc, p) => acc + Math.max(4, p.length), 0);

  // Map a cumulative active-speech offset [0..totalActiveSec] onto actual timeline seconds
  const mapActiveOffsetToTimeline = (offset: number): number => {
    let rem = Math.max(0, Math.min(totalActiveSec, offset));
    for (const w of validWindows) {
      const len = Math.max(0.4, w.endSec - w.startSec);
      if (rem <= len + 0.001) {
        return Number(Math.min(durationSec, w.startSec + rem).toFixed(1));
      }
      rem -= len;
    }
    return Number(validWindows[validWindows.length - 1].endSec.toFixed(1));
  };

  const nowSeed = Date.now();
  let charCursor = 0;
  const out: CaptionSegmentOutput[] = [];

  for (let i = 0; i < phrases.length; i++) {
    const p = phrases[i];
    const weight = Math.max(4, p.length);
    const startOffset = (charCursor / totalChars) * totalActiveSec;
    charCursor += weight;
    const endOffset = (charCursor / totalChars) * totalActiveSec;

    const startSec = mapActiveOffsetToTimeline(startOffset);
    let endSec = mapActiveOffsetToTimeline(endOffset);
    if (endSec <= startSec + 0.35) {
      endSec = Number(Math.min(durationSec, startSec + 0.6).toFixed(1));
    }
    if (out.length > 0 && startSec < out[out.length - 1].endSec) {
      out[out.length - 1].endSec = Number(
        Math.max(out[out.length - 1].startSec + 0.35, startSec).toFixed(1)
      );
    }

    out.push({
      id: `cap-ai-${nowSeed}-${i + 1}`,
      startSec,
      endSec,
      text: p,
      style,
    });
  }

  return out;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use((req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    res.setHeader("Access-Control-Allow-Origin", origin || "*");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Requested-With, X-File-Ext, Range, Cache-Control, Pragma"
    );
    res.setHeader(
      "Access-Control-Expose-Headers",
      "Content-Range, Accept-Ranges, Content-Length"
    );
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: "30mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      service: "sari-x-server",
      serverTime: Date.now(),
      sharedPostsCount: sharedStore.posts.length,
      registeredUsersCount: sharedStore.users.length,
    });
  });

  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  const computeCrc32 = (buf: Buffer): number => {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const collectProjectExportFiles = (batch: string): string[] => {
    const projectRoot = __dirname;
    const excludedDirs = new Set([
      "node_modules",
      ".aistudio",
      ".sari-data",
      "dist",
      ".git",
      "android/app/build",
      "android/.gradle",
      "android/build",
      "android/app/src/main/assets/public",
      "android/capacitor-cordova-android-plugins",
    ]);
    const excludedFiles = new Set([
      ".env",
      ".env.local",
      "android/app/src/main/res/xml/config.xml",
      "android/app/src/main/assets/capacitor.config.json",
      "android/app/src/main/assets/capacitor.plugins.json",
    ]);

    const files: string[] = [];
    const walk = (dirAbs: string, relBase: string) => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dirAbs, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
        const abs = path.join(dirAbs, entry.name);
        if (entry.isDirectory()) {
          if (excludedDirs.has(rel)) continue;
          walk(abs, rel);
        } else if (entry.isFile()) {
          if (excludedFiles.has(rel) || entry.name === ".DS_Store" || entry.name.endsWith(".log")) {
            continue;
          }
          if (batch === "1") {
            if (!rel.includes("/") || rel.startsWith("public/") || rel.startsWith(".github/")) {
              files.push(rel);
            }
          } else if (batch === "2") {
            if (rel.startsWith("src/")) files.push(rel);
          } else if (batch === "3") {
            if (rel.startsWith("android/")) files.push(rel);
          } else {
            files.push(rel);
          }
        }
      }
    };
    walk(projectRoot, "");
    files.sort();
    return files;
  };

  const buildStandardZipArchive = (relPaths: string[]): Buffer => {
    const projectRoot = __dirname;
    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;

    const now = new Date();
    const dosTime =
      ((now.getHours() & 0x1f) << 11) |
      ((now.getMinutes() & 0x3f) << 5) |
      ((now.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
      (((now.getMonth() + 1) & 0x0f) << 5) |
      (now.getDate() & 0x1f);

    for (const rel of relPaths) {
      const abs = path.join(projectRoot, rel);
      const raw = fs.readFileSync(abs);
      const stat = fs.statSync(abs);
      const deflated = zlib.deflateRawSync(raw, { level: 6 });
      const useDeflate = deflated.length < raw.length;
      const payload = useDeflate ? deflated : raw;
      const method = useDeflate ? 8 : 0;
      const crc = computeCrc32(raw);
      const nameBuf = Buffer.from(rel, "utf8");
      const isExec = (stat.mode & 0o111) !== 0 || rel === "android/gradlew";
      const externalAttrs = (((isExec ? 0o100755 : 0o100644) << 16) >>> 0);

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(0x0800, 6);
      localHeader.writeUInt16LE(method, 8);
      localHeader.writeUInt16LE(dosTime, 10);
      localHeader.writeUInt16LE(dosDate, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(payload.length, 18);
      localHeader.writeUInt32LE(raw.length, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      localHeader.writeUInt16LE(0, 28);

      localParts.push(localHeader, nameBuf, payload);

      const centralHeader = Buffer.alloc(46);
      centralHeader.writeUInt32LE(0x02014b50, 0);
      centralHeader.writeUInt16LE(0x031e, 4);
      centralHeader.writeUInt16LE(20, 6);
      centralHeader.writeUInt16LE(0x0800, 8);
      centralHeader.writeUInt16LE(method, 10);
      centralHeader.writeUInt16LE(dosTime, 12);
      centralHeader.writeUInt16LE(dosDate, 14);
      centralHeader.writeUInt32LE(crc, 16);
      centralHeader.writeUInt32LE(payload.length, 20);
      centralHeader.writeUInt32LE(raw.length, 24);
      centralHeader.writeUInt16LE(nameBuf.length, 28);
      centralHeader.writeUInt16LE(0, 30);
      centralHeader.writeUInt16LE(0, 32);
      centralHeader.writeUInt16LE(0, 34);
      centralHeader.writeUInt16LE(0, 36);
      centralHeader.writeUInt32LE(externalAttrs, 38);
      centralHeader.writeUInt32LE(offset, 42);

      centralParts.push(centralHeader, nameBuf);
      offset += localHeader.length + nameBuf.length + payload.length;
    }

    const centralBuf = Buffer.concat(centralParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(relPaths.length, 8);
    eocd.writeUInt16LE(relPaths.length, 10);
    eocd.writeUInt32LE(centralBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralBuf, eocd]);
  };

  app.get("/api/export/sari-x-source.zip", (req: Request, res: Response) => {
    const batchRaw = typeof req.query.batch === "string" ? req.query.batch.trim() : "all";
    const batch = batchRaw === "1" || batchRaw === "2" || batchRaw === "3" ? batchRaw : "all";
    try {
      const relPaths = collectProjectExportFiles(batch);
      const zipBuf = buildStandardZipArchive(relPaths);
      const filename =
        batch === "all" ? "sari-x-source.zip" : `sari-x-batch-${batch}.zip`;
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.setHeader("Content-Length", String(zipBuf.length));
      res.setHeader("Cache-Control", "no-store");
      res.send(zipBuf);
    } catch {
      res.status(500).json({ error: "EXPORT_ZIP_FAILED" });
    }
  });

  app.get("/api/sync/events", (req: Request, res: Response) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    res.write(": connected\n\n");
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on("close", () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.get("/api/sync/feed", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.json({
      posts: sharedStore.posts,
      deletedIds: sharedStore.deletedIds,
      interactions: sharedStore.interactions,
      live: sharedStore.live,
      serverTime: Date.now(),
    });
  });

  app.get("/api/sync/users", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      users: sharedStore.users.map((u) => ({
        id: u.id,
        name: u.name,
        handle: u.handle,
        avatar: u.avatar,
        updatedAt: u.updatedAt,
      })),
    });
  });

  app.post("/api/sync/users", (req: Request, res: Response) => {
    const body = req.body as Partial<SharedUserRecord> | undefined;
    const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!phone && !email) {
      res.status(400).json({ error: "PHONE_OR_EMAIL_REQUIRED" });
      return;
    }

    const now = Date.now();
    const existingIdx = sharedStore.users.findIndex(
      (u) => (phone && u.phone === phone) || (email && u.email === email)
    );
    const existing = existingIdx >= 0 ? sharedStore.users[existingIdx] : undefined;
    const nextRecord: SharedUserRecord = {
      id:
        existing
          ? existing.id
          : typeof body?.id === "string" && body.id.trim()
          ? body.id.trim()
          : `usr-${now}`,
      phone: phone || existing?.phone || "",
      email: email || existing?.email || "",
      name:
        typeof body?.name === "string" && body.name.trim()
          ? body.name.trim().slice(0, 60)
          : existingIdx >= 0
          ? sharedStore.users[existingIdx].name
          : "عضو ساري X",
      handle:
        typeof body?.handle === "string" && body.handle.trim()
          ? body.handle.trim().replace(/^@/, "").slice(0, 40)
          : existingIdx >= 0
          ? sharedStore.users[existingIdx].handle
          : `SariX_${now.toString().slice(-4)}`,
      avatar: typeof body?.avatar === "string" ? body.avatar : undefined,
      createdAt: existingIdx >= 0 ? sharedStore.users[existingIdx].createdAt : now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      sharedStore.users[existingIdx] = nextRecord;
    } else {
      sharedStore.users = [nextRecord, ...sharedStore.users].slice(0, 500);
    }
    persistSharedSyncStore();
    res.json({ ok: true, user: nextRecord });
  });

  app.post(
    "/api/sync/media",
    express.raw({ type: "*/*", limit: "60mb" }),
    (req: Request, res: Response) => {
      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : null;
      if (!bodyBuffer || bodyBuffer.length === 0) {
        res.status(400).json({ error: "EMPTY_MEDIA_BODY" });
        return;
      }

      const rawHint = Array.isArray(req.headers["x-file-ext"])
        ? req.headers["x-file-ext"][0]
        : req.headers["x-file-ext"];
      const { ext, mime } = resolveUploadExtAndMime(req.headers["content-type"], rawHint);
      const filename = `sari-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const targetPath = path.join(SHARED_MEDIA_DIR, filename);

      try {
        fs.mkdirSync(SHARED_MEDIA_DIR, { recursive: true });
        fs.writeFileSync(targetPath, bodyBuffer);
      } catch {
        res.status(500).json({ error: "MEDIA_PERSIST_FAILED" });
        return;
      }

      res.json({
        ok: true,
        url: `/api/sync/media/${filename}`,
        mime,
        size: bodyBuffer.length,
      });
    }
  );

  const serveSharedMedia = (req: Request, res: Response, headOnly: boolean) => {
    const safeName = path.basename(String(req.params.filename || "").trim());
    if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      res.status(400).json({ error: "INVALID_MEDIA_NAME" });
      return;
    }
    const filePath = path.join(SHARED_MEDIA_DIR, safeName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: "MEDIA_NOT_FOUND" });
      return;
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const ext = path.extname(safeName).slice(1).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || "video/mp4";
    const rangeHeader = req.headers.range;

    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("Content-Type", contentType);

    if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
      const [rawStart, rawEnd] = rangeHeader.trim().replace(/^bytes=/i, "").split("-");
      let start = 0;
      let end = totalSize - 1;
      if (!rawStart && rawEnd) {
        const suffixLen = Number.parseInt(rawEnd, 10);
        if (Number.isFinite(suffixLen) && suffixLen > 0) {
          start = Math.max(0, totalSize - suffixLen);
        }
      } else {
        start = rawStart ? Number.parseInt(rawStart, 10) : 0;
        end = rawEnd ? Number.parseInt(rawEnd, 10) : totalSize - 1;
      }
      if (!Number.isFinite(start) || start < 0) start = 0;
      if (!Number.isFinite(end) || end >= totalSize) end = totalSize - 1;

      if (start >= totalSize || end < start) {
        res.status(416).setHeader("Content-Range", `bytes */${totalSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
      res.setHeader("Content-Length", String(chunkSize));
      if (headOnly) {
        res.end();
        return;
      }
      const rangeStream = fs.createReadStream(filePath, { start, end });
      rangeStream.on("error", () => {
        if (!res.headersSent) {
          res.status(500).end();
        } else {
          res.end();
        }
      });
      res.on("close", () => {
        rangeStream.destroy();
      });
      rangeStream.pipe(res);
      return;
    }

    res.status(200);
    res.setHeader("Content-Length", String(totalSize));
    if (headOnly) {
      res.end();
      return;
    }
    const fullStream = fs.createReadStream(filePath);
    fullStream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.end();
      }
    });
    res.on("close", () => {
      fullStream.destroy();
    });
    fullStream.pipe(res);
  };

  app.head("/api/sync/media/:filename", (req: Request, res: Response) => {
    serveSharedMedia(req, res, true);
  });

  app.get("/api/sync/media/:filename", (req: Request, res: Response) => {
    serveSharedMedia(req, res, false);
  });

  app.post("/api/sync/posts", (req: Request, res: Response) => {
    const post = req.body?.post as (Record<string, unknown> & { id?: string }) | undefined;
    if (!post || typeof post.id !== "string" || !post.id.trim()) {
      res.status(400).json({ error: "INVALID_POST" });
      return;
    }
    const cleanPost = {
      ...post,
      id: post.id.trim(),
      syncedAt: Date.now(),
    };
    sharedStore.deletedIds = sharedStore.deletedIds.filter((id) => id !== cleanPost.id);
    sharedStore.posts = [
      cleanPost,
      ...sharedStore.posts.filter((p) => p.id !== cleanPost.id),
    ].slice(0, 250);
    persistSharedSyncStore();
    broadcastSyncEvent({ type: "post_created", post: cleanPost });
    res.json({ ok: true, post: cleanPost });
  });

  app.patch("/api/sync/posts/:id", (req: Request, res: Response) => {
    const postId = String(req.params.id || "").trim();
    const patch = req.body?.patch as Record<string, unknown> | undefined;
    if (!postId || !patch || typeof patch !== "object") {
      res.status(400).json({ error: "INVALID_POST_PATCH" });
      return;
    }
    const idx = sharedStore.posts.findIndex((p) => p.id === postId);
    if (idx === -1) {
      res.status(404).json({ error: "POST_NOT_FOUND" });
      return;
    }
    const updated = {
      ...sharedStore.posts[idx],
      ...patch,
      id: postId,
      updatedAt: Date.now(),
    };
    sharedStore.posts[idx] = updated;
    persistSharedSyncStore();
    broadcastSyncEvent({ type: "post_updated", post: updated });
    res.json({ ok: true, post: updated });
  });

  app.post("/api/sync/posts/:id/like", (req: Request, res: Response) => {
    const postId = String(req.params.id || "").trim();
    const delta = Number(req.body?.delta) >= 0 ? 1 : -1;
    if (!postId) {
      res.status(400).json({ error: "INVALID_POST_ID" });
      return;
    }
    const current = sharedStore.interactions[postId] || { likesDelta: 0, comments: [] };
    current.likesDelta = (current.likesDelta || 0) + delta;
    sharedStore.interactions[postId] = current;
    persistSharedSyncStore();
    broadcastSyncEvent({ type: "post_liked", postId, likesDelta: current.likesDelta });
    res.json({ ok: true, postId, likesDelta: current.likesDelta });
  });

  app.post("/api/sync/posts/:id/comments", (req: Request, res: Response) => {
    const postId = String(req.params.id || "").trim();
    const comment = req.body?.comment as (Record<string, unknown> & { id?: string }) | undefined;
    if (!postId || !comment || typeof comment.id !== "string") {
      res.status(400).json({ error: "INVALID_COMMENT" });
      return;
    }
    const current = sharedStore.interactions[postId] || { likesDelta: 0, comments: [] };
    const exists = current.comments.some((c) => c.id === comment.id);
    if (!exists) {
      current.comments = [comment, ...current.comments].slice(0, 120);
      sharedStore.interactions[postId] = current;
      persistSharedSyncStore();
      broadcastSyncEvent({ type: "post_commented", postId, comment });
    }
    res.json({ ok: true, postId, comment });
  });

  app.delete("/api/sync/posts/:id", (req: Request, res: Response) => {
    const postId = String(req.params.id || "").trim();
    if (!postId) {
      res.status(400).json({ error: "INVALID_POST_ID" });
      return;
    }
    sharedStore.posts = sharedStore.posts.filter((p) => p.id !== postId);
    if (!sharedStore.deletedIds.includes(postId)) {
      sharedStore.deletedIds.push(postId);
    }
    persistSharedSyncStore();
    broadcastSyncEvent({ type: "post_deleted", postId });
    res.json({ ok: true, postId });
  });

  app.get("/api/sync/live", (_req: Request, res: Response) => {
    res.json({ ok: true, live: sharedStore.live });
  });

  app.post("/api/sync/live/state", (req: Request, res: Response) => {
    const body = req.body as {
      isActive?: boolean;
      title?: string;
      hostName?: string;
      viewersCount?: number;
      likesDelta?: number;
    };
    if (typeof body.isActive === "boolean") {
      sharedStore.live.isActive = body.isActive;
    }
    if (typeof body.title === "string" && body.title.trim()) {
      sharedStore.live.title = body.title.trim().slice(0, 80);
    }
    if (typeof body.hostName === "string" && body.hostName.trim()) {
      sharedStore.live.hostName = body.hostName.trim().slice(0, 50);
    }
    if (typeof body.viewersCount === "number" && Number.isFinite(body.viewersCount)) {
      sharedStore.live.viewersCount = Math.max(1, Math.round(body.viewersCount));
    }
    if (typeof body.likesDelta === "number" && Number.isFinite(body.likesDelta)) {
      sharedStore.live.likesCount = Math.max(0, sharedStore.live.likesCount + Math.round(body.likesDelta));
    }
    sharedStore.live.updatedAt = Date.now();
    persistSharedSyncStore();
    broadcastSyncEvent({ type: "live_state", live: sharedStore.live });
    res.json({ ok: true, live: sharedStore.live });
  });

  app.post("/api/sync/live/comments", (req: Request, res: Response) => {
    const raw = req.body?.comment as Partial<SharedLiveCommentStore> | undefined;
    if (!raw || typeof raw.text !== "string" || !raw.text.trim()) {
      res.status(400).json({ error: "INVALID_LIVE_COMMENT" });
      return;
    }
    const comment: SharedLiveCommentStore = {
      id: typeof raw.id === "string" && raw.id ? raw.id : `lc-${Date.now()}`,
      user: typeof raw.user === "string" && raw.user ? raw.user : "مشاهد",
      badge: typeof raw.badge === "string" && raw.badge ? raw.badge : "عضو ساري X",
      text: raw.text.trim().slice(0, 180),
      isHost: Boolean(raw.isHost),
      replyTo: raw.replyTo,
      createdAt: Number(raw.createdAt) || Date.now(),
    };
    sharedStore.live.comments = [...sharedStore.live.comments, comment].slice(-80);
    sharedStore.live.updatedAt = Date.now();
    persistSharedSyncStore();
    broadcastSyncEvent({ type: "live_comment", comment });
    res.json({ ok: true, comment });
  });

  app.get("/api/sync/ad-orders", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      orders: sharedStore.adOrders,
      channels: sharedStore.adChannels,
      adminWhatsApp: sharedStore.adAdminWhatsApp,
    });
  });

  app.post("/api/sync/ad-orders", (req: Request, res: Response) => {
    const order = req.body?.order as (Record<string, unknown> & { id?: string }) | undefined;
    if (!order || typeof order.id !== "string" || !order.id.trim()) {
      res.status(400).json({ error: "INVALID_AD_ORDER" });
      return;
    }
    const cleanOrder = {
      ...order,
      id: order.id.trim(),
      createdAt: Number(order.createdAt) || Date.now(),
    };
    sharedStore.adOrders = [
      cleanOrder,
      ...sharedStore.adOrders.filter((o) => o.id !== cleanOrder.id),
    ].slice(0, 120);
    persistSharedSyncStore();
    res.json({ ok: true, order: cleanOrder });
  });

  app.patch("/api/sync/ad-orders/:id", (req: Request, res: Response) => {
    const orderId = String(req.params.id || "").trim();
    const status = typeof req.body?.status === "string" ? req.body.status.trim() : "";
    const adminNote = typeof req.body?.adminNote === "string" ? req.body.adminNote.trim().slice(0, 220) : "";
    if (!orderId || !["pending", "active", "rejected", "expired"].includes(status)) {
      res.status(400).json({ error: "INVALID_AD_ORDER_STATUS" });
      return;
    }
    const idx = sharedStore.adOrders.findIndex((o) => o.id === orderId);
    if (idx === -1) {
      res.status(404).json({ error: "AD_ORDER_NOT_FOUND" });
      return;
    }
    const updated = {
      ...sharedStore.adOrders[idx],
      status,
      adminNote,
      activatedAt: status === "active" ? Date.now() : sharedStore.adOrders[idx].activatedAt,
    };
    sharedStore.adOrders[idx] = updated;
    persistSharedSyncStore();
    res.json({ ok: true, order: updated });
  });

  app.delete("/api/sync/ad-orders/:id", (req: Request, res: Response) => {
    const orderId = String(req.params.id || "").trim();
    if (!orderId) {
      res.status(400).json({ error: "INVALID_AD_ORDER_ID" });
      return;
    }
    sharedStore.adOrders = sharedStore.adOrders.filter((o) => o.id !== orderId);
    persistSharedSyncStore();
    res.json({ ok: true, orderId });
  });

  app.post("/api/sync/ad-channels", (req: Request, res: Response) => {
    const channels = req.body?.channels as Array<Record<string, unknown> & { id?: string }> | undefined;
    const adminWhatsApp =
      typeof req.body?.adminWhatsApp === "string" && req.body.adminWhatsApp.trim()
        ? req.body.adminWhatsApp.trim().slice(0, 32)
        : sharedStore.adAdminWhatsApp;
    if (!Array.isArray(channels)) {
      res.status(400).json({ error: "INVALID_AD_CHANNELS" });
      return;
    }
    sharedStore.adChannels = channels
      .filter((c) => c && typeof c.id === "string" && c.id.trim())
      .map((c) => ({ ...c, id: String(c.id).trim() }));
    sharedStore.adAdminWhatsApp = adminWhatsApp;
    persistSharedSyncStore();
    res.json({ ok: true, channels: sharedStore.adChannels, adminWhatsApp: sharedStore.adAdminWhatsApp });
  });

  app.get("/api/system/emergency-state", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.json({
      ok: true,
      state: sharedStore.emergencyState,
      serverTime: Date.now(),
    });
  });

  app.post("/api/system/emergency-state", (req: Request, res: Response) => {
    const incoming = req.body?.state as Partial<SharedEmergencyStateStore> | undefined;
    if (!incoming || typeof incoming !== "object") {
      res.status(400).json({ error: "INVALID_EMERGENCY_STATE" });
      return;
    }
    const prev = sharedStore.emergencyState;
    const defaultEmergency = createDefaultEmergencyState();
    const nextState: SharedEmergencyStateStore = {
      ...prev,
      isEmergencyLocked:
        typeof incoming.isEmergencyLocked === "boolean"
          ? incoming.isEmergencyLocked
          : prev.isEmergencyLocked,
      lockReason:
        typeof incoming.lockReason === "string" && incoming.lockReason.trim()
          ? incoming.lockReason.trim().slice(0, 320)
          : prev.lockReason || defaultEmergency.lockReason,
      triggeredBy:
        incoming.triggeredBy === "auto_security_shield" ||
        incoming.triggeredBy === "central_remote" ||
        incoming.triggeredBy === "owner_manual"
          ? incoming.triggeredBy
          : prev.triggeredBy,
      autoProtectEnabled:
        typeof incoming.autoProtectEnabled === "boolean"
          ? incoming.autoProtectEnabled
          : prev.autoProtectEnabled,
      failedAttemptsCount:
        typeof incoming.failedAttemptsCount === "number" && Number.isFinite(incoming.failedAttemptsCount)
          ? Math.max(0, Math.round(incoming.failedAttemptsCount))
          : prev.failedAttemptsCount,
      failedThreshold:
        typeof incoming.failedThreshold === "number" && Number.isFinite(incoming.failedThreshold)
          ? Math.max(3, Math.min(10, Math.round(incoming.failedThreshold)))
          : prev.failedThreshold,
      lastAttemptAt:
        incoming.lastAttemptAt === null || typeof incoming.lastAttemptAt === "number"
          ? incoming.lastAttemptAt
          : prev.lastAttemptAt,
      lockedAt:
        incoming.lockedAt === null || typeof incoming.lockedAt === "number"
          ? incoming.lockedAt
          : prev.lockedAt,
      updatedAt: Date.now(),
      securityLogs: Array.isArray(incoming.securityLogs)
        ? incoming.securityLogs.slice(0, 25)
        : prev.securityLogs,
    };
    sharedStore.emergencyState = nextState;
    persistSharedSyncStore();
    broadcastSyncEvent({ type: "emergency_state", emergencyState: nextState });
    res.json({ ok: true, state: nextState });
  });

  app.post("/api/system/verify-owner-pin", (req: Request, res: Response) => {
    const rawPin = typeof req.body?.pin === "string" ? req.body.pin : "";
    const entered = normalizeServerOwnerPin(rawPin);
    const activePin = normalizeServerOwnerPin(sharedStore.ownerPin || "2026") || "2026";
    const valid = Boolean(entered) && entered === activePin;
    res.json({ ok: true, valid });
  });

  app.post("/api/system/owner-pin", (req: Request, res: Response) => {
    const rawCurrent = typeof req.body?.currentPin === "string" ? req.body.currentPin : "";
    const rawNext = typeof req.body?.newPin === "string" ? req.body.newPin : "";
    const enteredCurrent = normalizeServerOwnerPin(rawCurrent);
    const cleanNext = normalizeServerOwnerPin(rawNext);
    const activePin = normalizeServerOwnerPin(sharedStore.ownerPin || "2026") || "2026";
    if (!enteredCurrent || enteredCurrent !== activePin) {
      res.status(403).json({ error: "INVALID_CURRENT_PIN" });
      return;
    }
    if (cleanNext.length < 4 || cleanNext.length > 24) {
      res.status(400).json({ error: "INVALID_NEW_PIN" });
      return;
    }
    sharedStore.ownerPin = cleanNext;
    persistSharedSyncStore();
    res.json({ ok: true });
  });

  app.post("/api/ai/transcribe-captions", async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "GEMINI_API_KEY_MISSING",
        message: "يرجى إضافة مفتاح Gemini API في إعدادات المشروع (Settings > Secrets) لتفعيل الترجمة التلقائية.",
      });
      return;
    }

    try {
      const body = req.body as {
        audioBase64?: string;
        mimeType?: string;
        durationSec?: number;
        language?: "ar" | "en" | "auto";
        style?: "cyan" | "gold" | "minimal";
        speechWindows?: SpeechWindow[];
      };

      const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
      if (!audioBase64) {
        res.status(400).json({
          error: "EMPTY_AUDIO",
          message: "لم يتم استلام بيانات صوتية صالحة من الفيديو.",
        });
        return;
      }

      const mimeType = typeof body.mimeType === "string" && body.mimeType ? body.mimeType : "audio/wav";
      const durationSec = Math.max(1, Number(body.durationSec) || 10);
      const language = body.language || "auto";
      const style: "cyan" | "gold" | "minimal" =
        body.style === "gold" || body.style === "minimal" ? body.style : "cyan";
      const speechWindows = Array.isArray(body.speechWindows) ? body.speechWindows : [];

      const langInstruction =
        language === "ar"
          ? "Transcribe the spoken words accurately in Arabic."
          : language === "en"
          ? "Transcribe the spoken words accurately in English."
          : "Transcribe the spoken words accurately in the original spoken language (Arabic, English, or mixed).";

      const promptText = [
        langInstruction,
        `Audio total duration is ${durationSec.toFixed(1)} seconds.`,
        "Format each spoken phrase on its own line with exact start and end timestamps like:",
        "[00:00.0 - 00:02.4] Spoken text here",
        "Keep each subtitle line concise (3 to 7 words) so it syncs naturally with the audio.",
        "If there is absolutely no human speech in the audio (only silence, music, or engine noise), reply ONLY with: [NO_SPEECH]",
      ].join("\n");

      const response = await ai.models.generateContent({
        model: TRANSCRIBE_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            { text: promptText },
          ],
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText || /^\[?NO_SPEECH\]?$/i.test(rawText)) {
        res.json({
          captions: [],
          transcript: "",
          model: TRANSCRIBE_MODEL,
          noSpeech: true,
        });
        return;
      }

      let captions = parseTimestampedTranscript(rawText, durationSec, style);
      if (captions.length === 0) {
        captions = segmentPlainTranscriptAcrossWindows(rawText, durationSec, speechWindows, style);
      }

      res.json({
        captions,
        transcript: rawText,
        model: TRANSCRIBE_MODEL,
        noSpeech: captions.length === 0,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = Number(errorObj?.status) || 500;
      const rawMessage = errorObj?.message || "Transcription request failed";
      const isAuthError = status === 400 || status === 401 || status === 403 || /API_KEY/i.test(rawMessage);

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: isAuthError ? "API_KEY_INVALID" : "TRANSCRIPTION_FAILED",
        message: isAuthError
          ? "تعذر التحقق من مفتاح Gemini API. يرجى التأكد من صحته في Settings > Secrets."
          : `تعذر استخراج الكلام من الصوت حالياً: ${rawMessage}`,
      });
    }
  });

  // Web Push endpoints powered by PWA Service Worker + VAPID
  app.get("/api/push/vapid-public-key", (_req: Request, res: Response) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.get("/api/push/status", (_req: Request, res: Response) => {
    res.json({
      subscribersCount: pushSubscribers.size,
      vapidReady: Boolean(vapidKeys.publicKey && vapidKeys.privateKey),
    });
  });

  app.post("/api/push/subscribe", (req: Request, res: Response) => {
    const body = req.body as {
      subscription?: webpush.PushSubscription;
      userHandle?: string;
      prefs?: {
        muted?: boolean;
        likes?: boolean;
        comments?: boolean;
      };
    };

    const sub = body?.subscription;
    if (!sub || typeof sub.endpoint !== "string" || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      res.status(400).json({
        error: "INVALID_SUBSCRIPTION",
        message: "بيانات اشتراك الإشعارات غير مكتملة.",
      });
      return;
    }

    pushSubscribers.set(sub.endpoint, {
      subscription: sub,
      userHandle: typeof body.userHandle === "string" && body.userHandle.trim() ? body.userHandle.trim() : "SariX_User",
      prefs: {
        muted: Boolean(body.prefs?.muted),
        likes: body.prefs?.likes !== false,
        comments: body.prefs?.comments !== false,
      },
      updatedAt: Date.now(),
    });

    res.json({
      ok: true,
      subscribersCount: pushSubscribers.size,
    });
  });

  app.post("/api/push/unsubscribe", (req: Request, res: Response) => {
    const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : "";
    if (endpoint) {
      pushSubscribers.delete(endpoint);
    }
    res.json({
      ok: true,
      subscribersCount: pushSubscribers.size,
    });
  });

  app.post("/api/push/notify", async (req: Request, res: Response) => {
    const body = req.body as {
      type?: "like" | "comment";
      videoId?: string;
      videoTitle?: string;
      actorName?: string;
      actorHandle?: string;
      ownerHandle?: string;
      commentText?: string;
    };

    const interactionType = body?.type === "comment" ? "comment" : "like";
    const actorName = (body?.actorName || "متابع").trim();
    const actorHandle = (body?.actorHandle || "SariX_Fan").trim();
    const videoTitle = (body?.videoTitle || "مقطعك على ساري X").trim().slice(0, 55);
    const commentText = (body?.commentText || "").trim().slice(0, 90);
    const ownerHandle = (body?.ownerHandle || "").trim();

    const payload = {
      id: `push-${interactionType}-${Date.now()}`,
      title:
        interactionType === "like"
          ? "إعجاب جديد على فيديوك ❤️"
          : "تعليق جديد على فيديوك 💬",
      body:
        interactionType === "like"
          ? `أعجب ${actorName} (@${actorHandle}) بفيديوك «${videoTitle}»`
          : commentText
          ? `علّق ${actorName} على «${videoTitle}»: ${commentText}`
          : `أضاف ${actorName} (@${actorHandle}) تعليقاً على «${videoTitle}»`,
      icon: "/pwa-192x192.png",
      badge: "/favicon-32x32.png",
      tag: `sari-x-${interactionType}-${body?.videoId || "feed"}`,
      url: body?.videoId ? `/?videoId=${encodeURIComponent(body.videoId)}&action=${interactionType}` : "/",
      videoId: body?.videoId,
      interactionType,
      actorName,
      actorHandle,
      commentText,
      createdAt: Date.now(),
    };

    let sentCount = 0;
    let failedCount = 0;

    const deliveries = Array.from(pushSubscribers.entries()).map(async ([endpoint, entry]) => {
      if (entry.prefs.muted) return;
      if (interactionType === "like" && !entry.prefs.likes) return;
      if (interactionType === "comment" && !entry.prefs.comments) return;
      if (
        ownerHandle &&
        entry.userHandle &&
        entry.userHandle !== ownerHandle &&
        !(ownerHandle === "Sari_Official" && entry.userHandle === "SariX_User")
      ) {
        return;
      }

      try {
        await webpush.sendNotification(entry.subscription, JSON.stringify(payload));
        sentCount += 1;
      } catch (err: unknown) {
        failedCount += 1;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          pushSubscribers.delete(endpoint);
        }
      }
    });

    await Promise.all(deliveries);

    res.json({
      ok: true,
      sentCount,
      failedCount,
      payload,
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const collectDirFiles = (relDir: string, filterFn?: (relPath: string) => boolean): string[] => {
      const absDir = path.resolve(__dirname, relDir);
      if (!fs.existsSync(absDir)) return [];
      const results: string[] = [];
      const walk = (currentAbs: string, currentRel: string) => {
        for (const entry of fs.readdirSync(currentAbs, { withFileTypes: true })) {
          const nextAbs = path.join(currentAbs, entry.name);
          const nextRel = path.posix.join(currentRel, entry.name);
          if (entry.isDirectory()) {
            walk(nextAbs, nextRel);
          } else if (!filterFn || filterFn(nextRel)) {
            results.push(nextRel);
          }
        }
      };
      walk(absDir, relDir);
      return results.sort();
    };

    const getUpdatedFilesForExport = (): string[] => {
      const rootFiles = [
        "vite.config.ts",
        "capacitor.config.ts",
        "server.ts",
        "index.html",
        "package.json",
        "tsconfig.json",
        "metadata.json",
        ".env.example",
      ];
      const srcFiles = collectDirFiles("src");
      const publicFiles = collectDirFiles("public", (relPath) => {
        if (relPath === "public/assets/sari-x-icon.svg") return false;
        if (relPath.startsWith("public/assets/aistudio/")) {
          return (
            relPath === "public/assets/aistudio/ic_launcher_43b8b8d6.png" ||
            relPath === "public/assets/aistudio/1795362299344_f7d49d07.jpg"
          );
        }
        return true;
      });
      return [...rootFiles, ...srcFiles, ...publicFiles];
    };

    const buildPosixTarHeader = (relPath: string, size: number, mtimeMs: number): Buffer => {
      const header = Buffer.alloc(512, 0);
      header.write(relPath, 0, 100, "utf-8");
      header.write("0000644\0", 100, 8, "ascii");
      header.write("0000000\0", 108, 8, "ascii");
      header.write("0000000\0", 116, 8, "ascii");
      header.write(`${size.toString(8).padStart(11, "0")}\0`, 124, 12, "ascii");
      header.write(`${Math.floor(mtimeMs / 1000).toString(8).padStart(11, "0")}\0`, 136, 12, "ascii");
      header.fill(0x20, 148, 156);
      header.write("0", 156, 1, "ascii");
      header.write("ustar\0", 257, 6, "ascii");
      header.write("00", 263, 2, "ascii");
      let checksum = 0;
      for (let i = 0; i < 512; i += 1) {
        checksum += header[i];
      }
      header.write(`${checksum.toString(8).padStart(6, "0")}\0 `, 148, 8, "ascii");
      return header;
    };

    const handleDevExportTar = (_req: Request, res: Response) => {
      try {
        const chunks: Buffer[] = [];
        for (const relPath of getUpdatedFilesForExport()) {
          const absPath = path.resolve(__dirname, relPath);
          if (!fs.existsSync(absPath)) continue;
          const stat = fs.statSync(absPath);
          const content = fs.readFileSync(absPath);
          chunks.push(buildPosixTarHeader(relPath, content.length, stat.mtimeMs));
          chunks.push(content);
          const remainder = content.length % 512;
          if (remainder !== 0) {
            chunks.push(Buffer.alloc(512 - remainder, 0));
          }
        }
        chunks.push(Buffer.alloc(1024, 0));
        const gz = zlib.gzipSync(Buffer.concat(chunks));
        res.setHeader("Content-Type", "application/gzip");
        res.setHeader("Content-Disposition", 'attachment; filename="sari-x-updates.tar.gz"');
        res.setHeader("Cache-Control", "no-store");
        res.send(gz);
      } catch (err) {
        res.status(500).json({ error: String(err) });
      }
    };

    app.get("/__dev-export-updates.tar.gz", handleDevExportTar);
    app.get("/api/export-sari-x-updates.tar.gz", handleDevExportTar);

    app.get("/@vite-plugin-pwa/pwa-entry-point-loaded", (_req: Request, res: Response) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.send(
        `export default function registerDevSW() {\n` +
          `  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {\n` +
          `    navigator.serviceWorker.register("/dev-sw.js?dev-sw", { scope: "/", type: "module" }).catch(() => {});\n` +
          `  }\n` +
          `}\n`
      );
    });

    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    const legacyImagesPath = path.resolve(__dirname, "src/assets/images");
    if (fs.existsSync(legacyImagesPath)) {
      app.use("/src/assets/images", express.static(legacyImagesPath));
    }
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Sari X server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
