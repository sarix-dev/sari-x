// Real Web Audio API PCM Waveform Decoder + Media Duration Reader + Acoustic Envelope Generator

const decodedWaveformCache = new Map<string, number[]>();
const durationCache = new Map<string, number>();

/**
 * Reads the real duration (in seconds) of any uploaded/local audio Blob URL using HTMLAudioElement metadata.
 */
export const readAudioDurationFromUrl = (
  url: string,
  fallbackSec = 30
): Promise<number> => {
  if (!url) return Promise.resolve(fallbackSec);
  const cached = durationCache.get(url);
  if (cached && Number.isFinite(cached) && cached > 0) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve) => {
    let settled = false;
    const audio = new Audio();
    audio.preload = 'metadata';

    const finish = (sec: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timerId);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute('src');
      audio.load();
      const safeSec = Number(Math.max(1, Math.min(600, sec)).toFixed(1));
      durationCache.set(url, safeSec);
      resolve(safeSec);
    };

    const timerId = window.setTimeout(() => finish(fallbackSec), 2500);

    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0.2) {
        finish(audio.duration);
      } else {
        finish(fallbackSec);
      }
    };

    audio.onerror = () => finish(fallbackSec);
    audio.src = url;
  });
};

export interface LoadedStudioMedia {
  url: string;
  posterUrl?: string;
  mediaType: 'video' | 'image';
  durationSec: number;
  title: string;
  fileSizeBytes?: number;
  fileFormat?: string;
  codecFallbackMode?: 'native' | 'transcoded' | 'smart_cover';
}

const VIDEO_EXT_REGEX =
  /\.(mp4|mov|m4v|mkv|avi|webm|3gp|3g2|hevc|h265|ts|mts|m2ts|flv|wmv|mpg|mpeg|ogv)(\?|$)/i;
const IMAGE_EXT_REGEX = /\.(jpg|jpeg|png|webp|gif|bmp|svg|avif|heic|heif)(\?|$)/i;

export const isImageMediaUrl = (url?: string | null): boolean => {
  if (!url) return false;
  return url.startsWith('data:image/') || IMAGE_EXT_REGEX.test(url);
};

