/**
 * A small log of what the player did on this device (play, pause, stalls, errors, reloads, what the
 * lock screen was told), kept in localStorage only and never sent anywhere. Admin › Plays shows it,
 * so a stop or a wrong title on the lock screen / CarPlay can be traced after the fact.
 */
const KEY = 'tmw.playerlog';
const MAX = 300;

export type LogLine = [at: string, event: string, detail: string];

export function plog(event: string, detail = '') {
  try {
    const lines: LogLine[] = JSON.parse(localStorage.getItem(KEY) || '[]');
    lines.push([new Date().toISOString(), event, detail]);
    localStorage.setItem(KEY, JSON.stringify(lines.slice(-MAX)));
  } catch {
    /* storage full or blocked: no log */
  }
}

export const readLog = (): LogLine[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};
export const clearLog = () => localStorage.removeItem(KEY);

/** mm:ss (or h:mm:ss) for a log line */
export const clock = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};
