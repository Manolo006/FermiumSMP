import {
  computeMemberOverallRankings,
  OVERALL_SCORE_WEIGHTS,
} from '../data/memberStats';
import type { MemberStats } from '../types';

export type OptimizerMetricKey =
  | 'blocksPlaced'
  | 'blocksMined'
  | 'mobKills'
  | 'distanceKm'
  | 'playTimeHours'
  | 'bedrockRemoved';

export type BreakdownCategoryKey = OptimizerMetricKey | 'survival';

export interface OptimizerRosterEntry {
  id: string;
  name: string;
  stats: MemberStats;
}

export interface GrindRates {
  blocksPlacedPerHour: number;
  blocksMinedPerHour: number;
  mobKillsPerHour: number;
  distanceKmPerHour: number;
  bedrockRemovedPerHour: number;
}

export const DEFAULT_GRIND_RATES: GrindRates = {
  blocksPlacedPerHour: 50000,
  blocksMinedPerHour: 60000,
  mobKillsPerHour: 150000,
  distanceKmPerHour: 200,
  bedrockRemovedPerHour: 600,
};

export interface WhatIfDeltas {
  blocksPlaced: number;
  blocksMined: number;
  mobKills: number;
  distanceKm: number;
  playTimeHours: number;
  bedrockRemoved: number;
  deaths: number;
}

export const ZERO_DELTAS: WhatIfDeltas = {
  blocksPlaced: 0,
  blocksMined: 0,
  mobKills: 0,
  distanceKm: 0,
  playTimeHours: 0,
  bedrockRemoved: 0,
  deaths: 0,
};

export interface RosterScoreRow {
  id: string;
  name: string;
  overallScore: number;
  exactPct: number;
  rank: number;
  stats: MemberStats;
}

export interface WhatIfEvaluation {
  playerScore: number;
  playerExactPct: number;
  playerRank: number;
  targetScore: number;
  targetExactPct: number;
  targetRank: number;
  baselinePlayerScore: number;
  baselinePlayerExactPct: number;
  scoreGain: number;
  gapAfter: number;
  overtakesTarget: boolean;
  rankedList: RosterScoreRow[];
}

export interface CategoryComparisonRow {
  key: BreakdownCategoryKey;
  labelIt: string;
  labelEn: string;
  weightPct: number;
  unit: string;
  playerValue: number;
  targetValue: number;
  maxServerValue: number;
  playerPoints: number;
  targetPoints: number;
  pointDiff: number;
  playerShareOfMaxPct: number;
  ptsPerHourGain: number;
  oneHourDeltaLabel: string;
}

export interface SingleStatPathResult {
  metric: OptimizerMetricKey;
  labelIt: string;
  labelEn: string;
  unit: string;
  achievableAlone: boolean;
  deltaNeeded: number;
  newTotal: number;
  estimatedHours: number;
  ptsPerHour: number;
  maxGainPossible: number;
  projectedPlayerScore: number;
  projectedTargetScore: number;
  deltas: WhatIfDeltas;
}

export interface SmartComboPlan {
  id: 'fastest' | 'balanced_afk';
  titleIt: string;
  titleEn: string;
  subtitleIt: string;
  subtitleEn: string;
  estimatedHours: number;
  activeHours: number;
  afkHours: number;
  projectedScore: number;
  targetScore: number;
  overtakesTarget: boolean;
  deltas: WhatIfDeltas;
}

export interface DeathImpactAnalysis {
  baselineScore: number;
  baselineExactPct: number;
  baselineRank: number;
  baselineSurvivalRatio: number;
  afterOneDeathScore: number;
  afterOneDeathRank: number;
  afterOneDeathSurvivalRatio: number;
  lossOneDeath: number;
  causesRankDrop: boolean;
  overtakenByName: string | null;
  afterThreeDeathsScore: number;
  afterThreeDeathsRank: number;
  lossThreeDeaths: number;
  recoveryPlacedBlocks: number;
  recoveryPlaytimeHours: number;
}

function nonNeg(v: number | undefined): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

function sqrtNorm(val: number, maxVal: number): number {
  return maxVal > 0 && val > 0 ? Math.sqrt(val / maxVal) : 0;
}