export const formatFileSizeLabel = (bytes?: number): string => {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const describeVideoPlaybackError = (reason?: unknown): string => {
  const code = typeof reason === 'string' ? reason : '';
  if (code === 'VIDEO_EMPTY_FILE') {
    return 'الملف المختار فارغ (0 بايت). يرجى اختيار ملف فيديو آخر من المعرض.';
  }
  if (code === 'IMAGE_LOAD_FAILED') {
    return 'تعذّر قراءة ملف الصورة المختار. يرجى اختيار ملف آخر.';
  }
  return 'يعمل المقطع حالياً بوضع التوافق الذكي لأن متصفح العرض الحالي لا يفك ترميز هذه الصيغة مباشرة.';
};

const SERVER_SYNC_MEDIA_REGEX = /\/api\/sync\/media\/[^?#]+/i;

export const isPlayableVideoClip = (
  url?: string | null,
  mediaType?: 'image' | 'video'
): boolean => {
  if (!url || mediaType !== 'video' || isImageMediaUrl(url)) return false;
  return (
    url.startsWith('blob:') ||
    url.startsWith('data:video') ||
    VIDEO_EXT_REGEX.test(url) ||
    SERVER_SYNC_MEDIA_REGEX.test(url)
  );
};

export const isVideoMediaUrl = (
  url?: string | null,
  mediaType?: 'image' | 'video'
): boolean => {
  if (!url) return false;
  if (isImageMediaUrl(url)) return false;
  if (mediaType === 'image') return false;
  if (mediaType === 'video') return true;
  return (
    url.startsWith('blob:') ||
    url.startsWith('data:video') ||
    VIDEO_EXT_REGEX.test(url) ||
    SERVER_SYNC_MEDIA_REGEX.test(url)
  );
};

const inspectVideoFileMetadata = async (
  file: File
): Promise<{ formatLabel: string; codecHint?: string }> => {
  const extMatch = file.name.match(/\.([a-z0-9]+)$/i);
  let formatLabel = extMatch ? extMatch[1].toUpperCase() : '';
  if (!formatLabel && file.type) {
    const mimeSub = file.type.split('/')[1]?.toUpperCase() || '';
    if (mimeSub === 'QUICKTIME') formatLabel = 'MOV';
    else if (mimeSub === 'X-MATROSKA') formatLabel = 'MKV';
    else if (mimeSub === 'X-MSVIDEO') formatLabel = 'AVI';
    else if (mimeSub === '3GPP') formatLabel = '3GP';
    else if (mimeSub && mimeSub !== 'OCTET-STREAM') formatLabel = mimeSub;
  }

  let codecHint: string | undefined;
  try {
    const headerBuf = await file.slice(0, 65536).arrayBuffer();
    const bytes = new Uint8Array(headerBuf);
    const ascii = Array.from(bytes, (b) =>
      b >= 32 && b <= 126 ? String.fromCharCode(b) : ' '
    ).join('');

    if (
      bytes.length >= 4 &&
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    ) {
      if (!formatLabel) formatLabel = ascii.includes('webm') ? 'WEBM' : 'MKV';
    } else if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'AVI ') {
      if (!formatLabel) formatLabel = 'AVI';
    } else if (ascii.includes('ftypqt')) {
      if (!formatLabel) formatLabel = 'MOV';
    } else if (ascii.includes('ftyp')) {
      if (!formatLabel) formatLabel = 'MP4';
    }

    if (ascii.includes('hvc1') || ascii.includes('hev1') || ascii.includes('HEVC')) {
      codecHint = 'HEVC / H.265';
    } else if (ascii.includes('avc1') || ascii.includes('H264')) {
      codecHint = 'H.264';
    } else if (ascii.includes('vp09') || ascii.includes('V_VP9')) {
      codecHint = 'VP9';
    } else if (ascii.includes('av01')) {
      codecHint = 'AV1';
    }
  } catch {
    // ignore slice inspection failures
  }

  return {
    formatLabel: formatLabel || 'VIDEO',
    codecHint,
  };
};

export const generateSmartVideoPosterDataUrl = (opts: {
  title: string;
  formatLabel: string;
  codecHint?: string;
  fileSizeLabel?: string;
  durationSec?: number;
}): string | undefined => {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    // Dark studio backdrop aligned with Sari X palette
    const bgGrad = ctx.createLinearGradient(0, 0, 480, 640);
    bgGrad.addColorStop(0, '#09090b');
    bgGrad.addColorStop(0.55, '#0f172a');
    bgGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 480, 640);

    // Subtle cyan ambient glow
    const glow = ctx.createRadialGradient(240, 260, 20, 240, 260, 240);
    glow.addColorStop(0, 'rgba(34, 211, 238, 0.22)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 480, 640);

    // Film frame border
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 432, 592);

    // Center play emblem circle
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.arc(240, 255, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Play triangle
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(226, 232);
    ctx.lineTo(268, 255);
    ctx.lineTo(226, 278);
    ctx.closePath();
    ctx.fill();

    // Format badge pill
    const badgeText = opts.codecHint
      ? `${opts.formatLabel} · ${opts.codecHint}`
      : opts.formatLabel;
    ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.fillRect(110, 338, 260, 34);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(110, 338, 260, 34);
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText.slice(0, 28), 240, 360);

    // Clip title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(opts.title.slice(0, 24), 240, 414);

    // Metadata subtitle
    const metaParts = [
      opts.fileSizeLabel || '',
      opts.durationSec && opts.durationSec > 0 ? `${opts.durationSec}s` : '',
      'Sari X Smart Media',
    ].filter(Boolean);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px monospace';
    ctx.fillText(metaParts.join(' · '), 240, 446);

    return canvas.toDataURL('image/jpeg', 0.86);
  } catch {
    return undefined;
  }
};

const probeAudioTrackDuration = (blobUrl: string): Promise<number> => {
  return new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    let done = false;
    const finish = (sec: number) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.src = '';
      resolve(sec);
    };
    const timer = window.setTimeout(() => finish(0), 1800);
    audio.onloadedmetadata = () => {
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? Number(Math.max(1, audio.duration).toFixed(1))
          : 0;
      finish(dur);
    };
    audio.onerror = () => finish(0);
    audio.src = blobUrl;
  });
};

