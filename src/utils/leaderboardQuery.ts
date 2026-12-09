import {
  buildFallbackStatsForName,
  computeMemberOverallRankings,
} from '../data/memberStats';
import type { Member, MemberStatBreakdownItem, MemberStats } from '../types';

export type LeaderboardMode = 'general' | 'mined_block' | 'placed_block' | 'killed_mob';

export type GeneralMetricKey =
  | 'overall'
  | 'playTimeHours'
  | 'blocksMined'
  | 'blocksPlaced'
  | 'mobKills'
  | 'distanceKm'
  | 'survival'
  | 'bedrockRemoved'
  | 'deaths'
  | 'carpetScore';

export interface RosterMemberEntry {
  member: Member;
  stats: MemberStats;
  overallScore: number;
  overallSharePct: number;
  overallRank: number;
  survivalRatio: number;
}

export interface OfficialRosterResolution {
  roster: RosterMemberEntry[];
  maxOverallScore: number;
  maxCarpetScore: number;
  maxBlocksMined: number;
  hasExtendedBreakdowns: boolean;
}

export interface GeneralMetricMeta {
  key: GeneralMetricKey;
  labelIt: string;
  labelEn: string;
  shortDescIt: string;
  shortDescEn: string;
  accentText: string;
  barGradient: string;
  badgeBg: string;
  allowSortFlip?: boolean;
  getValue: (entry: RosterMemberEntry) => number;
  formatValue: (val: number, isIt: boolean) => string;
}

export interface AssetCatalogEntry {
  id: string;
  label: string;
  totalCount: number;
  playerCount: number;
  leaderName: string;
  leaderCount: number;
}

export interface LeaderboardRankedRow {
  entry: RosterMemberEntry;
  rank: number;
  value: number;
  hasData: boolean;
  pctOfLeader: number;
  shareOfRosterPct: number;
  gapToLeader: number;
}

function normalizeUuid(uuid?: string): string {
  return uuid ? uuid.replace(/-/g, '').trim().toLowerCase() : '';
}