function computeExactStatsAndScores(entries: OptimizerRosterEntry[]): {
  rankedList: RosterScoreRow[];
  byId: Map<string, RosterScoreRow>;
  maxes: Record<BreakdownCategoryKey, number>;
} {
  if (entries.length === 0) {
    return {
      rankedList: [],
      byId: new Map(),
      maxes: {
        blocksMined: 1,
        playTimeHours: 1,
        blocksPlaced: 1,
        distanceKm: 1,
        mobKills: 1,
        survival: 1,
        bedrockRemoved: 1,
      },
    };
  }

  let maxMined = 0;
  let maxHours = 0;
  let maxPlaced = 0;
  let maxDist = 0;
  let maxMobs = 0;
  let maxSurv = 0;
  let maxBedrock = 0;

  for (const e of entries) {
    const s = e.stats;
    const mined = nonNeg(s.blocksMined);
    const hours = nonNeg(s.playTimeHours);
    const placed = nonNeg(s.blocksPlaced);
    const dist = nonNeg(s.distanceKm);
    const mobs = nonNeg(s.mobKills);
    const surv = hours / (nonNeg(s.deaths) + 1);
    const bedrock = nonNeg(s.bedrockRemoved);
    if (mined > maxMined) maxMined = mined;
    if (hours > maxHours) maxHours = hours;
    if (placed > maxPlaced) maxPlaced = placed;
    if (dist > maxDist) maxDist = dist;
    if (mobs > maxMobs) maxMobs = mobs;
    if (surv > maxSurv) maxSurv = surv;
    if (bedrock > maxBedrock) maxBedrock = bedrock;
  }

  const official = computeMemberOverallRankings(
    entries.map((e) => ({ id: e.id, stats: e.stats }))
  );

  const rows: RosterScoreRow[] = entries.map((e) => {
    const s = e.stats;
    const raw =
      OVERALL_SCORE_WEIGHTS.blocksMined * sqrtNorm(nonNeg(s.blocksMined), maxMined) +
      OVERALL_SCORE_WEIGHTS.playTimeHours * sqrtNorm(nonNeg(s.playTimeHours), maxHours) +
      OVERALL_SCORE_WEIGHTS.blocksPlaced * sqrtNorm(nonNeg(s.blocksPlaced), maxPlaced) +
      OVERALL_SCORE_WEIGHTS.distanceKm * sqrtNorm(nonNeg(s.distanceKm), maxDist) +
      OVERALL_SCORE_WEIGHTS.mobKills * sqrtNorm(nonNeg(s.mobKills), maxMobs) +
      OVERALL_SCORE_WEIGHTS.survival *
        sqrtNorm(nonNeg(s.playTimeHours) / (nonNeg(s.deaths) + 1), maxSurv) +
      OVERALL_SCORE_WEIGHTS.bedrockRemoved *
        sqrtNorm(nonNeg(s.bedrockRemoved), maxBedrock);

    const officialRow = official.byMemberId.get(e.id);
    return {
      id: e.id,
      name: e.name,
      overallScore: officialRow?.overallScore ?? Math.round(raw * 1000) / 10,
      exactPct: raw * 100,
      rank: officialRow?.rank ?? entries.length,
      stats: s,
    };
  });

  rows.sort((a, b) => a.rank - b.rank || b.exactPct - a.exactPct);
  const byId = new Map<string, RosterScoreRow>(rows.map((r) => [r.id, r]));

  return {
    rankedList: rows,
    byId,
    maxes: {
      blocksMined: maxMined,
      playTimeHours: maxHours,
      blocksPlaced: maxPlaced,
      distanceKm: maxDist,
      mobKills: maxMobs,
      survival: maxSurv,
      bedrockRemoved: maxBedrock,
    },
  };
}

function applyDeltasToEntry(
  entry: OptimizerRosterEntry,
  deltas: WhatIfDeltas
): OptimizerRosterEntry {
  const s = entry.stats;
  const blocksMined = Math.max(0, Math.round(nonNeg(s.blocksMined) + nonNeg(deltas.blocksMined)));
  const blocksPlaced = Math.max(
    0,
    Math.round(nonNeg(s.blocksPlaced) + nonNeg(deltas.blocksPlaced))
  );
  const mobKills = Math.max(0, Math.round(nonNeg(s.mobKills) + nonNeg(deltas.mobKills)));
  const distanceKm = Math.max(
    0,
    Math.round((nonNeg(s.distanceKm) + nonNeg(deltas.distanceKm)) * 10) / 10
  );
  const playTimeHours = Math.max(
    0,
    Math.round((nonNeg(s.playTimeHours) + nonNeg(deltas.playTimeHours)) * 10) / 10
  );
  const bedrockRemoved = Math.max(
    0,
    Math.round(nonNeg(s.bedrockRemoved) + nonNeg(deltas.bedrockRemoved))
  );
  const deaths = Math.max(0, Math.round(nonNeg(s.deaths) + nonNeg(deltas.deaths)));

  return {
    ...entry,
    stats: {
      ...s,
      blocksMined,
      blocksPlaced,
      mobKills,
      distanceKm,
      playTimeHours,
      bedrockRemoved,
      deaths,
      carpetScore: blocksMined + blocksPlaced,
    },
  };
}

export function evaluateRosterSnapshot(entries: OptimizerRosterEntry[]) {
  return computeExactStatsAndScores(entries);
}