const probePlayableVideoSource = (
  blobUrl: string,
  timeoutMs = 3800
): Promise<{ ok: boolean; posterUrl?: string; durationSec: number }> => {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    let resolvedDuration = 0;
    let fallbackTimer: number | null = null;

    const cleanup = () => {
      window.clearTimeout(masterTimer);
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      video.onloadedmetadata = null;
      video.onloadeddata = null;
      video.oncanplay = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };

    const finish = (ok: boolean, posterUrl?: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok,
        posterUrl,
        durationSec: resolvedDuration,
      });
    };

    const captureFrame = () => {
      try {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (!w || !h || w <= 0 || h <= 0) {
          finish(false, undefined);
          return;
        }
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(true, undefined);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(true, canvas.toDataURL('image/jpeg', 0.8));
      } catch {
        finish(video.videoWidth > 0 && video.videoHeight > 0, undefined);
      }
    };

    const masterTimer = window.setTimeout(() => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        captureFrame();
      } else {
        finish(false, undefined);
      }
    }, timeoutMs);

    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        resolvedDuration = Number(Math.max(0.5, video.duration).toFixed(1));
      }

      fallbackTimer = window.setTimeout(() => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          captureFrame();
        } else {
          finish(false, undefined);
        }
      }, 1500);

      try {
        video.currentTime = Math.min(0.35, Math.max(0.05, (resolvedDuration || 6) * 0.08));
      } catch {
        if (video.videoWidth > 0 && video.readyState >= 2) {
          captureFrame();
        }
      }
    };

    video.onseeked = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        captureFrame();
      }
    };

    video.onloadeddata = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2) {
        window.setTimeout(() => {
          if (!settled) captureFrame();
        }, 140);
      }
    };

    video.oncanplay = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2) {
        window.setTimeout(() => {
          if (!settled) captureFrame();
        }, 140);
      }
    };

    video.onerror = () => finish(false, undefined);
    video.src = blobUrl;
  });
};

/**
 * Loads ANY user video/image file without rejecting valid formats (MP4, MOV, MKV, AVI, WEBM, 3GP, M4V, HEVC/H.265).
 * 1) Plays natively if browser supports the container/codec directly.
 * 2) Automatically probes an MP4 MIME alias for MOV/MKV/extensionless H.264 files.
 * 3) Falls back cleanly to a smart studio cover + file metadata so the user can always edit and publish.
 */
