export interface SariSessionTimeSnapshot {
  appSeconds: number;
  watchSeconds: number;
  startedAt: number;
}

export const SARI_SESSION_TIME_STORAGE_KEY = 'sari_x_session_time_v1';
const SESSION_TIME_UPDATED_EVENT = 'sari:session-time-updated';

let inMemorySnapshot: SariSessionTimeSnapshot | null = null;
let ticksSincePersist = 0;

export function readSessionTimeSnapshot(): SariSessionTimeSnapshot {
  if (inMemorySnapshot) {
    return inMemorySnapshot;
  }
  try {
    const saved = localStorage.getItem(SARI_SESSION_TIME_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<SariSessionTimeSnapshot>;
      if (typeof parsed.appSeconds === 'number' && typeof parsed.watchSeconds === 'number') {
        inMemorySnapshot = {
          appSeconds: Math.max(0, Math.floor(parsed.appSeconds)),
          watchSeconds: Math.max(0, Math.floor(parsed.watchSeconds)),
          startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : Date.now(),
        };
        return inMemorySnapshot;
      }
    }
  } catch {
    // Ignore storage read error
  }
  inMemorySnapshot = { appSeconds: 0, watchSeconds: 0, startedAt: Date.now() };
  return inMemorySnapshot;
}

function persistSnapshot(snapshot: SariSessionTimeSnapshot): void {
  try {
    localStorage.setItem(SARI_SESSION_TIME_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota error
  }
}

export function incrementSessionTimeTick(isWatchingVideo: boolean): void {
  const prev = readSessionTimeSnapshot();
  const next: SariSessionTimeSnapshot = {
    appSeconds: prev.appSeconds + 1,
    watchSeconds: isWatchingVideo ? prev.watchSeconds + 1 : prev.watchSeconds,
    startedAt: prev.startedAt,
  };
  inMemorySnapshot = next;
  ticksSincePersist += 1;
  if (ticksSincePersist >= 5) {
    ticksSincePersist = 0;
    persistSnapshot(next);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_TIME_UPDATED_EVENT));
  }
}

export function flushSessionTimeSnapshot(): void {
  if (!inMemorySnapshot) return;
  persistSnapshot(inMemorySnapshot);
  ticksSincePersist = 0;
}

export function resetSessionTimeSnapshot(): SariSessionTimeSnapshot {
  const fresh: SariSessionTimeSnapshot = {
    appSeconds: 0,
    watchSeconds: 0,
    startedAt: Date.now(),
  };
  inMemorySnapshot = fresh;
  ticksSincePersist = 0;
  persistSnapshot(fresh);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_TIME_UPDATED_EVENT));
  }
  return fresh;
}

export function subscribeSessionTimeUpdates(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(SESSION_TIME_UPDATED_EVENT, listener);
  return () => window.removeEventListener(SESSION_TIME_UPDATED_EVENT, listener);
}
