export const SARI_FOUNDER_AVATAR = '/assets/aistudio/1795362299344_f7d49d07.jpg';
export const LEGACY_DRIVER_AVATAR = '/src/assets/images/sari_avatar_driver_1794172520104.jpg';

const NEUTRAL_AVATAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <defs>
    <linearGradient id="sariRing" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#22d3ee"/>
      <stop offset="50%" stop-color="#0ea5e9"/>
      <stop offset="100%" stop-color="#fbbf24"/>
    </linearGradient>
    <radialGradient id="sariBg" cx="50%" cy="35%" r="70%">
      <stop offset="0%" stop-color="#172033"/>
      <stop offset="100%" stop-color="#090b10"/>
    </radialGradient>
  </defs>
  <rect width="128" height="128" rx="64" fill="url(#sariBg)"/>
  <circle cx="64" cy="64" r="60" stroke="url(#sariRing)" stroke-width="2.5" stroke-opacity="0.75"/>
  <circle cx="64" cy="48" r="19" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
  <path d="M29 102c5-18 19-28 35-28s30 10 35 28" fill="#1e293b" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
  <path d="M97 22l4 5-4 5-4-5z" fill="#fbbf24" fill-opacity="0.9"/>
</svg>`;

export const SARI_NEUTRAL_AVATAR = `data:image/svg+xml;utf8,${encodeURIComponent(NEUTRAL_AVATAR_SVG)}`;

export interface AvatarIdentityLike {
  name?: string;
  handle?: string;
  email?: string;
  avatar?: string;
}

/**
 * Checks whether the profile belongs strictly to the founder/owner account
 * so the founder's personal portrait is never imposed on other users.
 */
export function isFounderAccount(profile?: AvatarIdentityLike | null): boolean {
  if (!profile) return false;
  const isFounderEmail = profile.email === 'bdalkrymsary165@gmail.com';
  const isFounderIdentity =
    profile.handle === 'SariX_User' ||
    profile.handle === 'Sari_Official' ||
    Boolean(profile.name?.includes('ساري العتيبي'));
  return isFounderEmail && isFounderIdentity;
}

export function resolveUserAvatar(profile?: AvatarIdentityLike | null): string {
  if (!profile) return SARI_NEUTRAL_AVATAR;
  const raw = profile.avatar?.trim();
  if (isFounderAccount(profile)) {
    if (!raw || raw === LEGACY_DRIVER_AVATAR) {
      return SARI_FOUNDER_AVATAR;
    }
    return raw;
  }
  if (!raw || raw === LEGACY_DRIVER_AVATAR || raw === SARI_FOUNDER_AVATAR) {
    return SARI_NEUTRAL_AVATAR;
  }
  return raw;
}
