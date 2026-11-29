import { useCallback, useEffect, useRef, useState } from 'react';
import { VoiceoverTrackItem } from '../types.ts';

export type MicPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported' | 'checking';

interface UseAudioRecorderOptions {
  onRecordingComplete?: (track: VoiceoverTrackItem) => void;
  onError?: (msg: string) => void;
}

const PICK_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

export const useAudioRecorder = ({ onRecordingComplete, onError }: UseAudioRecorderOptions = {}) => {
  const [permissionState, setPermissionState] = useState<MicPermissionState>('prompt');
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [waveformLevels, setWaveformLevels] = useState<number[]>(() => Array(28).fill(12));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPermissionModalOpen, setIsPermissionModalOpen] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const capturedPeaksRef = useRef<number[]>([]);
  const startTimeMsRef = useRef<number>(0);
  const timelineStartSecRef = useRef<number>(0);

  const checkMicPermission = useCallback(async (): Promise<MicPermissionState> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionState('unsupported');
      return 'unsupported';
    }
    try {
      setPermissionState('checking');
      if (navigator.permissions && navigator.permissions.query) {
        const res = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        const applyState = (state: PermissionState) => {
          const mapped: MicPermissionState =
            state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'prompt';
          setPermissionState(mapped);
          if (mapped === 'granted') {
            setErrorMessage(null);
            setIsPermissionModalOpen(false);
          }
          return mapped;
        };
        res.onchange = () => {
          applyState(res.state);
        };
        return applyState(res.state);
      }
      setPermissionState('prompt');
      return 'prompt';
    } catch {
      setPermissionState('prompt');
      return 'prompt';
    }
  }, []);

  useEffect(() => {
    checkMicPermission();
  }, [checkMicPermission]);

  const cleanupStreams = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupStreams();
    };
  }, [cleanupStreams]);

  const requestMicrophoneAccess = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = 'المتصفح الحالي لا يدعم الوصول للميكروفون المباشر';
      setPermissionState('unsupported');
      setErrorMessage(msg);
      onError?.(msg);
      return false;
    }

    try {
      const testStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      testStream.getTracks().forEach((t) => t.stop());
      setPermissionState('granted');
      setIsPermissionModalOpen(false);
      return true;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      let msg = 'تعذر الوصول إلى الميكروفون. يرجى التحقق من أذونات التسجيل.';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        setPermissionState('denied');
        setIsPermissionModalOpen(true);
        msg = 'تم رفض إذن الميكروفون (RECORD_AUDIO). افتح إعدادات المتصفح لتفعيل الإذن بضغطة زر.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        msg = 'لم يتم العثور على ميكروفون متصل بالجهاز.';
      } else if (name === 'NotReadableError') {
        msg = 'الميكروفون مستخدم حالياً من تطبيق آخر.';
      }
      setErrorMessage(msg);
      onError?.(msg);
      return false;
    }
  }, [onError]);

  const startRecording = useCallback(
    async (insertAtTimelineSec = 0) => {
      setErrorMessage(null);
      if (isRecording) return false;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const msg = 'المتصفح الحالي لا يدعم تسجيل الصوت المباشر';
        setPermissionState('unsupported');
        setErrorMessage(msg);
        onError?.(msg);
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        setPermissionState('granted');
        streamRef.current = stream;
        chunksRef.current = [];
        capturedPeaksRef.current = [];
        timelineStartSecRef.current = Math.max(0, insertAtTimelineSec);

        // Setup Web Audio API Analyser for real-time live waveform feedback
        const AudioContextClass =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioContextClass) {
          const ctx = new AudioContextClass();
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.72;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
        }

        // Choose supported MediaRecorder MIME type safely
        const supportedMime =
          typeof MediaRecorder !== 'undefined'
            ? PICK_MIME_TYPES.find((m) => MediaRecorder.isTypeSupported(m))
            : undefined;

        const recorder = supportedMime
          ? new MediaRecorder(stream, { mimeType: supportedMime })
          : new MediaRecorder(stream);

        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const mimeType = recorder.mimeType || supportedMime || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: mimeType });
          const audioUrl = URL.createObjectURL(blob);
          const measuredDur = Math.max(
            0.8,
            Math.round(((Date.now() - startTimeMsRef.current) / 1000) * 10) / 10
          );

          // Sample peaks down to 24 clean bars for timeline waveform display
          const rawPeaks = capturedPeaksRef.current;
          const sampledPeaks: number[] = [];
          const barCount = 24;
          if (rawPeaks.length > 0) {
            for (let i = 0; i < barCount; i++) {
              const idx = Math.min(rawPeaks.length - 1, Math.floor((i / barCount) * rawPeaks.length));
              sampledPeaks.push(Math.max(18, Math.min(100, rawPeaks[idx])));
            }
          } else {
            for (let i = 0; i < barCount; i++) {
              sampledPeaks.push(35 + ((i * 19) % 45));
            }
          }

          cleanupStreams();
          setIsRecording(false);
          setWaveformLevels(Array(28).fill(12));

          const newTrack: VoiceoverTrackItem = {
            id: `vo-${Date.now()}`,
            title: `تعليق صوتي مباشر (${measuredDur.toFixed(1)}ث)`,
            audioUrl,
            startSec: Number(timelineStartSecRef.current.toFixed(1)),
            durationSec: measuredDur,
            volume: 100,
            peaks: sampledPeaks,
          };
          onRecordingComplete?.(newTrack);
        };

        recorder.onerror = () => {
          const msg = 'حدث خطأ تقني أثناء تسجيل المقطع الصوتي';
          setErrorMessage(msg);
          onError?.(msg);
          cleanupStreams();
          setIsRecording(false);
        };

        startTimeMsRef.current = Date.now();
        setElapsedSec(0);
        setIsRecording(true);
        recorder.start(150);

        // Live 100ms timer
        timerRef.current = setInterval(() => {
          const sec = (Date.now() - startTimeMsRef.current) / 1000;
          setElapsedSec(Number(sec.toFixed(1)));
        }, 100);

        // Live Waveform animation loop from AnalyserNode
        const dataArray = analyserRef.current
          ? new Uint8Array(analyserRef.current.frequencyBinCount)
          : null;
        let frameTick = 0;

        const updateMeter = () => {
          if (analyserRef.current && dataArray) {
            analyserRef.current.getByteFrequencyData(dataArray);
            const bars = 28;
            const nextLevels: number[] = [];
            let sum = 0;
            for (let i = 0; i < bars; i++) {
              const binIdx = Math.min(dataArray.length - 1, Math.floor((i / bars) * (dataArray.length * 0.75)));
              const val = Math.max(10, Math.min(100, Math.round((dataArray[binIdx] / 255) * 100)));
              nextLevels.push(val);
              sum += val;
            }
            setWaveformLevels(nextLevels);
            frameTick++;
            if (frameTick % 4 === 0) {
              capturedPeaksRef.current.push(Math.round(sum / bars));
            }
          }
          rafRef.current = requestAnimationFrame(updateMeter);
        };
        rafRef.current = requestAnimationFrame(updateMeter);

        return true;
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        let msg = 'تعذر بدء التسجيل من الميكروفون.';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          setPermissionState('denied');
          setIsPermissionModalOpen(true);
          msg = 'يحتاج تطبيق ساري إكس إذن الميكروفون للتسجيل. فعّل الإذن من إعدادات المتصفح.';
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          msg = 'لا يوجد ميكروفون متصل بهذا الجهاز.';
        }
        setErrorMessage(msg);
        onError?.(msg);
        cleanupStreams();
        setIsRecording(false);
        return false;
      }
    },
    [cleanupStreams, isRecording, onError, onRecordingComplete]
  );

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupStreams();
        setIsRecording(false);
      }
    } else {
      cleanupStreams();
      setIsRecording(false);
    }
  }, [cleanupStreams]);

  const openPermissionModal = useCallback(() => setIsPermissionModalOpen(true), []);
  const closePermissionModal = useCallback(() => setIsPermissionModalOpen(false), []);

  return {
    permissionState,
    isRecording,
    elapsedSec,
    waveformLevels,
    errorMessage,
    isPermissionModalOpen,
    openPermissionModal,
    closePermissionModal,
    checkMicPermission,
    requestMicrophoneAccess,
    startRecording,
    stopRecording,
  };
};
