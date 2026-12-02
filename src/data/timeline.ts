import type { TimelineCategory, TimelineEventItem } from '../types';
import { getWorldAgeDays } from './statistics';
import shot1 from '../assets/images/1.png';
import shot2 from '../assets/images/2.png';
import shot3 from '../assets/images/3.png';
import shot4 from '../assets/images/4.png';
import shot5 from '../assets/images/5.png';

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

export const TIMELINE_CATEGORY_META: Record<
  TimelineCategory,
  {
    labelIt: string;
    labelEn: string;
    pillClass: string;
    accentText: string;
    dotBg: string;
  }
> = {
  launch: {
    labelIt: 'Apertura Mondo',
    labelEn: 'Server Launch',
    pillClass: 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300',
    accentText: 'text-emerald-300',
    dotBg: 'bg-emerald-400',
  },
  version: {
    labelIt: 'Cambio Versione',
    labelEn: 'Version Update',
    pillClass: 'bg-amber-400/15 border-amber-300/50 text-amber-300',
    accentText: 'text-amber-300',
    dotBg: 'bg-amber-300',
  },
  milestone: {
    labelIt: 'Milestone',
    labelEn: 'Milestone',
    pillClass: 'bg-accent-cyan/15 border-accent-cyan/45 text-accent-cyan',
    accentText: 'text-accent-cyan',
    dotBg: 'bg-accent-cyan',
  },
  perimeter: {
    labelIt: 'Perimetro',
    labelEn: 'Perimeter',
    pillClass: 'bg-sky-400/15 border-sky-400/45 text-sky-300',
    accentText: 'text-sky-300',
    dotBg: 'bg-sky-400',
  },
  farm: {
    labelIt: 'Farm Tecnica',
    labelEn: 'Technical Farm',
    pillClass: 'bg-purple-400/15 border-purple-400/45 text-purple-300',
    accentText: 'text-purple-300',
    dotBg: 'bg-purple-400',
  },
  build: {
    labelIt: 'Costruzione',
    labelEn: 'Build',
    pillClass: 'bg-teal-400/15 border-teal-400/45 text-teal-300',
    accentText: 'text-teal-300',
    dotBg: 'bg-teal-300',
  },
};

export const defaultTimelineEvents: TimelineEventItem[] = [
  {
    id: 'tl-day-0-launch',
    day: 0,
    dateIso: serverDayToDateIso(0),
    title: 'Inizio Server Fermium SMP',
    titleEn: 'Fermium SMP Server Launch',
    subtitle: 'Apertura ufficiale del mondo survival tecnico',
    subtitleEn: 'Official opening of the technical survival world',
    category: 'launch',
    isMajor: true,
    versionTag: '26.2',
    imageUrl: shot5,
  },
  {
    id: 'tl-day-5-perimeter-1',
    day: 5,
    dateIso: serverDayToDateIso(5),
    title: 'Inizio 1° Perimetro',
    titleEn: '1st Perimeter Started',
    subtitle: 'Avvio scavo e preparazione trench per il primo perimetro',
    subtitleEn: 'Started trenches and excavation for the first server perimeter',
    category: 'perimeter',
    isMajor: true,
    imageUrl: shot1,
  },
  {
    id: 'tl-day-15-1m-blocks',
    day: 15,
    dateIso: serverDayToDateIso(15),
    title: '1M Blocchi Scavati',
    titleEn: '1M Blocks Mined',
    subtitle: 'Primo milione di blocchi rimossi complessivamente dal roster',
    subtitleEn: 'First million blocks collectively mined across the roster',
    category: 'milestone',
    isMajor: true,
    imageUrl: shot2,
  },
  {
    id: 'tl-day-20-perimeter-2',
    day: 20,
    dateIso: serverDayToDateIso(20),
    title: '2° Perimetro',
    titleEn: '2nd Perimeter',
    subtitle: 'Completamento secondo scavo fino alla bedrock',
    subtitleEn: 'Second large-scale excavation cleared down to bedrock',
    category: 'perimeter',
    isMajor: false,
    imageUrl: shot5,
  },
  {
    id: 'tl-day-30-perimeter-3',
    day: 30,
    dateIso: serverDayToDateIso(30),
    title: '3° Perimetro',
    titleEn: '3rd Perimeter',
    subtitle: 'Terzo perimetro operativo per infrastrutture e farm',
    subtitleEn: 'Third perimeter operational for high-output farms',
    category: 'perimeter',
    isMajor: false,
    imageUrl: shot1,
  },
  {
    id: 'tl-day-40-witch-hut',
    day: 40,
    dateIso: serverDayToDateIso(40),
    title: 'Witch Hut Farm',
    titleEn: 'Witch Hut Farm',
    subtitle: 'Farm di streghe ad alta efficienza per redstone e glowstone',
    subtitleEn: 'High-efficiency witch farm for redstone, glowstone and gunpowder',
    category: 'farm',
    isMajor: false,
    imageUrl: shot4,
  },
  {
    id: 'tl-day-45-iron-farm',
    day: 45,
    dateIso: serverDayToDateIso(45),
    title: 'Iron Farm',
    titleEn: 'Iron Farm',
    subtitle: 'Impianto multi-cella per produzione continua di ferro',
    subtitleEn: 'Multi-cell villager pod array for continuous iron production',
    category: 'farm',
    isMajor: false,
    imageUrl: shot3,
  },
  {
    id: 'tl-day-46-witch-hut-void',
    day: 46,
    dateIso: serverDayToDateIso(46),
    title: 'Witch Hut Void',
    titleEn: 'Witch Hut Void',
    subtitle: 'Perimetro void dedicato alla Witch Hut per massimizzare i rate',
    subtitleEn: 'Void perimeter around the witch hut for peak spawning rates',
    category: 'perimeter',
    isMajor: false,
    imageUrl: shot4,
  },
  {
    id: 'tl-day-49-version-26-3',
    day: 49,
    dateIso: serverDayToDateIso(49),
    title: 'Update Versione 26.3',
    titleEn: 'Server Upgrade to 26.3',
    subtitle: 'Passaggio del server a Minecraft 26.3',
    subtitleEn: 'Full server migration to Minecraft Java Edition 26.3',
    category: 'version',
    isMajor: true,
    versionTag: '26.3',
    imageUrl: shot2,
  },
];