export function formatStatNumber(val: number, decimals = 0): string {
  return val.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export const GENERAL_METRICS: GeneralMetricMeta[] = [
  {
    key: 'overall',
    labelIt: 'Overall',
    labelEn: 'Overall',
    shortDescIt: 'Indice ponderato su 7 categorie (Scavo, Tempo, Piazzati, Mob, Distanza, Sopravvivenza, Bedrock)',
    shortDescEn: 'Weighted 7-metric score (Mining, Playtime, Placed, Mobs, Distance, Survival, Bedrock)',
    accentText: 'text-accent-cyan',
    barGradient: 'from-accent-cyan-deep via-accent-cyan to-accent-cyan-hover',
    badgeBg: 'bg-accent-cyan/15 border-accent-cyan/40 text-accent-cyan',
    getValue: (e) => e.overallScore,
    formatValue: (v) => `${formatStatNumber(v, 1)} pt`,
  },
  {
    key: 'playTimeHours',
    labelIt: 'Playtime',
    labelEn: 'Playtime',
    shortDescIt: 'Ore totali trascorse sul server',
    shortDescEn: 'Total hours spent on the server',
    accentText: 'text-sky-400',
    barGradient: 'from-sky-600 via-sky-400 to-cyan-300',
    badgeBg: 'bg-sky-400/15 border-sky-400/40 text-sky-300',
    getValue: (e) => e.stats.playTimeHours ?? 0,
    formatValue: (v) => `${formatStatNumber(v, 1)} h`,
  },
  {
    key: 'blocksMined',
    labelIt: 'Blocchi Rotti',
    labelEn: 'Blocks Mined',
    shortDescIt: 'Totale blocchi scavati e demoliti',
    shortDescEn: 'Total mined & broken blocks',
    accentText: 'text-cyan-300',
    barGradient: 'from-cyan-600 via-accent-cyan to-teal-300',
    badgeBg: 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300',
    getValue: (e) => e.stats.blocksMined ?? 0,
    formatValue: (v) => formatStatNumber(v),
  },
  {
    key: 'blocksPlaced',
    labelIt: 'Blocchi Piazzati',
    labelEn: 'Blocks Placed',
    shortDescIt: 'Blocchi posizionati in costruzioni e macchinari',
    shortDescEn: 'Blocks placed across builds and contraptions',
    accentText: 'text-amber-300',
    barGradient: 'from-amber-600 via-amber-400 to-yellow-300',
    badgeBg: 'bg-amber-400/15 border-amber-400/40 text-amber-300',
    getValue: (e) => e.stats.blocksPlaced ?? 0,
    formatValue: (v) => formatStatNumber(v),
  },
  {
    key: 'mobKills',
    labelIt: 'Mob Uccisi',
    labelEn: 'Mob Kills',
    shortDescIt: 'Uccisioni totali di mob ostili e neutrali',
    shortDescEn: 'Total hostile and passive mob kills',
    accentText: 'text-purple-400',
    barGradient: 'from-purple-600 via-purple-400 to-fuchsia-400',
    badgeBg: 'bg-purple-400/15 border-purple-400/40 text-purple-300',
    getValue: (e) => e.stats.mobKills ?? 0,
    formatValue: (v) => formatStatNumber(v),
  },
  {
    key: 'distanceKm',
    labelIt: 'Distanza',
    labelEn: 'Distance',
    shortDescIt: 'Chilometri percorsi a piedi, elytra, nuoto e barca',
    shortDescEn: 'Kilometers traveled on foot, elytra, swim and boat',
    accentText: 'text-teal-300',
    barGradient: 'from-teal-600 via-teal-400 to-emerald-300',
    badgeBg: 'bg-teal-400/15 border-teal-400/40 text-teal-300',
    getValue: (e) => e.stats.distanceKm ?? 0,
    formatValue: (v) => `${formatStatNumber(v, 1)} km`,
  },
  {
    key: 'survival',
    labelIt: 'Sopravvivenza',
    labelEn: 'Survival Ratio',
    shortDescIt: 'Ore di gioco diviso (Morti + 1)',
    shortDescEn: 'Playtime hours divided by (Deaths + 1)',
    accentText: 'text-emerald-300',
    barGradient: 'from-emerald-600 via-emerald-400 to-lime-300',
    badgeBg: 'bg-emerald-400/15 border-emerald-400/40 text-emerald-300',
    getValue: (e) => e.survivalRatio,
    formatValue: (v) => `${formatStatNumber(v, 1)} h/m`,
  },
  {
    key: 'bedrockRemoved',
    labelIt: 'Bedrock Rotta',
    labelEn: 'Bedrock Removed',
    shortDescIt: 'Totale blocchi di bedrock rimossi (scoreboard bedrock_removed)',
    shortDescEn: 'Total bedrock blocks broken (bedrock_removed scoreboard)',
    accentText: 'text-indigo-300',
    barGradient: 'from-indigo-600 via-indigo-400 to-violet-300',
    badgeBg: 'bg-indigo-400/15 border-indigo-400/40 text-indigo-300',
    getValue: (e) => e.stats.bedrockRemoved ?? 0,
    formatValue: (v) => formatStatNumber(v),
  },
  {
    key: 'deaths',
    labelIt: 'Morti',
    labelEn: 'Deaths',
    shortDescIt: 'Numero totale di morti registrate',
    shortDescEn: 'Total recorded deaths',
    accentText: 'text-rose-400',
    barGradient: 'from-rose-600 via-rose-400 to-orange-300',
    badgeBg: 'bg-rose-400/15 border-rose-400/40 text-rose-300',
    allowSortFlip: true,
    getValue: (e) => e.stats.deaths ?? 0,
    formatValue: (v) => formatStatNumber(v),
  },
  {
    key: 'carpetScore',
    labelIt: 'Carpet /stats',
    labelEn: 'Carpet Score',
    shortDescIt: 'Somma diretta Blocchi Rotti + Blocchi Piazzati',
    shortDescEn: 'Direct sum of Blocks Mined + Blocks Placed',
    accentText: 'text-emerald-400',
    barGradient: 'from-emerald-600 via-emerald-400 to-cyan-300',
    badgeBg: 'bg-emerald-400/15 border-emerald-400/40 text-emerald-300',
    getValue: (e) => e.stats.carpetScore ?? 0,
    formatValue: (v) => formatStatNumber(v),
  },
];

export const GENERAL_METRIC_MAP = new Map<GeneralMetricKey, GeneralMetricMeta>(
  GENERAL_METRICS.map((m) => [m.key, m])
);

/**
 * Matches ONLY official Fermium roster members (`members`) against live telemetry stats.
 */
export function resolveOfficialRoster(
  members: Member[],
  statsList: MemberStats[]
): OfficialRosterResolution {
  const byUuid = new Map<string, MemberStats>();
  const byName = new Map<string, MemberStats>();

  for (const s of statsList) {
    const clean = normalizeUuid(s.uuid);
    if (clean.length === 32) byUuid.set(clean, s);
    byName.set(s.name.trim().toLowerCase(), s);
  }

  const matched = members.map((member) => {
    const uuid = normalizeUuid(member.uuid);
    const stats =
      (uuid ? byUuid.get(uuid) : undefined) ??
      byName.get(member.name.trim().toLowerCase()) ??
      buildFallbackStatsForName(member.name);
    return { member, stats };
  });

  const overallResult = computeMemberOverallRankings(
    matched.map(({ member, stats }) => ({ id: member.id, stats }))
  );

  let hasExtendedBreakdowns = false;
  const roster: RosterMemberEntry[] = matched.map(({ member, stats }) => {
    if (
      (stats.topPlacedBlocks?.length ?? 0) > 0 ||
      (stats.topKilledMobs?.length ?? 0) > 0 ||
      (stats.topBlocks?.length ?? 0) > 3
    ) {
      hasExtendedBreakdowns = true;
    }
    const ranking = overallResult.byMemberId.get(member.id);
    const hours = stats.playTimeHours ?? 0;
    const deaths = stats.deaths ?? 0;
    return {
      member,
      stats,
      overallScore: ranking?.overallScore ?? 0,
      overallSharePct: ranking?.overallSharePct ?? 0,
      overallRank: ranking?.rank ?? matched.length,
      survivalRatio: Math.round((hours / (deaths + 1)) * 10) / 10,
    };
  });

  return {
    roster,
    maxOverallScore: overallResult.maxOverallScore,
    maxCarpetScore: overallResult.maxCarpetScore,
    maxBlocksMined: overallResult.maxBlocksMined,
    hasExtendedBreakdowns,
  };
}

function getBreakdownForMode(
  stats: MemberStats,
  kind: Exclude<LeaderboardMode, 'general'>
): MemberStatBreakdownItem[] {
  if (kind === 'mined_block') return stats.topBlocks ?? [];
  if (kind === 'placed_block') return stats.topPlacedBlocks ?? [];
  return stats.topKilledMobs ?? [];
}

/**
 * Aggregates every unique block or mob synced across the official Fermium roster.
 */
export function buildAssetCatalog(
  roster: RosterMemberEntry[],
  kind: Exclude<LeaderboardMode, 'general'>
): AssetCatalogEntry[] {
  const agg = new Map<
    string,
    {
      id: string;
      label: string;
      totalCount: number;
      playerCount: number;
      leaderName: string;
      leaderCount: number;
    }
  >();

  for (const entry of roster) {
    const items = getBreakdownForMode(entry.stats, kind);
    const seenForMember = new Set<string>();
    for (const item of items) {
      const cleanId = item.id.trim().toLowerCase();
      if (!cleanId || seenForMember.has(cleanId)) continue;
      seenForMember.add(cleanId);

      const count = Math.max(0, Math.round(item.count || 0));
      if (count <= 0) continue;

      const prev = agg.get(cleanId);
      if (!prev) {
        agg.set(cleanId, {
          id: cleanId,
          label: item.label || cleanId,
          totalCount: count,
          playerCount: 1,
          leaderName: entry.member.name,
          leaderCount: count,
        });
      } else {
        prev.totalCount += count;
        prev.playerCount += 1;
        if (count > prev.leaderCount) {
          prev.leaderCount = count;
          prev.leaderName = entry.member.name;
        }
      }
    }
  }

  return Array.from(agg.values()).sort(
    (a, b) =>
      b.totalCount - a.totalCount ||
      b.playerCount - a.playerCount ||
      a.label.localeCompare(b.label)
  );
}

export function rankRosterForSelection(
  roster: RosterMemberEntry[],
  params:
    | { mode: 'general'; metric: GeneralMetricKey; ascending?: boolean }
    | { mode: Exclude<LeaderboardMode, 'general'>; assetId: string }
): { rows: LeaderboardRankedRow[]; totalSum: number; leaderValue: number } {
  if (roster.length === 0) {
    return { rows: [], totalSum: 0, leaderValue: 0 };
  }

  if (params.mode === 'general') {
    const meta = GENERAL_METRIC_MAP.get(params.metric) ?? GENERAL_METRICS[0];
    const asc = Boolean(meta.allowSortFlip && params.ascending);

    const raw = roster.map((entry) => ({
      entry,
      value: Math.max(0, meta.getValue(entry)),
    }));

    raw.sort((a, b) => {
      const diff = asc ? a.value - b.value : b.value - a.value;
      if (Math.abs(diff) > 1e-6) return diff;
      return (
        b.entry.overallScore - a.entry.overallScore ||
        b.entry.stats.carpetScore - a.entry.stats.carpetScore ||
        a.entry.member.name.localeCompare(b.entry.member.name)
      );
    });

    const maxValue = raw.reduce((acc, r) => Math.max(acc, r.value), 0);
    const totalSum = raw.reduce((acc, r) => acc + r.value, 0);
    const leaderValue = raw[0]?.value ?? 0;

    const rows: LeaderboardRankedRow[] = raw.map((item, idx) => ({
      entry: item.entry,
      rank: idx + 1,
      value: item.value,
      hasData: true,
      pctOfLeader:
        maxValue > 0 ? Math.min(100, Math.round((item.value / maxValue) * 100)) : 0,
      shareOfRosterPct:
        totalSum > 0 ? Math.round((item.value / totalSum) * 1000) / 10 : 0,
      gapToLeader: asc
        ? Math.max(0, item.value - leaderValue)
        : Math.max(0, leaderValue - item.value),
    }));

    return { rows, totalSum, leaderValue };
  }

  const targetAssetId = params.assetId.trim().toLowerCase();
  const raw = roster.map((entry) => {
    const list = getBreakdownForMode(entry.stats, params.mode);
    const found = list.find((item) => item.id.trim().toLowerCase() === targetAssetId);
    const value = found ? Math.max(0, Math.round(found.count || 0)) : 0;
    return {
      entry,
      value,
      hasData: value > 0,
    };
  });

  raw.sort((a, b) => {
    if (a.hasData !== b.hasData) return a.hasData ? -1 : 1;
    if (b.value !== a.value) return b.value - a.value;
    return (
      b.entry.overallScore - a.entry.overallScore ||
      b.entry.stats.carpetScore - a.entry.stats.carpetScore ||
      a.entry.member.name.localeCompare(b.entry.member.name)
    );
  });

  const leaderValue = raw[0]?.value ?? 0;
  const totalSum = raw.reduce((acc, r) => acc + r.value, 0);

  const rows: LeaderboardRankedRow[] = raw.map((item, idx) => ({
    entry: item.entry,
    rank: idx + 1,
    value: item.value,
    hasData: item.hasData,
    pctOfLeader:
      leaderValue > 0 && item.value > 0
        ? Math.max(3, Math.round((item.value / leaderValue) * 100))
        : 0,
    shareOfRosterPct:
      totalSum > 0 && item.value > 0
        ? Math.round((item.value / totalSum) * 1000) / 10
        : 0,
    gapToLeader: Math.max(0, leaderValue - item.value),
  }));

  return { rows, totalSum, leaderValue };
}