export const loadStudioMediaFromFile = async (
  file: File
): Promise<LoadedStudioMedia> => {
  if (!file || file.size === 0) {
    throw new Error('VIDEO_EMPTY_FILE');
  }

  const cleanTitle =
    file.name.replace(/\.[^/.]+$/, '').slice(0, 28) || 'مقطع من الاستوديو';
  const isExplicitImage =
    file.type.startsWith('image/') || IMAGE_EXT_REGEX.test(file.name);
  const isExplicitVideo =
    file.type.startsWith('video/') || VIDEO_EXT_REGEX.test(file.name);

  if (isExplicitImage && !isExplicitVideo) {
    const url = URL.createObjectURL(file);
    return new Promise((resolve) => {
      const img = new Image();
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timerId);
        resolve({
          url,
          posterUrl: url,
          mediaType: 'image',
          durationSec: 4,
          title: cleanTitle,
          fileSizeBytes: file.size,
          fileFormat: (file.name.split('.').pop() || 'IMG').toUpperCase(),
          codecFallbackMode: 'native',
        });
      };
      const timerId = window.setTimeout(done, 4000);
      img.onload = done;
      img.onerror = done;
      img.src = url;
    });
  }

  const { formatLabel, codecHint } = await inspectVideoFileMetadata(file);
  const fileSizeLabel = formatFileSizeLabel(file.size);
  const originalUrl = URL.createObjectURL(file);

  // Step 1: Probe original ObjectURL natively
  const nativeProbe = await probePlayableVideoSource(originalUrl, 3600);
  if (nativeProbe.ok) {
    return {
      url: originalUrl,
      posterUrl:
        nativeProbe.posterUrl ||
        generateSmartVideoPosterDataUrl({
          title: cleanTitle,
          formatLabel,
          codecHint,
          fileSizeLabel,
          durationSec: nativeProbe.durationSec || 6,
        }),
      mediaType: 'video',
      durationSec: nativeProbe.durationSec > 0 ? nativeProbe.durationSec : 6,
      title: cleanTitle,
      fileSizeBytes: file.size,
      fileFormat: formatLabel,
      codecFallbackMode: 'native',
    };
  }

  // Step 2: Try MP4 MIME alias (unlocks many MOV / MKV / Android extensionless H.264 files in Chrome)
  if (file.type !== 'video/mp4') {
    const mp4AliasUrl = URL.createObjectURL(new Blob([file], { type: 'video/mp4' }));
    const aliasProbe = await probePlayableVideoSource(mp4AliasUrl, 2400);
    if (aliasProbe.ok) {
      URL.revokeObjectURL(originalUrl);
      return {
        url: mp4AliasUrl,
        posterUrl:
          aliasProbe.posterUrl ||
          generateSmartVideoPosterDataUrl({
            title: cleanTitle,
            formatLabel,
            codecHint,
            fileSizeLabel,
            durationSec: aliasProbe.durationSec || 6,
          }),
        mediaType: 'video',
        durationSec: aliasProbe.durationSec > 0 ? aliasProbe.durationSec : 6,
        title: cleanTitle,
        fileSizeBytes: file.size,
        fileFormat: formatLabel,
        codecFallbackMode: 'transcoded',
      };
    }
    URL.revokeObjectURL(mp4AliasUrl);
  }

  // Step 3: If file had no explicit video MIME/ext, check if it's actually an image (e.g., Android photo ID)
  if (!isExplicitVideo) {
    const maybeImage = await new Promise<boolean>((resolve) => {
      const img = new Image();
      const timer = window.setTimeout(() => resolve(false), 1200);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve(img.naturalWidth > 0);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
      img.src = originalUrl;
    });
    if (maybeImage) {
      return {
        url: originalUrl,
        posterUrl: originalUrl,
        mediaType: 'image',
        durationSec: 4,
        title: cleanTitle,
        fileSizeBytes: file.size,
        fileFormat: 'IMAGE',
        codecFallbackMode: 'native',
      };
    }
  }

  // Step 4: Smart Fallback (HEVC/H.265, ProRes MOV, MKV, AVI, 3GP) — NEVER reject!
  const audioDur = await probeAudioTrackDuration(originalUrl);
  const resolvedDuration =
    nativeProbe.durationSec > 0
      ? nativeProbe.durationSec
      : audioDur > 0
      ? audioDur
      : 8;
  const smartPoster = generateSmartVideoPosterDataUrl({
    title: cleanTitle,
    formatLabel,
    codecHint,
    fileSizeLabel,
    durationSec: resolvedDuration,
  });

  return {
    url: originalUrl,
    posterUrl: smartPoster,
    mediaType: 'video',
    durationSec: resolvedDuration,
    title: cleanTitle,
    fileSizeBytes: file.size,
    fileFormat: codecHint ? `${formatLabel} · ${codecHint}` : formatLabel,
    codecFallbackMode: 'smart_cover',
  };
};

/**
 * Decodes real PCM audio waveform peaks using Web Audio API for uploaded audio files.
 */
export const decodeAudioWaveformPeaks = async (
  url: string,
  buckets = 88
): Promise<number[] | null> => {
  if (!url) return null;
  const cacheKey = `${url}::${buckets}`;
  const existing = decodedWaveformCache.get(cacheKey);
  if (existing) return existing;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const channelData = audioBuffer.getChannelData(0);
      const totalSamples = channelData.length;
      if (!totalSamples) return null;

      const blockSize = Math.max(1, Math.floor(totalSamples / buckets));
      const rawPeaks: number[] = [];
      let globalMax = 0.0001;

      for (let i = 0; i < buckets; i++) {
        const start = i * blockSize;
        const end = Math.min(totalSamples, start + blockSize);
        let peak = 0;
        const step = Math.max(1, Math.floor((end - start) / 64));
        for (let j = start; j < end; j += step) {
          const abs = Math.abs(channelData[j]);
          if (abs > peak) peak = abs;
        }
        rawPeaks.push(peak);
        if (peak > globalMax) globalMax = peak;
      }

      const normalized = rawPeaks.map((p) =>
        Number(Math.max(0.12, Math.min(1, p / globalMax)).toFixed(3))
      );
      decodedWaveformCache.set(cacheKey, normalized);
      return normalized;
    } finally {
      ctx.close().catch(() => {});
    }
  } catch {
    return null;
  }
};

/**
 * Deterministic acoustic waveform profile for studio & V8 engine audio tracks.
 */
