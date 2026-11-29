import { Capacitor } from '@capacitor/core';

export const DEFAULT_LIVE_BACKEND_URL =
  'https://ais-pre-rff6aq6cleszkycmws2sgq-457090397147.europe-west2.run.app';

function isUnusablePublicHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'sari-x.com' ||
      host === 'www.sari-x.com' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0'
    );
  } catch {
    return true;
  }
}

export function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const isNative = typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();

  if (
    !isNative &&
    typeof window !== 'undefined' &&
    window.location.protocol.startsWith('http') &&
    !isUnusablePublicHost(window.location.origin)
  ) {
    // Web preview & deployed Cloud Run web app talk directly to same-origin /api/*
    return '';
  }

  if (configured && !isUnusablePublicHost(configured)) {
    return configured;
  }

  return DEFAULT_LIVE_BACKEND_URL;
}

export function resolvePublicAppUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured && !isUnusablePublicHost(configured)) {
    return configured;
  }

  const isNative = typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  if (
    !isNative &&
    typeof window !== 'undefined' &&
    window.location.protocol.startsWith('http') &&
    !isUnusablePublicHost(window.location.origin)
  ) {
    return window.location.origin.replace(/\/+$/, '');
  }

  return DEFAULT_LIVE_BACKEND_URL;
}

export function resolveSafeProfileWebsiteUrl(rawWebsite?: string): string {
  const trimmed = (rawWebsite || '').trim();
  if (!trimmed) return '';
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (isUnusablePublicHost(withProto)) {
    return resolvePublicAppUrl();
  }
  return withProto;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = resolveApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}