/**
 * Simulates applying deltas to `playerId` across the full roster and computes exact
 * updated scores, global normalization shifts, and target overtake status.
 */
export function evaluateWhatIf(
  entries: OptimizerRosterEntry[],
  playerId: string,
  targetId: string,
  deltas: WhatIfDeltas
): WhatIfEvaluation {
  const baseline = computeExactStatsAndScores(entries);
  const basePlayer = baseline.byId.get(playerId);

  const mutated = entries.map((e) =>
    e.id === playerId ? applyDeltasToEntry(e, deltas) : e
  );
  const simulated = computeExactStatsAndScores(mutated);
  const simPlayer = simulated.byId.get(playerId);
  const simTarget = simulated.byId.get(targetId);

  const playerScore = simPlayer?.overallScore ?? 0;
  const playerExactPct = simPlayer?.exactPct ?? 0;
  const playerRank = simPlayer?.rank ?? entries.length;
  const targetScore = simTarget?.overallScore ?? 0;
  const targetExactPct = simTarget?.exactPct ?? 0;
  const targetRank = simTarget?.rank ?? entries.length;
  const baselinePlayerScore = basePlayer?.overallScore ?? 0;
  const baselinePlayerExactPct = basePlayer?.exactPct ?? 0;

  const overtakesTarget =
    playerId !== targetId &&
    simPlayer !== undefined &&
    simTarget !== undefined &&
    simPlayer.rank < simTarget.rank &&
    playerExactPct > targetExactPct + 0.005;

  return {
    playerScore,
    playerExactPct,
    playerRank,
    targetScore,
    targetExactPct,
    targetRank,
    baselinePlayerScore,
    baselinePlayerExactPct,
    scoreGain: Math.max(0, playerExactPct - baselinePlayerExactPct),
    gapAfter: Math.max(0, targetExactPct - playerExactPct),
    overtakesTarget,
    rankedList: simulated.rankedList,
  };
}

function withSingleMetricDelta(
  metric: OptimizerMetricKey,
  amount: number
): WhatIfDeltas {
  return {
    ...ZERO_DELTAS,
    [metric]: amount,
  };
}

function getRatePerHour(metric: OptimizerMetricKey, rates: GrindRates): number {
  switch (metric) {
    case 'blocksPlaced':
      return Math.max(100, rates.blocksPlacedPerHour);
    case 'blocksMined':
      return Math.max(100, rates.blocksMinedPerHour);
    case 'mobKills':
      return Math.max(100, rates.mobKillsPerHour);
    case 'distanceKm':
      return Math.max(1, rates.distanceKmPerHour);
    case 'playTimeHours':
      return 1;
    case 'bedrockRemoved':
      return Math.max(1, rates.bedrockRemovedPerHour);
  }
}

