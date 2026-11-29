import {
  AudioLayerTrack,
  AutoCaptionItem,
  StudioClip,
  VoiceoverTrackItem,
} from '../types.ts';
import { isPlayableVideoClip } from './waveformService.ts';
import { apiUrl } from '../config/apiConfig.ts';

export interface SpeechWindow {
  startSec: number;
  endSec: number;
}

export interface AutoCaptionGenerationResult {
  captions: AutoCaptionItem[];
  transcript: string;
  noSpeech?: boolean;
  model?: string;
}

const TARGET_SAMPLE_RATE = 16000;
const MAX_ANALYZE_DURATION_SEC = 90;

const encodeMonoWavBase64 = (samples: Float32Array, sampleRate: number): string => {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

const detectSpeechWindowsFromPcm = (
  samples: Float32Array,
  sampleRate: number,
  durationSec: number
): { windows: SpeechWindow[]; maxRms: number } => {
  const stepSamples = Math.max(1, Math.floor(sampleRate * 0.1)); // 100ms frames
  const frameRms: number[] = [];
  let maxRms = 0;
  let totalRms = 0;

  for (let start = 0; start < samples.length; start += stepSamples) {
    const end = Math.min(samples.length, start + stepSamples);
    let sq = 0;
    for (let i = start; i < end; i++) {
      sq += samples[i] * samples[i];
    }
    const rms = Math.sqrt(sq / Math.max(1, end - start));
    frameRms.push(rms);
    totalRms += rms;
    if (rms > maxRms) maxRms = rms;
  }

  const avgRms = frameRms.length > 0 ? totalRms / frameRms.length : 0;
  const threshold = Math.max(0.008, Math.min(maxRms * 0.35, avgRms * 0.55));

  const windows: SpeechWindow[] = [];
  let activeStart: number | null = null;
  let silenceFrames = 0;

  for (let f = 0; f < frameRms.length; f++) {
    const tSec = f * 0.1;
    if (frameRms[f] >= threshold) {
      if (activeStart === null) activeStart = tSec;
      silenceFrames = 0;
    } else if (activeStart !== null) {
      silenceFrames++;
      if (silenceFrames >= 4) {
        const endSec = Math.min(durationSec, (f - 2) * 0.1);
        if (endSec - activeStart >= 0.35) {
          windows.push({
            startSec: Number(activeStart.toFixed(1)),
            endSec: Number(endSec.toFixed(1)),
          });
        }
        activeStart = null;
        silenceFrames = 0;
      }
    }
  }

  if (activeStart !== null) {
    const endSec = Number(Math.min(durationSec, frameRms.length * 0.1).toFixed(1));
    if (endSec - activeStart >= 0.3) {
      windows.push({
        startSec: Number(activeStart.toFixed(1)),
        endSec,
      });
    }
  }

  return { windows, maxRms };
};

const fetchAndDecodeUrl = async (
  ctx: AudioContext,
  url: string
): Promise<AudioBuffer | null> => {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  } catch {
    return null;
  }
};

