// Small display helpers shared by chat screens.

/** "2 min", "1 hr", "Yesterday", "12 Nov" (frame 18). */
export function timeAgo(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const mins = Math.floor((now.getTime() - d.getTime()) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return `${hrs} hr`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Day separator in a chat: "Today", "Yesterday" or "12 Nov". */
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** "0:24" */
export function clockMs(ms: number | null | undefined): string {
  const s = Math.round((ms ?? 0) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const LEVEL_NAMES = ['Stranger', 'Acquaintance', 'Friend', 'Close friend', 'Best Friend'] as const;
export const levelName = (level: number) => LEVEL_NAMES[Math.max(1, Math.min(5, level)) - 1];