export function computeCategoryBreakdown(
  entries: OptimizerRosterEntry[],
  playerId: string,
  targetId: string,
  rates: GrindRates = DEFAULT_GRIND_RATES
): CategoryComparisonRow[] {
  const { byId, maxes } = computeExactStatsAndScores(entries);
  const player = byId.get(playerId)?.stats;
  const target = byId.get(targetId)?.stats;
  if (!player || !target) return [];

  const bedrockRate = getRatePerHour('bedrockRemoved', rates);

  const rowsDef: Array<{
    key: BreakdownCategoryKey;
    labelIt: string;
    labelEn: string;
    weightPct: number;
    unit: string;
    rateMetric: OptimizerMetricKey;
    oneHourAmount: number;
    oneHourDeltaLabel: string;
    readVal: (s: MemberStats) => number;
  }> = [
    {
      key: 'blocksMined',
      labelIt: 'Blocchi Rotti',
      labelEn: 'Blocks Mined',
      weightPct: Math.round(OVERALL_SCORE_WEIGHTS.blocksMined * 100),
      unit: '',
      rateMetric: 'blocksMined',
      oneHourAmount: getRatePerHour('blocksMined', rates),
      oneHourDeltaLabel: `+${Math.round(getRatePerHour('blocksMined', rates) / 1000)}k/h`,
      readVal: (s) => nonNeg(s.blocksMined),
    },
    {
      key: 'playTimeHours',
      labelIt: 'Playtime',
      labelEn: 'Playtime',
      weightPct: Math.round(OVERALL_SCORE_WEIGHTS.playTimeHours * 100),
      unit: 'h',
      rateMetric: 'playTimeHours',
      oneHourAmount: 1,
      oneHourDeltaLabel: '+1 h/h',
      readVal: (s) => nonNeg(s.playTimeHours),
    },
    {
      key: 'blocksPlaced',
      labelIt: 'Blocchi Piazzati',
      labelEn: 'Blocks Placed',
      weightPct: Math.round(OVERALL_SCORE_WEIGHTS.blocksPlaced * 100),
      unit: '',
      rateMetric: 'blocksPlaced',
      oneHourAmount: getRatePerHour('blocksPlaced', rates),
      oneHourDeltaLabel: `+${Math.round(getRatePerHour('blocksPlaced', rates) / 1000)}k/h`,
      readVal: (s) => nonNeg(s.blocksPlaced),
    },
    {
      key: 'mobKills',
      labelIt: 'Mob Uccisi',
      labelEn: 'Mob Kills',
      weightPct: Math.round(OVERALL_SCORE_WEIGHTS.mobKills * 100),
      unit: '',
      rateMetric: 'mobKills',
      oneHourAmount: getRatePerHour('mobKills', rates),
      oneHourDeltaLabel: `+${Math.round(getRatePerHour('mobKills', rates) / 1000)}k/h`,
      readVal: (s) => nonNeg(s.mobKills),
    },
    {
      key: 'distanceKm',
      labelIt: 'Distanza',
      labelEn: 'Distance',
      weightPct: Math.round(OVERALL_SCORE_WEIGHTS.distanceKm * 100),
      unit: 'km',
      rateMetric: 'distanceKm',
      oneHourAmount: getRatePerHour('distanceKm', rates),
      oneHourDeltaLabel: `+${Math.round(getRatePerHour('distanceKm', rates))} km/h`,
      readVal: (s) => nonNeg(s.distanceKm),
    },
    {
      key: 'survival',
      labelIt: 'Sopravvivenza',
      labelEn: 'Survival',
      weightPct: Math.round(OVERALL_SCORE_WEIGHTS.survival * 100),
      unit: 'h/m',
      rateMetric: 'playTimeHours',
      oneHourAmount: 1,
      oneHourDeltaLabel: '+1h (AFK)',
      readVal: (s) => nonNeg(s.playTimeHours) / (nonNeg(s.deaths) + 1),
    },
    {
      key: 'bedrockRemoved',
      labelIt: 'Bedrock Rotta',
      labelEn: 'Bedrock Removed',
      weightPct: Math.round(OVERALL_SCORE_WEIGHTS.bedrockRemoved * 100),
      unit: '',
      rateMetric: 'bedrockRemoved',
      oneHourAmount: bedrockRate,
      oneHourDeltaLabel:
        bedrockRate < 1000
          ? `+${Math.round(bedrockRate)}/h`
          : `+${Math.round(bedrockRate / 1000)}k/h`,
      readVal: (s) => nonNeg(s.bedrockRemoved),
    },
  ];

  return rowsDef.map((def) => {
    const pVal = def.readVal(player);
    const tVal = def.readVal(target);
    const mVal = maxes[def.key];
    const playerPoints = def.weightPct * sqrtNorm(pVal, mVal);
    const targetPoints = def.weightPct * sqrtNorm(tVal, mVal);

    const simOneHour = evaluateWhatIf(
      entries,
      playerId,
      targetId,
      withSingleMetricDelta(def.rateMetric, def.oneHourAmount)
    );

    return {
      key: def.key,
      labelIt: def.labelIt,
      labelEn: def.labelEn,
      weightPct: def.weightPct,
      unit: def.unit,
      playerValue: pVal,
      targetValue: tVal,
      maxServerValue: mVal,
      playerPoints,
      targetPoints,
      pointDiff: playerPoints - targetPoints,
      playerShareOfMaxPct: mVal > 0 ? Math.min(100, Math.round((pVal / mVal) * 1000) / 10) : 0,
      ptsPerHourGain: Math.max(0, simOneHour.scoreGain),
      oneHourDeltaLabel: def.oneHourDeltaLabel,
    };
  });
}

function getMetricMeta(metric: OptimizerMetricKey) {
  switch (metric) {
    case 'blocksPlaced':
      return { labelIt: 'Blocchi Piazzati', labelEn: 'Blocks Placed', unit: '', maxBound: 50_000_000 };
    case 'blocksMined':
      return { labelIt: 'Blocchi Rotti', labelEn: 'Blocks Mined', unit: '', maxBound: 50_000_000 };
    case 'mobKills':
      return { labelIt: 'Mob Uccisi', labelEn: 'Mob Kills', unit: '', maxBound: 50_000_000 };
    case 'distanceKm':
      return { labelIt: 'Distanza', labelEn: 'Distance', unit: 'km', maxBound: 500_000 };
    case 'playTimeHours':
      return { labelIt: 'Playtime / AFK', labelEn: 'Playtime / AFK', unit: 'h', maxBound: 10_000 };
    case 'bedrockRemoved':
      return { labelIt: 'Bedrock Rotta', labelEn: 'Bedrock Removed', unit: '', maxBound: 5_000_000 };
  }
}

function formatRoundedMetricDelta(metric: OptimizerMetricKey, raw: number): number {
  if (metric === 'playTimeHours' || metric === 'distanceKm') {
    return Math.ceil(raw * 10) / 10;
  }
  return Math.ceil(raw);
}