export const transcribeTimelineAutoCaptions = async (params: {
  clips: StudioClip[];
  audioLayers: AudioLayerTrack[];
  voiceovers: VoiceoverTrackItem[];
  originalMuted: boolean;
  totalDuration: number;
  language?: 'ar' | 'en' | 'auto';
  style?: 'cyan' | 'gold' | 'minimal';
  onProgress?: (statusText: string) => void;
}): Promise<AutoCaptionGenerationResult> => {
  const {
    clips,
    audioLayers,
    voiceovers,
    originalMuted,
    totalDuration,
    language = 'auto',
    style = 'cyan',
    onProgress,
  } = params;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!AudioCtx || !OfflineCtx) {
    throw new Error('المتصفح لا يدعم معالجة الصوت (Web Audio API) لاستخراج الكلام.');
  }

  onProgress?.('جاري قراءة واستخراج المسار الصوتي من الفيديو...');

  const analyzeDuration = Math.max(1, Math.min(MAX_ANALYZE_DURATION_SEC, totalDuration));
  const decodeCtx = new AudioCtx();

  try {
    const offline = new OfflineCtx(
      1,
      Math.ceil(analyzeDuration * TARGET_SAMPLE_RATE),
      TARGET_SAMPLE_RATE
    );

    let attachedSources = 0;

    // 1. Extract spoken/original audio from V1 playable video clips
    if (!originalMuted) {
      let cursor = 0;
      for (const clip of clips) {
        const segLen = Math.max(0.5, clip.trimEndSec - clip.trimStartSec);
        if (
          cursor < analyzeDuration &&
          isPlayableVideoClip(clip.url, clip.mediaType)
        ) {
          const buf = await fetchAndDecodeUrl(decodeCtx, clip.url);
          if (buf && buf.duration > 0.1) {
            const src = offline.createBufferSource();
            src.buffer = buf;
            const gain = offline.createGain();
            gain.gain.value = 1.0;
            src.connect(gain);
            gain.connect(offline.destination);
            const offset = Math.max(0, Math.min(buf.duration - 0.1, clip.trimStartSec));
            const playDur = Math.min(segLen, buf.duration - offset, analyzeDuration - cursor);
            if (playDur > 0.15) {
              src.start(cursor, offset, playDur);
              attachedSources++;
            }
          }
        }
        cursor += segLen;
      }
    }

    // 2. Include recorded voiceovers (always high priority speech)
    for (const vo of voiceovers) {
      if (vo.startSec < analyzeDuration && vo.audioUrl) {
        const buf = await fetchAndDecodeUrl(decodeCtx, vo.audioUrl);
        if (buf && buf.duration > 0.1) {
          const src = offline.createBufferSource();
          src.buffer = buf;
          const gain = offline.createGain();
          gain.gain.value = 1.15;
          src.connect(gain);
          gain.connect(offline.destination);
          const playDur = Math.min(vo.durationSec, buf.duration, analyzeDuration - vo.startSec);
          if (playDur > 0.15) {
            src.start(Math.max(0, vo.startSec), 0, playDur);
            attachedSources++;
          }
        }
      }
    }

    // 3. Include uploaded/extracted audio layers (non-muted)
    for (const layer of audioLayers) {
      if (layer.muted || !layer.audioUrl || layer.startSec >= analyzeDuration) continue;
      const buf = await fetchAndDecodeUrl(decodeCtx, layer.audioUrl);
      if (buf && buf.duration > 0.1) {
        const src = offline.createBufferSource();
        src.buffer = buf;
        const gain = offline.createGain();
        // Keep music slightly ducked under speech if video/voiceover is already present
        gain.gain.value =
          attachedSources > 0 && layer.sourceType === 'music' ? 0.35 : 0.95;
        src.connect(gain);
        gain.connect(offline.destination);
        const offset = Math.max(0, Math.min(buf.duration - 0.1, layer.trimStartSec));
        const activeLen = Math.max(0.5, layer.trimEndSec - layer.trimStartSec);
        const playDur = Math.min(activeLen, buf.duration - offset, analyzeDuration - layer.startSec);
        if (playDur > 0.15) {
          src.start(Math.max(0, layer.startSec), offset, playDur);
          attachedSources++;
        }
      }
    }

    if (attachedSources === 0) {
      throw new Error(
        'لم يتم العثور على مسار صوتي قابل للاستخراج في المقاطع الحالية (أضف فيديو بصوت أو سجل تعليقاً صوتياً أولاً).'
      );
    }

    const renderedBuffer = await offline.startRendering();
    const pcm = renderedBuffer.getChannelData(0);
    const { windows: speechWindows, maxRms } = detectSpeechWindowsFromPcm(
      pcm,
      TARGET_SAMPLE_RATE,
      analyzeDuration
    );

    if (maxRms < 0.002) {
      throw new Error(
        'المسار الصوتي صامت تقريباً ولا يحتوي على إشارة صوتية واضحة لاستخراج الترجمة.'
      );
    }

    onProgress?.('جاري تفريغ الكلام ومزامنته بالذكاء الاصطناعي...');
    const audioBase64 = encodeMonoWavBase64(pcm, TARGET_SAMPLE_RATE);

    const response = await fetch(apiUrl('/api/ai/transcribe-captions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64,
        mimeType: 'audio/wav',
        durationSec: analyzeDuration,
        language,
        style,
        speechWindows,
      }),
    });

    const data = (await response.json()) as {
      captions?: AutoCaptionItem[];
      transcript?: string;
      noSpeech?: boolean;
      model?: string;
      message?: string;
    };

    if (!response.ok) {
      throw new Error(data.message || 'تعذر تفريغ الصوت من الخادم.');
    }

    return {
      captions: data.captions || [],
      transcript: data.transcript || '',
      noSpeech: Boolean(data.noSpeech),
      model: data.model,
    };
  } finally {
    decodeCtx.close().catch(() => {});
  }
};