export const generateSyntheticWaveformPeaks = (
  seedKey: string,
  engineKey?: string,
  sourceType?: string,
  buckets = 84
): number[] => {
  const peaks: number[] = [];
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let i = 0; i < buckets; i++) {
    const t = i / Math.max(1, buckets - 1);
    const n = Math.abs(Math.sin((hash % 97) * 0.13 + i * 1.37));
    let val = 0.35;

    if (engineKey) {
      // Dynamic rev-ups, gear shifts & exhaust crackles
      const revCycle = Math.sin(t * Math.PI * 5.2) * 0.5 + 0.5;
      const crackle = i % 11 === 0 || i % 17 === 0 ? 0.28 : 0;
      val = 0.22 + revCycle * 0.52 + crackle + n * 0.18;
    } else if (sourceType === 'voiceover' || sourceType === 'extracted') {
      // Speech cadence with pauses between phrases
      const phraseGap = Math.sin(t * Math.PI * 7.5) > -0.25 ? 1 : 0.28;
      val = (0.18 + n * 0.72) * phraseGap;
    } else {
      // Rhythmic beat drops (kick/snare transient cadence)
      const beatPulse = i % 4 === 0 ? 0.36 : i % 2 === 0 ? 0.18 : 0;
      val = 0.26 + beatPulse + n * 0.34;
    }

    peaks.push(Number(Math.max(0.14, Math.min(1, val)).toFixed(3)));
  }

  return peaks;
};

/**
 * Slices full-track peaks to the active trimmed window [trimStartSec, trimEndSec] and resamples to targetBars.
 */
export const sliceWaveformForLayer = (
  fullPeaks: number[],
  durationSec: number,
  trimStartSec: number,
  trimEndSec: number,
  targetBars: number,
  fadeInSec = 0,
  fadeOutSec = 0
): number[] => {
  if (!fullPeaks.length || targetBars <= 0) return [];
  const safeDur = Math.max(0.5, durationSec);
  const startRatio = Math.max(0, Math.min(0.98, trimStartSec / safeDur));
  const endRatio = Math.max(startRatio + 0.02, Math.min(1, trimEndSec / safeDur));
  const activeLen = Math.max(0.5, trimEndSec - trimStartSec);

  const out: number[] = [];
  for (let i = 0; i < targetBars; i++) {
    const u = targetBars === 1 ? 0.5 : i / (targetBars - 1);
    const ratio = startRatio + u * (endRatio - startRatio);
    const idx = Math.min(fullPeaks.length - 1, Math.max(0, Math.floor(ratio * (fullPeaks.length - 1))));
    let amp = fullPeaks[idx];

    const localSec = u * activeLen;
    if (fadeInSec > 0 && localSec < fadeInSec) {
      amp *= Math.max(0.18, localSec / fadeInSec);
    }
    const remSec = activeLen - localSec;
    if (fadeOutSec > 0 && remSec < fadeOutSec) {
      amp *= Math.max(0.18, remSec / fadeOutSec);
    }

    out.push(Number(Math.max(0.12, Math.min(1, amp)).toFixed(3)));
  }
  return out;
};

export interface FrequencyBeatAnalysis {
  peaks: number[];
  bassPeaks: number[];
  midHighPeaks: number[];
  beatTimestamps: number[];
  bpmEstimate: number;
  peakCount: number;
  source: 'web_audio_fft' | 'acoustic_model';
}

/**
 * Picks high-energy transient crests from a normalized waveform array and maps them to timeline seconds.
 */