/**
 * Binary-searches the exact minimum increase in a single metric needed for `playerId`
 * to strictly overtake `targetId` under live global normalization rules.
 */
export function solveSingleStatPath(
  entries: OptimizerRosterEntry[],
  playerId: string,
  targetId: string,
  metric: OptimizerMetricKey,
  rates: GrindRates = DEFAULT_GRIND_RATES
): SingleStatPathResult {
  const meta = getMetricMeta(metric);
  const rate = getRatePerHour(metric, rates);
  const playerEntry = entries.find((e) => e.id === playerId);
  const currentVal = playerEntry ? nonNeg(playerEntry.stats[metric]) : 0;

  const baseEval = evaluateWhatIf(entries, playerId, targetId, ZERO_DELTAS);
  const oneHourEval = evaluateWhatIf(
    entries,
    playerId,
    targetId,
    withSingleMetricDelta(metric, rate)
  );
  const ptsPerHour = Math.max(0, oneHourEval.scoreGain);

  if (baseEval.overtakesTarget) {
    return {
      metric,
      labelIt: meta.labelIt,
      labelEn: meta.labelEn,
      unit: meta.unit,
      achievableAlone: true,
      deltaNeeded: 0,
      newTotal: currentVal,
      estimatedHours: 0,
      ptsPerHour,
      maxGainPossible: 0,
      projectedPlayerScore: baseEval.playerScore,
      projectedTargetScore: baseEval.targetScore,
      deltas: ZERO_DELTAS,
    };
  }

  let hi =
    metric === 'playTimeHours'
      ? 10
      : metric === 'distanceKm' || metric === 'bedrockRemoved'
        ? 100
        : 1000;
  let upperEval = evaluateWhatIf(
    entries,
    playerId,
    targetId,
    withSingleMetricDelta(metric, hi)
  );

  while (!upperEval.overtakesTarget && hi < meta.maxBound) {
    hi = Math.min(meta.maxBound, hi * 2);
    upperEval = evaluateWhatIf(
      entries,
      playerId,
      targetId,
      withSingleMetricDelta(metric, hi)
    );
  }

  if (!upperEval.overtakesTarget) {
    return {
      metric,
      labelIt: meta.labelIt,
      labelEn: meta.labelEn,
      unit: meta.unit,
      achievableAlone: false,
      deltaNeeded: hi,
      newTotal: currentVal + hi,
      estimatedHours: Math.round((hi / rate) * 10) / 10,
      ptsPerHour,
      maxGainPossible: upperEval.scoreGain,
      projectedPlayerScore: upperEval.playerScore,
      projectedTargetScore: upperEval.targetScore,
      deltas: withSingleMetricDelta(metric, hi),
    };
  }

  let lo = 0;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const midEval = evaluateWhatIf(
      entries,
      playerId,
      targetId,
      withSingleMetricDelta(metric, mid)
    );
    if (midEval.overtakesTarget) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  let deltaNeeded = formatRoundedMetricDelta(metric, hi);
  let finalEval = evaluateWhatIf(
    entries,
    playerId,
    targetId,
    withSingleMetricDelta(metric, deltaNeeded)
  );
  if (!finalEval.overtakesTarget) {
    deltaNeeded += metric === 'playTimeHours' || metric === 'distanceKm' ? 0.1 : 1;
    finalEval = evaluateWhatIf(
      entries,
      playerId,
      targetId,
      withSingleMetricDelta(metric, deltaNeeded)
    );
  }

  return {
    metric,
    labelIt: meta.labelIt,
    labelEn: meta.labelEn,
    unit: meta.unit,
    achievableAlone: true,
    deltaNeeded,
    newTotal: currentVal + deltaNeeded,
    estimatedHours: Math.round((deltaNeeded / rate) * 10) / 10,
    ptsPerHour,
    maxGainPossible: finalEval.scoreGain,
    projectedPlayerScore: finalEval.playerScore,
    projectedTargetScore: finalEval.targetScore,
    deltas: withSingleMetricDelta(metric, deltaNeeded),
  };
}

export function solveAllSingleStatPaths(
  entries: OptimizerRosterEntry[],
  playerId: string,
  targetId: string,
  rates: GrindRates = DEFAULT_GRIND_RATES
): SingleStatPathResult[] {
  const metrics: OptimizerMetricKey[] = [
    'blocksPlaced',
    'blocksMined',
    'mobKills',
    'distanceKm',
    'playTimeHours',
    'bedrockRemoved',
  ];

  return metrics
    .map((m) => solveSingleStatPath(entries, playerId, targetId, m, rates))
    .sort((a, b) => {
      if (a.achievableAlone !== b.achievableAlone) return a.achievableAlone ? -1 : 1;
      if (a.achievableAlone && b.achievableAlone) {
        return a.estimatedHours - b.estimatedHours || b.ptsPerHour - a.ptsPerHour;
      }
      return b.maxGainPossible - a.maxGainPossible;
    });
}

