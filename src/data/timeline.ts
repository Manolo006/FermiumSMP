import type { TimelineEventItem } from '../types';
import { getWorldAgeDays } from './statistics';

const DAY_MS = 1000 * 60 * 60 * 24;
// Anchored to match getWorldAgeDays() 22:30 rollover (Day 30 = Nov 12/13 -> Day 49 = Dec 2)
const SERVER_DAY0_UTC_MS = Date.UTC(2026, 9, 14, 12, 0, 0);

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/**
 * Converts a server world day index into an ISO calendar date (`YYYY-MM-DD`).
 */
export function serverDayToDateIso(day: number): string {
  const safeDay = Math.max(0, Math.min(100000, Math.round(Number(day) || 0)));
  const d = new Date(SERVER_DAY0_UTC_MS + safeDay * DAY_MS);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/**
 * Converts an ISO calendar date (`YYYY-MM-DD`) back into a non-negative server world day index.
 */
export function dateIsoToServerDay(dateIso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!match) return getWorldAgeDays();
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const targetMs = Date.UTC(y, m, d, 12, 0, 0);
  if (!Number.isFinite(targetMs)) return getWorldAgeDays();
  return Math.max(0, Math.round((targetMs - SERVER_DAY0_UTC_MS) / DAY_MS));
}

/**
 * Returns the live current server day & real calendar date of today.
 */
export function getCurrentServerDayAndDate(): { day: number; dateIso: string } {
  return {
    day: getWorldAgeDays(),
    dateIso: getLocalTodayIso(),
  };
}

/**
 * Formats an ISO date (`YYYY-MM-DD`) cleanly for IT/EN display.
 */
export function formatTimelineDate(dateIso: string, isIt: boolean): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateIso || '').trim());
  if (!match) return dateIso || '—';
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const dateObj = new Date(Date.UTC(y, m, d, 12, 0, 0));
  return dateObj.toLocaleDateString(isIt ? 'it-IT' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function sortTimelineEvents(list: TimelineEventItem[]): TimelineEventItem[] {
  return [...list].sort(
    (a, b) =>
      a.day - b.day ||
      Number(b.isMajor) - Number(a.isMajor) ||
      a.id.localeCompare(b.id)
  );
}

/**
 * Starts empty so only real staff-uploaded milestones appear on the timeline.
 */
export const defaultTimelineEvents: TimelineEventItem[] = [];