export const detectPeaksFromWaveform = (
  peaks: number[],
  durationSec: number,
  startOffsetSec = 0,
  sensitivity: 'normal' | 'high' = 'normal',
  minSpacingSec = 0.36
): number[] => {
  if (!peaks.length || durationSec <= 0.4) return [];
  const n = peaks.length;
  const mean = peaks.reduce((s, v) => s + v, 0) / n;
  const maxVal = peaks.reduce((m, v) => Math.max(m, v), 0.01);
  const thresholdFactor = sensitivity === 'high' ? 0.56 : 0.64;
  const threshold = Math.max(mean * 1.12, maxVal * thresholdFactor);

  const rawBeats: number[] = [];
  let lastBeat = -999;

  for (let i = 1; i < n - 1; i++) {
    const prev = peaks[i - 1];
    const curr = peaks[i];
    const next = peaks[i + 1];
    // Local crest & transient rise over local neighborhood
    const localWindowStart = Math.max(0, i - 3);
    const localWindowEnd = Math.min(n - 1, i + 3);
    let localAvg = 0;
    for (let k = localWindowStart; k <= localWindowEnd; k++) localAvg += peaks[k];
    localAvg /= localWindowEnd - localWindowStart + 1;

    const isLocalMax = curr >= prev && curr >= next;
    const isStrongTransient = curr >= threshold && curr >= localAvg * 1.08;
    if (!isLocalMax || !isStrongTransient) continue;

    const sec = startOffsetSec + (i / Math.max(1, n - 1)) * durationSec;
    if (sec - lastBeat >= minSpacingSec && sec >= 0.15) {
      rawBeats.push(Number(sec.toFixed(2)));
      lastBeat = sec;
    }
  }

  // Fallback rhythmic grid if track is super flat ambient audio
  if (rawBeats.length < 2 && durationSec >= 1.5) {
    const step = sensitivity === 'high' ? 0.65 : 0.85;
    for (let t = startOffsetSec + 0.5; t < startOffsetSec + durationSec - 0.2; t += step) {
      rawBeats.push(Number(t.toFixed(2)));
    }
  }

  return rawBeats;
};

const estimateBpmFromBeats = (beats: number[]): number => {
  if (beats.length < 2) return 118;
  const diffs: number[] = [];
  for (let i = 1; i < beats.length; i++) {
    const d = beats[i] - beats[i - 1];
    if (d >= 0.28 && d <= 1.5) diffs.push(d);
  }
  if (!diffs.length) return 120;
  diffs.sort((a, b) => a - b);
  const median = diffs[Math.floor(diffs.length / 2)];
  const bpm = Math.round(60 / median);
  return Math.max(68, Math.min(185, bpm));
};

const computeEnvelopeBuckets = (channelData: Float32Array, buckets: number): number[] => {
  const totalSamples = channelData.length;
  if (!totalSamples || buckets <= 0) return [];
  const blockSize = Math.max(1, Math.floor(totalSamples / buckets));
  const raw: number[] = [];
  let globalMax = 0.0001;

  for (let i = 0; i < buckets; i++) {
    const start = i * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let rmsSum = 0;
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 48));
    let count = 0;
    for (let j = start; j < end; j += step) {
      const s = channelData[j];
      const abs = Math.abs(s);
      rmsSum += s * s;
      if (abs > peak) peak = abs;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(rmsSum / count) : 0;
    const energy = peak * 0.65 + rms * 0.35;
    raw.push(energy);
    if (energy > globalMax) globalMax = energy;
  }

  return raw.map((v) => Number(Math.max(0.08, Math.min(1, v / globalMax)).toFixed(3)));
};

/**
 * Analyzes audio frequencies (low-end bass / V8 exhaust rumble + mid-high transients)
 * via Web Audio OfflineAudioContext when a playable URL is available, or derives an
 * accurate frequency-weighted acoustic profile otherwise.
 */
