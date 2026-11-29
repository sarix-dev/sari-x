import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { VideoPost } from '../types.ts';
import { apiUrl } from '../config/apiConfig.ts';

export const WEB_PUSH_ENABLED_STORAGE_KEY = 'sari_x_web_push_enabled_v1';
export const WEB_PUSH_PREF_UPDATED_EVENT = 'sari_x_web_push_pref_updated';
export const SARI_LIVE_NOTIFICATION_EVENT = 'sari_x_live_notification_received';

export interface SariPushPayload {
  id?: string;
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  url?: string;
  videoId?: string;
  interactionType: 'like' | 'comment';
  actorName: string;
  actorHandle: string;
  commentText?: string;
  createdAt: number;
}

export interface WebPushPrefsSnapshot {
  muted: boolean;
  likes: boolean;
  comments: boolean;
}

export interface SubscribeWebPushResult {
  ok: boolean;
  subscribed: boolean;
  swFallbackOnly: boolean;
  permission: NotificationPermission | 'unsupported';
  message: string;
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'Notification' in window
  );
}

export function getNotificationPermissionStatus(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function readWebPushEnabledPreference(): boolean {
  try {
    return localStorage.getItem(WEB_PUSH_ENABLED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setWebPushEnabledPreference(enabled: boolean): void {
  try {
    localStorage.setItem(WEB_PUSH_ENABLED_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WEB_PUSH_PREF_UPDATED_EVENT, { detail: enabled }));
  }
}

export function readNotificationPrefsFromSettings(): WebPushPrefsSnapshot {
  try {
    const raw = localStorage.getItem('sari_x_settings_prefs_v1');
    if (!raw) {
      return { muted: false, likes: true, comments: true };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      muted: Boolean(parsed.isMuteNotificationsActive),
      likes: parsed.notifLikes !== false,
      comments: parsed.notifComments !== false,
    };
  } catch {
    return { muted: false, likes: true, comments: true };
  }
}

export function registerSariServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (swRegistrationPromise) {
    return swRegistrationPromise;
  }

  swRegistrationPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (reg: ServiceWorkerRegistration | null) => {
      if (!settled) {
        settled = true;
        resolve(reg);
      }
    };

    try {
      const updateSW = registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            finish(registration);
          }
        },
        onNeedRefresh() {
          updateSW(true).catch(() => {});
        },
        onRegisterError() {
          finish(null);
        },
      });

      navigator.serviceWorker.ready
        .then((reg) => finish(reg))
        .catch(() => finish(null));

      window.setTimeout(() => finish(null), 4000);
    } catch {
      finish(null);
    }
  });

  return swRegistrationPromise;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await registerSariServiceWorker();
    if (!reg || !('pushManager' in reg)) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function syncWebPushSubscriptionPrefs(
  userHandle: string,
  prefs?: WebPushPrefsSnapshot
): Promise<void> {
  try {
    const sub = await getActivePushSubscription();
    if (!sub) return;
    await fetch(apiUrl('/api/push/subscribe'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        userHandle,
        prefs: prefs || readNotificationPrefsFromSettings(),
      }),
    });
  } catch {
    // Non-fatal background sync
  }
}

export async function subscribeToWebPush(userHandle = 'SariX_User'): Promise<SubscribeWebPushResult> {
  if (!isWebPushSupported()) {
    return {
      ok: false,
      subscribed: false,
      swFallbackOnly: false,
      permission: 'unsupported',
      message: 'المتصفح الحالي لا يدعم إشعارات الويب عبر Service Worker.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = getNotificationPermissionStatus() === 'granted' ? 'granted' : 'denied';
    }
  }

  if (permission !== 'granted') {
    setWebPushEnabledPreference(false);
    return {
      ok: false,
      subscribed: false,
      swFallbackOnly: false,
      permission,
      message:
        permission === 'denied'
          ? 'تم رفض إذن الإشعارات في المتصفح — يمكنك السماح بها من إعدادات الموقع.'
          : 'لم يتم منح إذن الإشعارات بعد.',
    };
  }

  const reg = await registerSariServiceWorker();
  if (!reg) {
    setWebPushEnabledPreference(false);
    return {
      ok: false,
      subscribed: false,
      swFallbackOnly: false,
      permission,
      message: 'تعذر جاهزية مشغّل التطبيق (Service Worker) في هذه النافذة.',
    };
  }

  const prefs = readNotificationPrefsFromSettings();
  let subscribed = false;
  let swFallbackOnly = false;

  if ('pushManager' in reg) {
    try {
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const keyRes = await fetch(apiUrl('/api/push/vapid-public-key'));
        if (keyRes.ok) {
          const { publicKey } = (await keyRes.json()) as { publicKey?: string };
          if (publicKey) {
            sub = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(publicKey),
            });
          }
        }
      }
      if (sub) {
        const res = await fetch(apiUrl('/api/push/subscribe'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscription: sub.toJSON(),
            userHandle,
            prefs,
          }),
        });
        subscribed = res.ok;
      }
    } catch {
      // Sandboxed preview / browsers without remote push endpoint still support SW registration.showNotification
      swFallbackOnly = true;
    }
  } else {
    swFallbackOnly = true;
  }

  setWebPushEnabledPreference(true);
  return {
    ok: true,
    subscribed,
    swFallbackOnly: !subscribed || swFallbackOnly,
    permission,
    message: subscribed
      ? 'تم تفعيل إشعارات الويب عبر PWA Service Worker بنجاح ✓'
      : 'تم تفعيل الإشعارات المحلية عبر PWA Service Worker ✓',
  };
}

