/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

interface SariPushPayload {
  id?: string;
  title?: string;
  body?: string;
  icon?: string;
  badge?: string;
  tag?: string;
  url?: string;
  videoId?: string;
  interactionType?: 'like' | 'comment';
  actorName?: string;
  actorHandle?: string;
  commentText?: string;
  createdAt?: number;
}

self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Preserve Google Fonts runtime caching
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

function parsePushPayload(event: PushEvent): SariPushPayload {
  if (!event.data) {
    return {
      title: 'ساري X | إشعار تفاعل جديد',
      body: 'لديك تفاعل جديد على أحد مقاطع الفيديو الخاصة بك.',
    };
  }
  try {
    return event.data.json() as SariPushPayload;
  } catch {
    return {
      title: 'ساري X | إشعار تفاعل جديد',
      body: event.data.text(),
    };
  }
}

async function displaySariNotification(payload: SariPushPayload): Promise<void> {
  const title = payload.title || 'ساري X';
  const targetUrl = payload.videoId
    ? `/?videoId=${encodeURIComponent(payload.videoId)}${
        payload.interactionType ? `&action=${encodeURIComponent(payload.interactionType)}` : ''
      }`
    : payload.url || '/';

  try {
    await self.registration.showNotification(title, {
      body: payload.body || 'تفاعل جديد على فيديوك في ساري X',
      icon: payload.icon || '/assets/sari-x-icon-192.png?v=3',
      badge: payload.badge || '/favicon-32x32.png?v=3',
      tag: payload.tag || `sari-x-${payload.interactionType || 'event'}-${payload.videoId || Date.now()}`,
      dir: 'rtl',
      lang: 'ar',
      renotify: true,
      data: {
        url: targetUrl,
        videoId: payload.videoId,
        interactionType: payload.interactionType,
        actorName: payload.actorName,
        actorHandle: payload.actorHandle,
        commentText: payload.commentText,
      },
    } as NotificationOptions);
  } catch {
    // Ignore notification permission errors in Service Worker
  }

  const windowClients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });
  windowClients.forEach((client) => {
    client.postMessage({
      type: 'SARI_PUSH_RECEIVED',
      payload,
    });
  });
}

self.addEventListener('push', (event: PushEvent) => {
  const payload = parsePushPayload(event);
  event.waitUntil(displaySariNotification(payload));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const data = (event.notification.data || {}) as {
    url?: string;
    videoId?: string;
    interactionType?: 'like' | 'comment';
  };
  const targetUrl = data.url || '/';

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'SARI_PUSH_NOTIFICATION_CLICK',
            videoId: data.videoId,
            interactionType: data.interactionType,
          });
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (!event.data || typeof event.data !== 'object') return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data.type === 'SARI_SHOW_SW_NOTIFICATION' && event.data.payload) {
    event.waitUntil(displaySariNotification(event.data.payload as SariPushPayload));
  }
});