/**
 * Generates two multi-stat tactical combos taking into account that active grinding also
 * adds natural playtime and diminishing square-root returns as each stat climbs.
 */
export function buildSmartCombos(
  entries: OptimizerRosterEntry[],
  playerId: string,
  targetId: string,
  rates: GrindRates = DEFAULT_GRIND_RATES
): SmartComboPlan[] {
  const stepHours = 0.1;
  const maxSteps = 2000;

  // 1) Greedy Fastest Time Combo ("Combo Lampo")
  const deltasFast: WhatIfDeltas = { ...ZERO_DELTAS };
  let activeFastHours = 0;
  let afkFastHours = 0;
  let fastEval = evaluateWhatIf(entries, playerId, targetId, deltasFast);

  for (let step = 0; step < maxSteps && !fastEval.overtakesTarget; step++) {
    const candidates: Array<{
      kind: OptimizerMetricKey;
      next: WhatIfDeltas;
    }> = [
      {
        kind: 'blocksPlaced',
        next: {
          ...deltasFast,
          blocksPlaced: deltasFast.blocksPlaced + Math.round(rates.blocksPlacedPerHour * stepHours),
          playTimeHours: Math.round((deltasFast.playTimeHours + stepHours) * 10) / 10,
        },
      },
      {
        kind: 'blocksMined',
        next: {
          ...deltasFast,
          blocksMined: deltasFast.blocksMined + Math.round(rates.blocksMinedPerHour * stepHours),
          playTimeHours: Math.round((deltasFast.playTimeHours + stepHours) * 10) / 10,
        },
      },
      {
        kind: 'mobKills',
        next: {
          ...deltasFast,
          mobKills: deltasFast.mobKills + Math.round(rates.mobKillsPerHour * stepHours),
          playTimeHours: Math.round((deltasFast.playTimeHours + stepHours) * 10) / 10,
        },
      },
      {
        kind: 'distanceKm',
        next: {
          ...deltasFast,
          distanceKm: Math.round((deltasFast.distanceKm + rates.distanceKmPerHour * stepHours) * 10) / 10,
          playTimeHours: Math.round((deltasFast.playTimeHours + stepHours) * 10) / 10,
        },
      },
      {
        kind: 'playTimeHours',
        next: {
          ...deltasFast,
          playTimeHours: Math.round((deltasFast.playTimeHours + stepHours) * 10) / 10,
        },
      },
      {
        kind: 'bedrockRemoved',
        next: {
          ...deltasFast,
          bedrockRemoved:
            deltasFast.bedrockRemoved +
            Math.max(1, Math.round(rates.bedrockRemovedPerHour * stepHours)),
          playTimeHours: Math.round((deltasFast.playTimeHours + stepHours) * 10) / 10,
        },
      },
    ];

    let best = candidates[0];
    let bestScore = -1;
    let bestOvertake = false;

    for (const c of candidates) {
      const ev = evaluateWhatIf(entries, playerId, targetId, c.next);
      if (ev.overtakesTarget && !bestOvertake) {
        best = c;
        bestScore = ev.playerExactPct;
        bestOvertake = true;
        break;
      }
      if (ev.playerExactPct > bestScore) {
        best = c;
        bestScore = ev.playerExactPct;
      }
    }

    if (bestScore <= fastEval.playerExactPct + 1e-7 && !bestOvertake) {
      break;
    }

    Object.assign(deltasFast, best.next);
    if (best.kind === 'playTimeHours') {
      afkFastHours = Math.round((afkFastHours + stepHours) * 10) / 10;
    } else {
      activeFastHours = Math.round((activeFastHours + stepHours) * 10) / 10;
    }
    fastEval = evaluateWhatIf(entries, playerId, targetId, deltasFast);
  }

  const fastCombo: SmartComboPlan = {
    id: 'fastest',
    titleIt: 'Combo Lampo (Percorso Più Veloce)',
    titleEn: 'Flash Combo (Fastest Route)',
    subtitleIt: 'Massimizza i punti/ora scegliendo solo i task con pendenza √x più ripida',
    subtitleEn: 'Maximizes pts/hour by picking only stats with steepest √x marginal gain',
    estimatedHours: Math.round((activeFastHours + afkFastHours) * 10) / 10,
    activeHours: activeFastHours,
    afkHours: afkFastHours,
    projectedScore: fastEval.playerScore,
    targetScore: fastEval.targetScore,
    overtakesTarget: fastEval.overtakesTarget,
    deltas: { ...deltasFast },
  };

  // 2) Active Cap + AFK Overnight Plan ("Combo Farm + AFK")
  // Limits active grinding to 1.0h max, then solves remaining playTimeHours (AFK) to close the gap.
  const deltasBal: WhatIfDeltas = { ...ZERO_DELTAS };
  let activeBalHours = 0;
  let balEval = evaluateWhatIf(entries, playerId, targetId, deltasBal);
  const maxActiveSteps = Math.min(10, Math.max(2, Math.floor(activeFastHours * 5)));

  for (let step = 0; step < maxActiveSteps && !balEval.overtakesTarget; step++) {
    const nextCandidates: WhatIfDeltas[] = [
      {
        ...deltasBal,
        blocksPlaced: deltasBal.blocksPlaced + Math.round(rates.blocksPlacedPerHour * stepHours),
        playTimeHours: Math.round((deltasBal.playTimeHours + stepHours) * 10) / 10,
      },
      {
        ...deltasBal,
        mobKills: deltasBal.mobKills + Math.round(rates.mobKillsPerHour * stepHours),
        playTimeHours: Math.round((deltasBal.playTimeHours + stepHours) * 10) / 10,
      },
      {
        ...deltasBal,
        distanceKm: Math.round((deltasBal.distanceKm + rates.distanceKmPerHour * stepHours) * 10) / 10,
        playTimeHours: Math.round((deltasBal.playTimeHours + stepHours) * 10) / 10,
      },
      {
        ...deltasBal,
        blocksMined: deltasBal.blocksMined + Math.round(rates.blocksMinedPerHour * stepHours),
        playTimeHours: Math.round((deltasBal.playTimeHours + stepHours) * 10) / 10,
      },
      {
        ...deltasBal,
        bedrockRemoved:
          deltasBal.bedrockRemoved +
          Math.max(1, Math.round(rates.bedrockRemovedPerHour * stepHours)),
        playTimeHours: Math.round((deltasBal.playTimeHours + stepHours) * 10) / 10,
      },
    ];

    let bestNext = nextCandidates[0];
    let bestPct = -1;
    for (const c of nextCandidates) {
      const ev = evaluateWhatIf(entries, playerId, targetId, c);
      if (ev.playerExactPct > bestPct) {
        bestPct = ev.playerExactPct;
        bestNext = c;
      }
    }
    Object.assign(deltasBal, bestNext);
    activeBalHours = Math.round((activeBalHours + stepHours) * 10) / 10;
    balEval = evaluateWhatIf(entries, playerId, targetId, deltasBal);
  }

  let extraAfk = 0;
  if (!balEval.overtakesTarget) {
    let lo = 0;
    let hi = 200;
    while (
      hi < 10_000 &&
      !evaluateWhatIf(entries, playerId, targetId, {
        ...deltasBal,
        playTimeHours: Math.round((deltasBal.playTimeHours + hi) * 10) / 10,
      }).overtakesTarget
    ) {
      hi *= 2;
    }

    const canCloseWithAfk = evaluateWhatIf(entries, playerId, targetId, {
      ...deltasBal,
      playTimeHours: Math.round((deltasBal.playTimeHours + hi) * 10) / 10,
    }).overtakesTarget;

    if (canCloseWithAfk) {
      for (let i = 0; i < 45; i++) {
        const mid = (lo + hi) / 2;
        const ev = evaluateWhatIf(entries, playerId, targetId, {
          ...deltasBal,
          playTimeHours: Math.round((deltasBal.playTimeHours + mid) * 10) / 10,
        });
        if (ev.overtakesTarget) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      extraAfk = Math.ceil(hi * 10) / 10;
      deltasBal.playTimeHours = Math.round((deltasBal.playTimeHours + extraAfk) * 10) / 10;
      balEval = evaluateWhatIf(entries, playerId, targetId, deltasBal);
    }
  }

  const balancedCombo: SmartComboPlan = {
    id: 'balanced_afk',
    titleIt: 'Combo Farm Breve + AFK',
    titleEn: 'Short Farm + AFK Overnight',
    subtitleIt: 'Poca fatica manuale (~max 1h attiva) + chiusura margine in playtime AFK',
    subtitleEn: 'Minimal active grinding (~max 1h active) + close remaining gap via AFK hours',
    estimatedHours: Math.round((activeBalHours + extraAfk) * 10) / 10,
    activeHours: activeBalHours,
    afkHours: extraAfk,
    projectedScore: balEval.playerScore,
    targetScore: balEval.targetScore,
    overtakesTarget: balEval.overtakesTarget,
    deltas: { ...deltasBal },
  };

  return [fastCombo, balancedCombo];
}

/**
 * Evaluates exact Survival ratio penalty if the player dies +1 or +3 times,
 * plus exact blocks placed or AFK hours needed to regain that lost point total.
 */
export function computeDeathImpact(
  entries: OptimizerRosterEntry[],
  playerId: string
): DeathImpactAnalysis {
  const baseline = computeExactStatsAndScores(entries);
  const basePlayer = baseline.byId.get(playerId);
  if (!basePlayer) {
    return {
      baselineScore: 0,
      baselineExactPct: 0,
      baselineRank: entries.length,
      baselineSurvivalRatio: 0,
      afterOneDeathScore: 0,
      afterOneDeathRank: entries.length,
      afterOneDeathSurvivalRatio: 0,
      lossOneDeath: 0,
      causesRankDrop: false,
      overtakenByName: null,
      afterThreeDeathsScore: 0,
      afterThreeDeathsRank: entries.length,
      lossThreeDeaths: 0,
      recoveryPlacedBlocks: 0,
      recoveryPlaytimeHours: 0,
    };
  }

  const hours = nonNeg(basePlayer.stats.playTimeHours);
  const deaths = nonNeg(basePlayer.stats.deaths);
  const baseSurvivalRatio = Math.round((hours / (deaths + 1)) * 10) / 10;
  const oneDeathSurvivalRatio = Math.round((hours / (deaths + 2)) * 10) / 10;

  const oneDeathRoster = entries.map((e) =>
    e.id === playerId ? applyDeltasToEntry(e, { ...ZERO_DELTAS, deaths: 1 }) : e
  );
  const oneDeathSim = computeExactStatsAndScores(oneDeathRoster);
  const oneDeathPlayer = oneDeathSim.byId.get(playerId)!;
  const lossOneDeath = Math.max(0, basePlayer.exactPct - oneDeathPlayer.exactPct);

  const threeDeathsRoster = entries.map((e) =>
    e.id === playerId ? applyDeltasToEntry(e, { ...ZERO_DELTAS, deaths: 3 }) : e
  );
  const threeDeathsSim = computeExactStatsAndScores(threeDeathsRoster);
  const threeDeathsPlayer = threeDeathsSim.byId.get(playerId)!;
  const lossThreeDeaths = Math.max(0, basePlayer.exactPct - threeDeathsPlayer.exactPct);

  const causesRankDrop = oneDeathPlayer.rank > basePlayer.rank;
  const overtakenByName = causesRankDrop
    ? oneDeathSim.rankedList.find((r) => r.rank === basePlayer.rank)?.name ?? null
    : null;

  // Compute how many placedBlocks restore the score back to baselineExactPct after 1 death
  let recoveryPlacedBlocks = 0;
  let recoveryPlaytimeHours = 0;

  if (lossOneDeath > 0.001) {
    let lo = 0;
    let hi = 25_000_000;
    const targetExact = basePlayer.exactPct;
    const canRecoverPlaced =
      evaluateWhatIf(oneDeathRoster, playerId, playerId, {
        ...ZERO_DELTAS,
        blocksPlaced: hi,
      }).playerExactPct >= targetExact;

    if (canRecoverPlaced) {
      for (let i = 0; i < 45; i++) {
        const mid = (lo + hi) / 2;
        const ev = evaluateWhatIf(oneDeathRoster, playerId, playerId, {
          ...ZERO_DELTAS,
          blocksPlaced: mid,
        });
        if (ev.playerExactPct >= targetExact) hi = mid;
        else lo = mid;
      }
      recoveryPlacedBlocks = Math.ceil(hi);
    }

    let hLo = 0;
    let hHi = 2000;
    const canRecoverHours =
      evaluateWhatIf(oneDeathRoster, playerId, playerId, {
        ...ZERO_DELTAS,
        playTimeHours: hHi,
      }).playerExactPct >= targetExact;

    if (canRecoverHours) {
      for (let i = 0; i < 45; i++) {
        const mid = (hLo + hHi) / 2;
        const ev = evaluateWhatIf(oneDeathRoster, playerId, playerId, {
          ...ZERO_DELTAS,
          playTimeHours: mid,
        });
        if (ev.playerExactPct >= targetExact) hHi = mid;
        else hLo = mid;
      }
      recoveryPlaytimeHours = Math.ceil(hHi * 10) / 10;
    }
  }

  return {
    baselineScore: basePlayer.overallScore,
    baselineExactPct: basePlayer.exactPct,
    baselineRank: basePlayer.rank,
    baselineSurvivalRatio: baseSurvivalRatio,
    afterOneDeathScore: oneDeathPlayer.overallScore,
    afterOneDeathRank: oneDeathPlayer.rank,
    afterOneDeathSurvivalRatio: oneDeathSurvivalRatio,
    lossOneDeath,
    causesRankDrop,
    overtakenByName,
    afterThreeDeathsScore: threeDeathsPlayer.overallScore,
    afterThreeDeathsRank: threeDeathsPlayer.rank,
    lossThreeDeaths,
    recoveryPlacedBlocks,
    recoveryPlaytimeHours,
  };
}