export async function unsubscribeFromWebPush(): Promise<void> {
  setWebPushEnabledPreference(false);
  try {
    const sub = await getActivePushSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => {});
      await fetch(apiUrl('/api/push/unsubscribe'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
  } catch {
    // Ignore unsubscribe errors
  }
}

export function emitInAppLiveNotification(payload: SariPushPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<SariPushPayload>(SARI_LIVE_NOTIFICATION_EVENT, { detail: payload })
  );
}

export async function dispatchVideoInteractionPush(params: {
  type: 'like' | 'comment';
  video: VideoPost;
  actorName: string;
  actorHandle: string;
  commentText?: string;
  bypassEnabledCheck?: boolean;
}): Promise<{ ok: boolean; payload?: SariPushPayload; deliveredViaPush?: boolean }> {
  const settingsPrefs = readNotificationPrefsFromSettings();
  if (settingsPrefs.muted) return { ok: false };
  if (params.type === 'like' && !settingsPrefs.likes) return { ok: false };
  if (params.type === 'comment' && !settingsPrefs.comments) return { ok: false };

  const isEnabled = params.bypassEnabledCheck || readWebPushEnabledPreference();
  const videoTitle = params.video.postTitle || params.video.carSpecs?.model || 'مقطع على ساري X';
  const cleanComment = (params.commentText || '').trim().slice(0, 90);

  let payload: SariPushPayload = {
    id: `push-${params.type}-${Date.now()}`,
    title:
      params.type === 'like'
        ? 'إعجاب جديد على فيديوك ❤️'
        : 'تعليق جديد على فيديوك 💬',
    body:
      params.type === 'like'
        ? `أعجب ${params.actorName} (@${params.actorHandle}) بفيديوك «${videoTitle}»`
        : cleanComment
        ? `علّق ${params.actorName} على «${videoTitle}»: ${cleanComment}`
        : `أضاف ${params.actorName} (@${params.actorHandle}) تعليقاً على «${videoTitle}»`,
    icon: '/pwa-192x192.png',
    badge: '/favicon-32x32.png',
    tag: `sari-x-${params.type}-${params.video.id}`,
    url: `/?videoId=${encodeURIComponent(params.video.id)}&action=${params.type}`,
    videoId: params.video.id,
    interactionType: params.type,
    actorName: params.actorName,
    actorHandle: params.actorHandle,
    commentText: cleanComment,
    createdAt: Date.now(),
  };

  emitInAppLiveNotification(payload);

  if (!isEnabled) {
    return { ok: false, payload };
  }

  let sentCount = 0;
  try {
    const res = await fetch(apiUrl('/api/push/notify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: params.type,
        videoId: params.video.id,
        videoTitle,
        actorName: params.actorName,
        actorHandle: params.actorHandle,
        ownerHandle: params.video.creator.handle,
        commentText: cleanComment,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        sentCount?: number;
        payload?: SariPushPayload;
      };
      sentCount = data.sentCount || 0;
      if (data.payload) {
        payload = data.payload;
      }
    }
  } catch {
    // Fallback to SW notification if API offline
  }

  // When running in dev/iframe where remote PushService isn't reachable, trigger via active PWA Service Worker directly
  if (sentCount === 0 && isWebPushSupported() && Notification.permission === 'granted') {
    const reg = await registerSariServiceWorker();
    const targetSw = reg?.active || navigator.serviceWorker.controller;
    if (targetSw) {
      targetSw.postMessage({
        type: 'SARI_SHOW_SW_NOTIFICATION',
        payload,
      });
    } else if (reg) {
      await reg.showNotification(payload.title, {
        body: payload.body,
        icon: payload.icon,
        badge: payload.badge,
        tag: payload.tag,
        dir: 'rtl',
        lang: 'ar',
        data: {
          url: payload.url,
          videoId: payload.videoId,
          interactionType: payload.interactionType,
        },
      }).catch(() => {});
    }
  }

  return { ok: true, payload, deliveredViaPush: sentCount > 0 };
}

export function useWebPushStatus(userHandle?: string) {
  const [enabled, setEnabled] = useState<boolean>(() => readWebPushEnabledPreference());
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionStatus()
  );
  const [hasPushSubscription, setHasPushSubscription] = useState(false);

  useEffect(() => {
    const refresh = async () => {
      setEnabled(readWebPushEnabledPreference());
      setPermission(getNotificationPermissionStatus());
      const sub = await getActivePushSubscription();
      setHasPushSubscription(Boolean(sub));
    };

    refresh();
    window.addEventListener(WEB_PUSH_PREF_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(WEB_PUSH_PREF_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [userHandle]);

  return {
    supported: isWebPushSupported(),
    enabled,
    permission,
    hasPushSubscription,
  };
}
