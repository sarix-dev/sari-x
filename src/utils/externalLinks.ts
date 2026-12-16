import { Capacitor } from '@capacitor/core';

export const PRIVACY_POLICY_URL = 'https://sarix-dev.github.io/sari-x/privacy.html';
export const OPEN_PRIVACY_POLICY_EVENT = 'sari:open-privacy-policy';
export const DEFAULT_SUPPORT_PHONE_DISPLAY = '730344734';
export const DEFAULT_SUPPORT_PHONE_INTL = '967730344734';

/**
 * Normalizes local Yemeni/Gulf or international phone strings into WhatsApp E.164 digits (without '+').
 */
export function normalizeWhatsAppDigits(rawPhone?: string): string {
  const digits = (rawPhone || '').replace(/[^0-9]/g, '');
  if (!digits || digits === '7303447349') {
    return DEFAULT_SUPPORT_PHONE_INTL;
  }
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  if (digits.length === 9 && digits.startsWith('7')) {
    return `967${digits}`;
  }
  if (digits.length === 10 && digits.startsWith('07')) {
    return `967${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('05')) {
    return `966${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppWebUrl(rawPhone?: string, text?: string): string {
  const digits = normalizeWhatsAppDigits(rawPhone);
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${query}`;
}

export function buildWhatsAppNativeUrl(rawPhone?: string, text?: string): string {
  const digits = normalizeWhatsAppDigits(rawPhone);
  const query = text ? `&text=${encodeURIComponent(text)}` : '';
  return `whatsapp://send?phone=${digits}${query}`;
}

/**
 * Opens the in-app Privacy Policy & Disclaimer viewer so it works reliably
 * in Web, PWA standalone mode, and Android/iOS Capacitor WebViews.
 */
export function openPrivacyPolicy(url: string = PRIVACY_POLICY_URL): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(OPEN_PRIVACY_POLICY_EVENT, {
      detail: { url },
    })
  );
}

/**
 * Safely opens an external URL across both web browsers and Capacitor WebView
 * without triggering WebView ERR_UNKNOWN_URL_SCHEME crashes or dropped _blank popups.
 */
export function openExternalUrlSafe(url: string): void {
  if (typeof window === 'undefined' || !url) return;
  const isNative = typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();

  if (isNative) {
    // In Capacitor WebView, navigating via <a> without target="_blank" invokes
    // shouldOverrideUrlLoading -> opens external browser / WhatsApp / Telegram via Intent.
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return;
    } catch {
      window.location.href = url;
      return;
    }
  }

  try {
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) return;
  } catch {
    // Fallback to hidden anchor click
  }

  try {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } catch {
    window.location.assign(url);
  }
}

/**
 * Opens WhatsApp chat cleanly across Capacitor Android/iOS, PWA, and mobile/desktop browsers.
 * On native Capacitor, opens whatsapp:// directly via Android Intent (MainActivity falls back to wa.me if not installed).
 */
export function openWhatsAppChat(rawPhone?: string, text?: string): void {
  if (typeof window === 'undefined') return;
  const isNative = typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  const targetUrl = isNative
    ? buildWhatsAppNativeUrl(rawPhone, text)
    : buildWhatsAppWebUrl(rawPhone, text);
  openExternalUrlSafe(targetUrl);
}
