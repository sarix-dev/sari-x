import { AudioLayerTrack, StudioAudioEngineering, VideoPost, VoiceoverTrackItem } from '../types.ts';
import { isVideoMediaUrl } from '../services/waveformService.ts';

export const ORIGINAL_AUDIO_DEFAULT_TITLE = 'الصوت الأصلي - صوت الفيديو';

type TrackAudioProfile = {
  id: string;
  titles: string[];
  bpm: number;
  notesHz: number[];
  bassHz: number[];
  wave: 'warm' | 'pluck' | 'synth' | 'lounge' | 'phonk' | 'desert';
  durationSec: number;
};

const TRACK_AUDIO_PROFILES: TrackAudioProfile[] = [
  {
    id: 'tr-amg',
    titles: ['Sari X VIP - High Performance Turbo'],
    bpm: 126,
    notesHz: [220, 261.63, 329.63, 392.0],
    bassHz: [55, 55, 65.41, 73.42],
    wave: 'synth',
    durationSec: 4,
  },
  {
    id: 'tr-bmw',
    titles: ['M4 Competition Straight-Six Scream'],
    bpm: 132,
    notesHz: [246.94, 293.66, 369.99, 440.0],
    bassHz: [61.74, 61.74, 73.42, 82.41],
    wave: 'pluck',
    durationSec: 4,
  },
  {
    id: 'tr-shas',
    titles: ['شاص النفود 2026 - هدير الصحراء'],
    bpm: 102,
    notesHz: [196.0, 220.0, 261.63, 293.66],
    bassHz: [49.0, 49.0, 55.0, 65.41],
    wave: 'desert',
    durationSec: 4,
  },
  {
    id: 'tr-golf',
    titles: ['Golf R Akrapovic & DSG Pops'],
    bpm: 128,
    notesHz: [261.63, 311.13, 392.0, 466.16],
    bassHz: [65.41, 77.78, 98.0, 58.27],
    wave: 'warm',
    durationSec: 4,
  },
  {
    id: 'tr-phonk',
    titles: ['Riyadh Midnight Drift Phonk'],
    bpm: 124,
    notesHz: [311.13, 293.66, 261.63, 233.08],
    bassHz: [46.25, 46.25, 51.91, 41.2],
    wave: 'phonk',
    durationSec: 4,
  },
  {
    id: 'tr-maybach',
    titles: ['Maybach S680 Luxury Lounge Mix'],
    bpm: 86,
    notesHz: [261.63, 329.63, 392.0, 493.88],
    bassHz: [65.41, 82.41, 73.42, 55.0],
    wave: 'lounge',
    durationSec: 4,
  },
];

const libraryAudioBlobCache = new Map<string, string>();

const encodeFloat32ToWavBlobUrl = (samples: Float32Array, sampleRate: number): string => {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
};