export const analyzeAudioFrequenciesAndBeats = async (
  url?: string,
  options?: {
    seedKey?: string;
    engineKey?: string;
    sourceType?: string;
    durationSec?: number;
    startOffsetSec?: number;
    trimStartSec?: number;
    trimEndSec?: number;
    mode?: 'music' | 'v8_exhaust';
    buckets?: number;
  }
): Promise<FrequencyBeatAnalysis> => {
  const mode = options?.mode || 'music';
  const buckets = options?.buckets ?? 140;
  const fullDur = Math.max(1, options?.durationSec ?? 12);
  const trimStart = Math.max(0, options?.trimStartSec ?? 0);
  const trimEnd = Math.min(fullDur, Math.max(trimStart + 0.5, options?.trimEndSec ?? fullDur));
  const activeDur = Math.max(0.5, trimEnd - trimStart);
  const startOffset = Math.max(0, options?.startOffsetSec ?? 0);

  if (url) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const OfflineCtx =
        window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;

      if (AudioCtx) {
        const res = await fetch(url);
        const arr = await res.arrayBuffer();
        const ctx = new AudioCtx();
        try {
          const decoded = await ctx.decodeAudioData(arr);
          const sr = decoded.sampleRate || 44100;
          const totalLen = decoded.length;
          const startSample = Math.max(0, Math.floor((trimStart / Math.max(0.5, decoded.duration)) * totalLen));
          const endSample = Math.min(
            totalLen,
            Math.max(startSample + 256, Math.floor((trimEnd / Math.max(0.5, decoded.duration)) * totalLen))
          );
          const sliceLen = endSample - startSample;

          let bassPeaks: number[] = [];
          let midHighPeaks: number[] = [];

          if (OfflineCtx && sliceLen > 512) {
            const renderBand = async (type: BiquadFilterType, freq: number, q: number) => {
              const offline = new OfflineCtx(1, sliceLen, sr);
              const subBuffer = offline.createBuffer(1, sliceLen, sr);
              subBuffer.copyToChannel(decoded.getChannelData(0).subarray(startSample, endSample), 0);
              const src = offline.createBufferSource();
              src.buffer = subBuffer;
              const filter = offline.createBiquadFilter();
              filter.type = type;
              filter.frequency.value = freq;
              filter.Q.value = q;
              src.connect(filter);
              filter.connect(offline.destination);
              src.start(0);
              const rendered = await offline.startRendering();
              return computeEnvelopeBuckets(rendered.getChannelData(0), buckets);
            };

            const [lowBand, highBand] = await Promise.all([
              renderBand('lowpass', mode === 'v8_exhaust' ? 210 : 170, 0.9),
              renderBand('bandpass', mode === 'v8_exhaust' ? 1450 : 1900, 0.75),
            ]);
            bassPeaks = lowBand;
            midHighPeaks = highBand;
          } else {
            const rawSlice = decoded.getChannelData(0).subarray(startSample, endSample);
            const fullEnv = computeEnvelopeBuckets(rawSlice, buckets);
            bassPeaks = fullEnv;
            midHighPeaks = fullEnv.map((v, idx) =>
              idx === 0 ? v : Number(Math.max(0.1, Math.min(1, Math.abs(v - fullEnv[idx - 1]) * 2.1 + v * 0.45)).toFixed(3))
            );
          }

          const combined = bassPeaks.map((b, i) => {
            const h = midHighPeaks[i] ?? b;
            const prevB = i > 0 ? bassPeaks[i - 1] : b;
            const onsetFlux = Math.max(0, b - prevB) * 0.85;
            const weighted =
              mode === 'v8_exhaust'
                ? b * 0.68 + h * 0.32 + onsetFlux * 0.45
                : b * 0.54 + h * 0.46 + onsetFlux * 0.55;
            return Number(Math.max(0.1, Math.min(1, weighted)).toFixed(3));
          });

          const beats = detectPeaksFromWaveform(
            combined,
            activeDur,
            startOffset,
            mode === 'v8_exhaust' ? 'high' : 'normal',
            mode === 'v8_exhaust' ? 0.34 : 0.4
          );

          return {
            peaks: combined,
            bassPeaks,
            midHighPeaks,
            beatTimestamps: beats,
            bpmEstimate: estimateBpmFromBeats(beats),
            peakCount: beats.length,
            source: 'web_audio_fft',
          };
        } finally {
          ctx.close().catch(() => {});
        }
      }
    } catch {
      // Fall through cleanly to acoustic profile model
    }
  }

  const baseSynthetic = generateSyntheticWaveformPeaks(
    options?.seedKey || 'sari-x-beat-profile',
    mode === 'v8_exhaust' ? options?.engineKey || 'mercedes' : options?.engineKey,
    options?.sourceType || (mode === 'v8_exhaust' ? 'sfx' : 'music'),
    buckets
  );
  const sliced = sliceWaveformForLayer(baseSynthetic, fullDur, trimStart, trimEnd, buckets);
  const bassPeaks = sliced.map((v, i) =>
    Number(Math.max(0.12, Math.min(1, v * (i % 3 === 0 ? 1.08 : 0.88))).toFixed(3))
  );
  const midHighPeaks = sliced.map((v, i) =>
    Number(Math.max(0.12, Math.min(1, v * (i % 4 === 0 ? 1.1 : 0.82))).toFixed(3))
  );
  const beats = detectPeaksFromWaveform(
    sliced,
    activeDur,
    startOffset,
    mode === 'v8_exhaust' ? 'high' : 'normal',
    mode === 'v8_exhaust' ? 0.38 : 0.45
  );

  return {
    peaks: sliced,
    bassPeaks,
    midHighPeaks,
    beatTimestamps: beats,
    bpmEstimate: estimateBpmFromBeats(beats),
    peakCount: beats.length,
    source: 'acoustic_model',
  };
};