const renderLibraryTrackWavUrl = (profile: TrackAudioProfile): string => {
  const existing = libraryAudioBlobCache.get(profile.id);
  if (existing) return existing;

  const sampleRate = 22050;
  const totalSamples = Math.floor(sampleRate * profile.durationSec);
  const out = new Float32Array(totalSamples);
  const beatDur = 60 / profile.bpm;
  const stepDur = beatDur / 2;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const stepIndex = Math.floor(t / stepDur);
    const localStepT = t - stepIndex * stepDur;
    const barBeat = Math.floor(t / beatDur) % profile.bassHz.length;
    const noteHz = profile.notesHz[stepIndex % profile.notesHz.length];
    const bassHz = profile.bassHz[barBeat];

    // Smooth percussive pulse on beat
    const beatLocalT = t % beatDur;
    const kickEnv = Math.exp(-beatLocalT * 14);
    const kickFreq = 95 * Math.exp(-beatLocalT * 18) + 42;
    const kick = Math.sin(2 * Math.PI * kickFreq * beatLocalT) * kickEnv * 0.28;

    // Bass groove
    const bassEnv = Math.exp(-localStepT * 4.2);
    const bass =
      (Math.sin(2 * Math.PI * bassHz * t) * 0.7 +
        Math.sin(4 * Math.PI * bassHz * t) * 0.25) *
      bassEnv *
      0.24;

    // Melodic character by profile wave
    let lead = 0;
    if (profile.wave === 'lounge') {
      const chordEnv = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / profile.durationSec);
      lead =
        profile.notesHz.reduce(
          (acc, f, idx) => acc + Math.sin(2 * Math.PI * f * t) * (0.22 - idx * 0.03),
          0
        ) * chordEnv * 0.35;
    } else if (profile.wave === 'phonk') {
      const cowbellEnv = Math.exp(-localStepT * 11);
      lead =
        (Math.sin(2 * Math.PI * noteHz * 1.5 * t) * 0.55 +
          Math.sin(2 * Math.PI * noteHz * 2.25 * t) * 0.35) *
        cowbellEnv *
        0.22;
    } else if (profile.wave === 'desert') {
      const oudEnv = Math.exp(-localStepT * 5.8);
      lead =
        (Math.sin(2 * Math.PI * noteHz * t) * 0.6 +
          Math.sin(4 * Math.PI * noteHz * t) * 0.28 +
          Math.sin(6 * Math.PI * noteHz * t) * 0.12) *
        oudEnv *
        0.24;
    } else if (profile.wave === 'pluck') {
      const pluckEnv = Math.exp(-localStepT * 8.5);
      lead =
        (Math.sin(2 * Math.PI * noteHz * t) * 0.6 +
          Math.sin(2 * Math.PI * noteHz * 2 * t) * 0.3) *
        pluckEnv *
        0.24;
    } else {
      const padEnv = Math.exp(-localStepT * 4.5);
      lead =
        (Math.sin(2 * Math.PI * noteHz * t) * 0.55 +
          Math.sin(2 * Math.PI * noteHz * 1.5 * t) * 0.25) *
        padEnv *
        0.24;
    }

    // Seamless loop fade at edges (25ms)
    const edgeSamples = Math.floor(sampleRate * 0.025);
    let edgeGain = 1;
    if (i < edgeSamples) edgeGain = i / edgeSamples;
    else if (i > totalSamples - edgeSamples) edgeGain = (totalSamples - i) / edgeSamples;

    out[i] = Math.max(-0.92, Math.min(0.92, (kick + bass + lead) * edgeGain));
  }

  const url = encodeFloat32ToWavBlobUrl(out, sampleRate);
  libraryAudioBlobCache.set(profile.id, url);
  return url;
};

/**
 * Resolves a real playable WAV Blob URL for a built-in library track (only when requested for an explicit track ID or exact matching title).
 */
export const resolveLibraryTrackAudioUrl = (
  trackId?: string,
  title?: string
): string | undefined => {
  if (trackId) {
    const byId = TRACK_AUDIO_PROFILES.find((p) => p.id === trackId);
    if (byId) return renderLibraryTrackWavUrl(byId);
  }
  if (title) {
    const clean = title.trim();
    const byTitle = TRACK_AUDIO_PROFILES.find((p) => p.titles.includes(clean));
    if (byTitle) return renderLibraryTrackWavUrl(byTitle);
  }
  return undefined;
};

export const fileToPlayableAudioUrl = (file: File): Promise<string> => {
  if (file.size <= 4 * 1024 * 1024) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
          resolve(reader.result);
        } else {
          resolve(URL.createObjectURL(file));
        }
      };
      reader.onerror = () => resolve(URL.createObjectURL(file));
      reader.readAsDataURL(file);
    });
  }
  return Promise.resolve(URL.createObjectURL(file));
};

export const cloneAudioEngineering = (
  eng?: StudioAudioEngineering
): StudioAudioEngineering | undefined => {
  if (!eng) return undefined;
  return {
    ...eng,
    audioLayers: (eng.audioLayers || []).map((layer) => ({ ...layer })),
    voiceoverTracks: (eng.voiceoverTracks || []).map((vo) => ({ ...vo })),
  };
};

export interface ResolvedAudioLayer extends AudioLayerTrack {
  resolvedAudioUrl: string;
}

export interface VideoAudioMixSummary {
  isVideoMedia: boolean;
  isOriginalMuted: boolean;
  originalVolume: number; // 0..1
  addedMasterVolume: number; // 0..1.5
  aiIsolationMode: 'off' | 'engine_boost' | 'vocal_clean';
  resolvedLayers: ResolvedAudioLayer[];
  resolvedVoiceovers: VoiceoverTrackItem[];
  hasPlayableEmbeddedAudio: boolean;
  hasPlayableAddedAudio: boolean;
  hasAnySound: boolean;
}

export const computeVideoAudioMix = (video: VideoPost): VideoAudioMixSummary => {
  const isVideoMedia = isVideoMediaUrl(video.mediaUrl, video.mediaType);
  const eng = video.audioEngineering;
  const rawOriginalVol = eng?.originalVolume ?? video.originalVolume ?? 100;
  const isOriginalMuted = Boolean(eng?.originalMuted) || rawOriginalVol <= 0;
  const originalVolume = isOriginalMuted
    ? 0
    : Math.min(1, Math.max(0, rawOriginalVol / 100));
  const addedMasterVolume = Math.min(
    1.5,
    Math.max(0, (eng?.addedAudioVolume ?? video.addedAudioVolume ?? 100) / 100)
  );
  const aiIsolationMode = eng?.aiIsolationMode || 'off';

  const resolvedLayers: ResolvedAudioLayer[] = (eng?.audioLayers || [])
    .filter((l) => !l.muted && l.volume > 0)
    .map((l) => {
      const url = l.audioUrl || resolveLibraryTrackAudioUrl(undefined, l.title);
      return url ? { ...l, resolvedAudioUrl: url } : null;
    })
    .filter((item): item is ResolvedAudioLayer => Boolean(item));

  const resolvedVoiceovers = (eng?.voiceoverTracks || []).filter((vo) =>
    Boolean(vo.audioUrl)
  );

  const hasPlayableEmbeddedAudio = isVideoMedia && !isOriginalMuted;
  const hasPlayableAddedAudio =
    resolvedLayers.length > 0 || resolvedVoiceovers.length > 0;

  return {
    isVideoMedia,
    isOriginalMuted,
    originalVolume,
    addedMasterVolume,
    aiIsolationMode,
    resolvedLayers,
    resolvedVoiceovers,
    hasPlayableEmbeddedAudio,
    hasPlayableAddedAudio,
    hasAnySound: hasPlayableEmbeddedAudio || hasPlayableAddedAudio,
  };
};

export const resolvePublishedMusicTitle = (
  currentTitle: string,
  eng?: StudioAudioEngineering,
  isVideoMedia = false
): string => {
  const activeLayer = (eng?.audioLayers || []).find((l) => !l.muted && l.volume > 0);
  const hasVoiceover = (eng?.voiceoverTracks || []).length > 0;
  if (activeLayer) {
    if (isVideoMedia && !eng?.originalMuted && (eng?.originalVolume ?? 100) > 0) {
      return `الصوت الأصلي + ${activeLayer.title}`;
    }
    return activeLayer.title;
  }
  if (hasVoiceover) {
    return isVideoMedia && !eng?.originalMuted
      ? 'الصوت الأصلي + تعليق صوتي'
      : 'تعليق صوتي مخصص';
  }
  if (isVideoMedia) {
    if (eng?.originalMuted || (eng?.originalVolume ?? 100) <= 0) {
      return 'بدون صوت (تم كتم الصوت الأصلي)';
    }
    if (
      !currentTitle ||
      currentTitle === 'Sari X VIP - High Performance Turbo' ||
      currentTitle === ORIGINAL_AUDIO_DEFAULT_TITLE
    ) {
      return ORIGINAL_AUDIO_DEFAULT_TITLE;
    }
    return currentTitle;
  }
  return currentTitle || ORIGINAL_AUDIO_DEFAULT_TITLE;
};
