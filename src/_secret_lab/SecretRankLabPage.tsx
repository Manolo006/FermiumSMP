import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  Flame,
  Footprints,
  Hammer,
  Layers,
  Lock,
  Pickaxe,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { buildFallbackStatsForName } from '../data/memberStats';
import { getMemberSkinUrls } from '../data/members';
import { usePlayerStatsLive } from '../hooks/usePlayerStats';
import { useLanguage } from '../i18n/LanguageContext';
import type { MemberStats } from '../types';
import {
  buildSmartCombos,
  computeCategoryBreakdown,
  computeDeathImpact,
  DEFAULT_GRIND_RATES,
  evaluateRosterSnapshot,
  evaluateWhatIf,
  type GrindRates,
  type OptimizerMetricKey,
  type OptimizerRosterEntry,
  solveAllSingleStatPaths,
  type WhatIfDeltas,
  ZERO_DELTAS,
} from './optimizerEngine';
import { isSecretLabUnlocked, lockSecretLab } from './secretGate';

function normalizeUuid(uuid?: string): string {
  return uuid ? uuid.replace(/-/g, '').trim().toLowerCase() : '';
}

function fmtNum(val: number, decimals = 0): string {
  return val.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtHours(hours: number, isIt: boolean): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0m';
  const totalMins = Math.max(1, Math.round(hours * 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return isIt ? `${h}h ${m}m` : `${h}h ${m}m`;
}

function formatMetricDelta(
  metric: OptimizerMetricKey,
  delta: number,
  decimalsIfFloat = 1
): string {
  if (metric === 'playTimeHours') return `+${fmtNum(delta, decimalsIfFloat)} h`;
  if (metric === 'distanceKm') return `+${fmtNum(delta, decimalsIfFloat)} km`;
  return `+${fmtNum(Math.round(delta))}`;
}

const LabAvatar: React.FC<{ name: string; uuid?: string; sizeClass?: string }> = ({
  name,
  uuid,
  sizeClass = 'w-9 h-9',
}) => {
  const candidates = useMemo(() => getMemberSkinUrls(name, 'bust', uuid), [name, uuid]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [name, uuid]);

  const src = candidates[idx];
  return (
    <div
      className={`${sizeClass} rounded-lg bg-[#090D14] border border-white/10 overflow-hidden flex items-end justify-center shrink-0`}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          loading="lazy"
          onError={() => setIdx((p) => (p + 1 < candidates.length ? p + 1 : p))}
          className="w-full h-full object-contain scale-110 translate-y-0.5"
        />
      ) : (
        <span className="text-[10px] font-mono text-text-muted self-center">
          {name.slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  );
};

const SecretRankLabConsole: React.FC = () => {
  const { lang } = useLanguage();
  const isIt = lang === 'it';
  const navigate = useNavigate();

  const { members } = useSiteContent();
  const { stats: liveStats } = usePlayerStatsLive();

  // Match official Fermium members only
  const { rosterEntries, memberById } = useMemo(() => {
    const byUuid = new Map<string, MemberStats>();
    const byName = new Map<string, MemberStats>();
    for (const s of liveStats) {
      const clean = normalizeUuid(s.uuid);
      if (clean.length === 32) byUuid.set(clean, s);
      byName.set(s.name.trim().toLowerCase(), s);
    }

    const entries: OptimizerRosterEntry[] = members.map((m) => {
      const uuid = normalizeUuid(m.uuid);
      const stats =
        (uuid ? byUuid.get(uuid) : undefined) ??
        byName.get(m.name.trim().toLowerCase()) ??
        buildFallbackStatsForName(m.name);
      return { id: m.id, name: m.name, stats };
    });

    return {
      rosterEntries: entries,
      memberById: new Map(members.map((m) => [m.id, m])),
    };
  }, [members, liveStats]);

  const baseline = useMemo(
    () => evaluateRosterSnapshot(rosterEntries),
    [rosterEntries]
  );

  // Default selected player = Manolo006 if present, else #4 or middle member
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [selectedTargetId, setSelectedTargetId] = useState<string>('');
  const [rates, setRates] = useState<GrindRates>(DEFAULT_GRIND_RATES);
  const [showRatesPanel, setShowRatesPanel] = useState(false);
  const [whatIfDeltas, setWhatIfDeltas] = useState<WhatIfDeltas>(ZERO_DELTAS);

  const selectedRow = useMemo(() => {
    if (baseline.rankedList.length === 0) return null;
    const found = baseline.rankedList.find((r) => r.id === selectedPlayerId);
    if (found) return found;
    return (
      baseline.rankedList.find((r) => r.name.toLowerCase() === 'manolo006') ??
      baseline.rankedList[Math.min(3, baseline.rankedList.length - 1)]
    );
  }, [baseline.rankedList, selectedPlayerId]);

  // Keep selectedPlayerId synced when resolved for first time
  useEffect(() => {
    if (selectedRow && selectedPlayerId !== selectedRow.id) {
      setSelectedPlayerId(selectedRow.id);
    }
  }, [selectedRow, selectedPlayerId]);

  const isDefenseMode = (selectedRow?.rank ?? 1) === 1;

  // Higher-ranked players available as overtake targets
  const aheadCandidates = useMemo(() => {
    if (!selectedRow) return [];
    return baseline.rankedList.filter((r) => r.rank < selectedRow.rank);
  }, [baseline.rankedList, selectedRow]);

  const effectiveTargetRow = useMemo(() => {
    if (!selectedRow || baseline.rankedList.length < 2) return null;
    if (isDefenseMode) {
      return (
        baseline.rankedList.find((r) => r.rank === 2) ?? baseline.rankedList[1]
      );
    }
    const explicit = aheadCandidates.find((r) => r.id === selectedTargetId);
    if (explicit) return explicit;
    return (
      aheadCandidates[aheadCandidates.length - 1] ?? baseline.rankedList[0]
    );
  }, [
    selectedRow,
    baseline.rankedList,
    isDefenseMode,
    aheadCandidates,
    selectedTargetId,
  ]);

  // Reset simulator and default target to (#rank - 1) whenever selectedPlayer changes manually
  const handleSelectPlayer = (newPlayerId: string) => {
    setSelectedPlayerId(newPlayerId);
    const row = baseline.byId.get(newPlayerId);
    if (row && row.rank > 1) {
      const directlyAhead = baseline.rankedList.find((r) => r.rank === row.rank - 1);
      if (directlyAhead) setSelectedTargetId(directlyAhead.id);
    } else if (baseline.rankedList.length >= 2) {
      setSelectedTargetId(baseline.rankedList[1].id);
    }
    setWhatIfDeltas(ZERO_DELTAS);
  };

  // Solver runs from challenger perspective in defense mode, or selected player otherwise
  const solverSubjectId =
    isDefenseMode && effectiveTargetRow
      ? effectiveTargetRow.id
      : selectedRow?.id ?? '';
  const solverTargetId =
    isDefenseMode && selectedRow
      ? selectedRow.id
      : effectiveTargetRow?.id ?? '';

  const categoryBreakdown = useMemo(() => {
    if (!solverSubjectId || !solverTargetId) return [];
    return computeCategoryBreakdown(
      rosterEntries,
      solverSubjectId,
      solverTargetId,
      rates
    );
  }, [rosterEntries, solverSubjectId, solverTargetId, rates]);

  const soloPaths = useMemo(() => {
    if (!solverSubjectId || !solverTargetId) return [];
    return solveAllSingleStatPaths(
      rosterEntries,
      solverSubjectId,
      solverTargetId,
      rates
    );
  }, [rosterEntries, solverSubjectId, solverTargetId, rates]);

  const smartCombos = useMemo(() => {
    if (!solverSubjectId || !solverTargetId) return [];
    return buildSmartCombos(
      rosterEntries,
      solverSubjectId,
      solverTargetId,
      rates
    );
  }, [rosterEntries, solverSubjectId, solverTargetId, rates]);

  const deathImpact = useMemo(() => {
    if (!selectedRow) return null;
    return computeDeathImpact(rosterEntries, selectedRow.id);
  }, [rosterEntries, selectedRow]);

  const whatIfEval = useMemo(() => {
    if (!selectedRow || !effectiveTargetRow) return null;
    return evaluateWhatIf(
      rosterEntries,
      selectedRow.id,
      effectiveTargetRow.id,
      whatIfDeltas
    );
  }, [rosterEntries, selectedRow, effectiveTargetRow, whatIfDeltas]);

  const loadScenarioIntoSimulator = (deltas: WhatIfDeltas) => {
    if (isDefenseMode && effectiveTargetRow && selectedRow) {
      // Switch focus cleanly to #2 chasing #1 so the user can inspect exact overtake live
      setSelectedPlayerId(effectiveTargetRow.id);
      setSelectedTargetId(selectedRow.id);
    }
    setWhatIfDeltas(deltas);
    const el = document.getElementById('secret-simulator-section');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLockAndExit = () => {
    lockSecretLab();
    navigate('/');
  };

  if (!selectedRow || !effectiveTargetRow || !whatIfEval || !deathImpact) {
    return null;
  }

  const bestSingle = soloPaths.find((p) => p.achievableAlone) ?? soloPaths[0];
  const fastestCombo = smartCombos[0];
  const scoreGapPct = Math.max(
    0,
    effectiveTargetRow.exactPct - selectedRow.exactPct
  );
  const defenseLeadPct = Math.max(
    0,
    selectedRow.exactPct - effectiveTargetRow.exactPct
  );

  const sliderConfigs: Array<{
    key: keyof WhatIfDeltas;
    labelIt: string;
    labelEn: string;
    max: number;
    step: number;
    unit: string;
    nudges: Array<{ label: string; add: number }>;
    accentText: string;
  }> = [
    {
      key: 'blocksPlaced',
      labelIt: '+ Blocchi Piazzati',
      labelEn: '+ Blocks Placed',
      max: 1500000,
      step: 5000,
      unit: '',
      nudges: [
        { label: '+25k', add: 25000 },
        { label: '+100k', add: 100000 },
        { label: '+250k', add: 250000 },
      ],
      accentText: 'text-amber-300',
    },
    {
      key: 'blocksMined',
      labelIt: '+ Blocchi Rotti',
      labelEn: '+ Blocks Mined',
      max: 1500000,
      step: 5000,
      unit: '',
      nudges: [
        { label: '+25k', add: 25000 },
        { label: '+100k', add: 100000 },
        { label: '+250k', add: 250000 },
      ],
      accentText: 'text-cyan-300',
    },
    {
      key: 'mobKills',
      labelIt: '+ Mob Uccisi',
      labelEn: '+ Mob Kills',
      max: 1500000,
      step: 5000,
      unit: '',
      nudges: [
        { label: '+50k', add: 50000 },
        { label: '+150k', add: 150000 },
        { label: '+500k', add: 500000 },
      ],
      accentText: 'text-purple-300',
    },
    {
      key: 'distanceKm',
      labelIt: '+ Distanza (km)',
      labelEn: '+ Distance (km)',
      max: 3000,
      step: 10,
      unit: 'km',
      nudges: [
        { label: '+100 km', add: 100 },
        { label: '+500 km', add: 500 },
        { label: '+1000 km', add: 1000 },
      ],
      accentText: 'text-teal-300',
    },
    {
      key: 'playTimeHours',
      labelIt: '+ Playtime / AFK (ore)',
      labelEn: '+ Playtime / AFK (h)',
      max: 250,
      step: 0.5,
      unit: 'h',
      nudges: [
        { label: '+1h', add: 1 },
        { label: '+5h', add: 5 },
        { label: '+12h', add: 12 },
      ],
      accentText: 'text-sky-300',
    },
    {
      key: 'bedrockRemoved',
      labelIt: '+ Bedrock Rotta',
      labelEn: '+ Bedrock Removed',
      max: 5000,
      step: 10,
      unit: '',
      nudges: [
        { label: '+50', add: 50 },
        { label: '+250', add: 250 },
        { label: '+1k', add: 1000 },
      ],
      accentText: 'text-indigo-300',
    },
    {
      key: 'deaths',
      labelIt: '+ Morti simulate',
      labelEn: '+ Simulated Deaths',
      max: 10,
      step: 1,
      unit: '',
      nudges: [
        { label: '+1', add: 1 },
        { label: '+3', add: 3 },
      ],
      accentText: 'text-rose-400',
    },
  ];

  const hasActiveWhatIf = Object.values(whatIfDeltas).some((v) => v > 0);

  return (
    <section
      className="relative min-h-screen pt-24 pb-20 text-text-primary overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse 70% 42% at 50% 0%, rgba(251, 191, 36, 0.08) 0%, rgba(10, 14, 22, 0.98) 58%), #070A0F',
      }}
    >
      {/* Subtle tactical scan grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(251,191,36,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.04) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Top Classified Header Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-amber-400/20">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-mono uppercase tracking-[0.18em] bg-amber-400/15 border border-amber-400/40 text-amber-300">
                <Lock className="w-3 h-3" />
                <span>LAB RISERVATO // PATATA VAULT</span>
              </span>
              <span className="px-2.5 py-1 rounded-md text-[10px] font-mono uppercase tracking-wider bg-white/[0.04] border border-white/10 text-text-muted">
                Ctrl + Shift + K
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-heading font-bold tracking-tight text-white">
              Fermium{' '}
              <span className="text-amber-300">
                {isIt ? 'Rank Optimizer' : 'Rank Optimizer'}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-text-secondary max-w-2xl">
              {isIt
                ? 'Motore isolato di calcolo differenziale su formula √(x/max): individua i task che pagano più punti/ora per scalare posizioni al minimo sforzo.'
                : 'Isolated differential solver over √(x/max) scoring: pinpoints highest pts/hour levers to overtake ahead players efficiently.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/classifica"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-xs font-mono text-text-secondary hover:text-white transition-colors"
            >
              <Trophy className="w-3.5 h-3.5 text-accent-cyan" />
              <span>{isIt ? 'Classifica' : 'Leaderboard'}</span>
            </Link>

            <button
              type="button"
              onClick={handleLockAndExit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-xs font-mono font-semibold text-rose-200 transition-colors cursor-pointer active:scale-[0.97]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isIt ? 'Blocca & Esci' : 'Lock & Exit'}</span>
            </button>
          </div>
        </div>

        {/* 01 // PLAYER & TARGET SELECTOR */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-amber-300">
              01 // {isIt ? 'Selezione Giocatore & Bersaglio' : 'Player & Target Selector'}
            </h2>
            <span className="text-[11px] font-mono text-text-muted tabular-nums">
              {baseline.rankedList.length} {isIt ? 'giocatori in analisi' : 'players tracked'}
            </span>
          </div>

          {/* Clickable Roster Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2">
            {baseline.rankedList.map((row) => {
              const selected = row.id === selectedRow.id;
              const isTarget = row.id === effectiveTargetRow.id;
              const meta = memberById.get(row.id);
              return (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => handleSelectPlayer(row.id)}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition-[border-color,background-color,transform] duration-150 cursor-pointer active:scale-[0.97] ${
                    selected
                      ? 'bg-amber-400/15 border-amber-300/70 shadow-[0_0_20px_rgba(251,191,36,0.18)]'
                      : isTarget
                        ? 'bg-cyan-400/10 border-cyan-400/45'
                        : 'bg-[#0C1018]/90 border-white/[0.08] hover:border-white/25'
                  }`}
                >
                  <LabAvatar name={row.name} uuid={meta?.uuid} sizeClass="w-8 h-8" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[10px] font-mono font-bold tabular-nums ${
                          selected
                            ? 'text-amber-300'
                            : isTarget
                              ? 'text-cyan-300'
                              : 'text-text-muted'
                        }`}
                      >
                        #{row.rank}
                      </span>
                      <span className="text-[10px] font-mono text-text-muted tabular-nums">
                        {fmtNum(row.exactPct, 1)}
                      </span>
                    </div>
                    <div className="font-pixel text-[11px] text-white truncate">
                      {row.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mission Summary Banner */}
          <div className="rounded-2xl bg-[#0C1018]/95 border border-amber-400/25 p-5 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Subject vs Target */}
              <div className="lg:col-span-7 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex items-center gap-3">
                  <LabAvatar
                    name={selectedRow.name}
                    uuid={memberById.get(selectedRow.id)?.uuid}
                    sizeClass="w-12 h-12"
                  />
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
                      {isDefenseMode
                        ? isIt
                          ? 'Leader #1 (Modalità Difesa)'
                          : 'Leader #1 (Defense Mode)'
                        : `${isIt ? 'Giocatore Selezionato' : 'Selected Player'} · #${selectedRow.rank}`}
                    </div>
                    <div className="font-pixel text-lg text-white">
                      {selectedRow.name}
                    </div>
                    <div className="text-xs font-mono text-text-secondary tabular-nums">
                      {fmtNum(selectedRow.exactPct, 2)} pt
                    </div>
                  </div>
                </div>

                <div className="hidden sm:flex items-center justify-center px-3">
                  <Crosshair className="w-5 h-5 text-amber-300" />
                </div>

                <div className="flex items-center gap-3">
                  <LabAvatar
                    name={effectiveTargetRow.name}
                    uuid={memberById.get(effectiveTargetRow.id)?.uuid}
                    sizeClass="w-12 h-12"
                  />
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-accent-cyan">
                      {isDefenseMode
                        ? `${isIt ? 'Sfidante #2' : 'Challenger #2'}`
                        : `${isIt ? 'Bersaglio da Superare' : 'Target Ahead'} · #${effectiveTargetRow.rank}`}
                    </div>
                    <div className="font-pixel text-lg text-white">
                      {effectiveTargetRow.name}
                    </div>
                    <div className="text-xs font-mono text-text-secondary tabular-nums">
                      {fmtNum(effectiveTargetRow.exactPct, 2)} pt{' '}
                      <span
                        className={
                          isDefenseMode ? 'text-emerald-400' : 'text-amber-300'
                        }
                      >
                        ({isDefenseMode
                          ? `+${fmtNum(defenseLeadPct, 2)} pt ${isIt ? 'margine' : 'lead'}`
                          : `-${fmtNum(scoreGapPct, 2)} pt`})
                        </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Highlight Card */}
              <div className="lg:col-span-5 rounded-xl bg-amber-400/[0.08] border border-amber-400/30 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-amber-300">
                  <span className="inline-flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    {isDefenseMode
                      ? isIt
                        ? `Minaccia più veloce di ${effectiveTargetRow.name}`
                        : `Fastest threat from ${effectiveTargetRow.name}`
                      : isIt
                        ? 'Strada Singola Più Veloce'
                        : 'Fastest Single-Stat Path'}
                  </span>
                  {bestSingle?.achievableAlone && (
                    <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-200 tabular-nums">
                      ~{fmtHours(bestSingle.estimatedHours, isIt)}
                    </span>
                  )}
                </div>
                <div className="text-sm font-heading font-bold text-white tabular-nums">
                  {bestSingle && bestSingle.achievableAlone
                    ? `${formatMetricDelta(bestSingle.metric, bestSingle.deltaNeeded)} ${
                        isIt ? bestSingle.labelIt : bestSingle.labelEn
                      }`
                    : fastestCombo
                      ? `${isIt ? fastestCombo.titleIt : fastestCombo.titleEn} (~${fmtHours(
                          fastestCombo.estimatedHours,
                          isIt
                        )})`
                      : '—'}
                </div>
                <div className="text-[11px] font-mono text-text-secondary">
                  {bestSingle?.achievableAlone
                    ? isIt
                      ? `Rende ${fmtNum(bestSingle.ptsPerHour, 2)} pt/h alla pendenza attuale`
                      : `Yields ${fmtNum(bestSingle.ptsPerHour, 2)} pt/h at current slope`
                    : isIt
                      ? 'Serve combinare più statistiche per colmare il divario'
                      : 'Multi-stat combo required to close this rank gap'}
                </div>
              </div>
            </div>

            {/* Optional target selector when multiple players sit ahead */}
            {!isDefenseMode && aheadCandidates.length > 1 && (
              <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-text-muted mr-1">
                  {isIt ? 'Cambia bersaglio:' : 'Switch target:'}
                </span>
                {aheadCandidates.map((cand) => {
                  const active = cand.id === effectiveTargetRow.id;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => setSelectedTargetId(cand.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors cursor-pointer active:scale-[0.97] ${
                        active
                          ? 'bg-accent-cyan/15 border-accent-cyan/55 text-accent-cyan font-semibold'
                          : 'bg-white/[0.03] border-white/10 text-text-secondary hover:text-white'
                      }`}
                    >
                      <span>#{cand.rank}</span>
                      <span className="font-pixel text-[10px]">{cand.name}</span>
                      <span className="text-[10px] text-text-muted tabular-nums">
                        (-{fmtNum(Math.max(0, cand.exactPct - selectedRow.exactPct), 2)})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 02 // 7-CATEGORY HEAD-TO-HEAD BREAKDOWN */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-amber-300">
              02 //{' '}
              {isDefenseMode
                ? isIt
                  ? `Testa a Testa: ${effectiveTargetRow.name} (#2) vs ${selectedRow.name} (#1)`
                  : `Head-to-Head: ${effectiveTargetRow.name} (#2) vs ${selectedRow.name} (#1)`
                : isIt
                  ? `Testa a Testa 7 Categorie (${selectedRow.name} vs ${effectiveTargetRow.name})`
                  : `7-Metric Head-to-Head (${selectedRow.name} vs ${effectiveTargetRow.name})`}
            </h2>
            <span className="text-[11px] font-mono text-text-muted">
              {isIt
                ? 'Leva (+pt/h) indica dove √(val/max) rende di più adesso'
                : 'Leverage (+pt/h) shows highest marginal return right now'}
            </span>
          </div>

          <div className="rounded-2xl bg-[#0C1018]/95 border border-white/10 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-wider text-text-muted">
                  <th className="py-3 px-4">{isIt ? 'Categoria' : 'Category'}</th>
                  <th className="py-3 px-3 text-right">{isIt ? 'Peso' : 'Weight'}</th>
                  <th className="py-3 px-3 text-right">
                    {isDefenseMode ? effectiveTargetRow.name : selectedRow.name}
                  </th>
                  <th className="py-3 px-3 text-right">
                    {isDefenseMode ? selectedRow.name : effectiveTargetRow.name}
                  </th>
                  <th className="py-3 px-3 text-right">{isIt ? 'Delta Punti' : 'Point Gap'}</th>
                  <th className="py-3 px-4 text-right">{isIt ? 'Leva (+pt / 1h)' : 'Leverage (+pt / 1h)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs font-mono">
                {categoryBreakdown.map((row) => {
                  const positive = row.pointDiff >= 0;
                  const valFmt = (v: number) =>
                    row.key === 'playTimeHours' ||
                    row.key === 'distanceKm' ||
                    row.key === 'survival'
                      ? `${fmtNum(v, 1)}${row.unit ? ` ${row.unit}` : ''}`
                      : fmtNum(Math.round(v));

                  return (
                    <tr key={row.key} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="font-sans font-medium text-text-primary">
                          {isIt ? row.labelIt : row.labelEn}
                        </div>
                        <div className="text-[10px] text-text-muted tabular-nums">
                          {fmtNum(row.playerShareOfMaxPct, 1)}% {isIt ? 'del max' : 'of max'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right text-text-muted tabular-nums">
                        {row.weightPct}%
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        <div className="text-text-primary">{valFmt(row.playerValue)}</div>
                        <div className="text-[10px] text-amber-300">
                          {fmtNum(row.playerPoints, 2)} pt
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        <div className="text-text-secondary">{valFmt(row.targetValue)}</div>
                        <div className="text-[10px] text-accent-cyan">
                          {fmtNum(row.targetPoints, 2)} pt
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                            positive
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                              : 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                          }`}
                        >
                          {positive ? '+' : ''}
                          {fmtNum(row.pointDiff, 2)} pt
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <div className="text-emerald-300 font-semibold">
                          +{fmtNum(row.ptsPerHourGain, 2)} pt/h
                        </div>
                        <div className="text-[10px] text-text-muted">
                          {row.oneHourDeltaLabel}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 03 // STRATEGIES + RATE CALIBRATION */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-amber-300">
              03 //{' '}
              {isDefenseMode
                ? isIt
                  ? `Scenari di Rimonta per ${effectiveTargetRow.name} → #1`
                  : `Catch-Up Scenarios for ${effectiveTargetRow.name} → #1`
                : isIt
                  ? `Strategie di Sorpasso (${selectedRow.name} → #${effectiveTargetRow.rank})`
                  : `Overtake Strategies (${selectedRow.name} → #${effectiveTargetRow.rank})`}
            </h2>

            <button
              type="button"
              onClick={() => setShowRatesPanel((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-mono text-text-secondary hover:text-white transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
              <span>{isIt ? 'Taratura Velocità Farm' : 'Farm Rate Settings'}</span>
              {showRatesPanel ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Collapsible Rate Settings */}
          {showRatesPanel && (
            <div className="rounded-2xl bg-[#0C1018]/95 border border-amber-400/25 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-text-secondary">
                  {isIt
                    ? 'Personalizza la resa oraria delle tue farm sul server:'
                    : 'Customize your hourly Technical SMP rates:'}
                </span>
                <button
                  type="button"
                  onClick={() => setRates(DEFAULT_GRIND_RATES)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-300 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  {
                    key: 'blocksPlacedPerHour' as const,
                    label: isIt ? 'Blocchi piazzati/h' : 'Blocks placed/h',
                  },
                  {
                    key: 'blocksMinedPerHour' as const,
                    label: isIt ? 'Blocchi rotti/h' : 'Blocks mined/h',
                  },
                  {
                    key: 'mobKillsPerHour' as const,
                    label: isIt ? 'Mob/h' : 'Mob kills/h',
                  },
                  {
                    key: 'distanceKmPerHour' as const,
                    label: 'Km/h',
                  },
                  {
                    key: 'bedrockRemovedPerHour' as const,
                    label: isIt ? 'Bedrock rotta/h' : 'Bedrock/h',
                  },
                ].map((field) => (
                  <label key={field.key} className="block space-y-1">
                    <span className="block text-[10px] font-mono uppercase text-text-muted">
                      {field.label}
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={rates[field.key]}
                      onChange={(e) => {
                        const n = Math.max(1, Number(e.target.value) || 1);
                        setRates((prev) => ({ ...prev, [field.key]: n }));
                      }}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#070A0F] border border-white/15 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-amber-300"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Smart Combos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {smartCombos.map((combo, idx) => {
              const items: Array<{ label: string; value: string; tone: string }> = [];
              if (combo.deltas.blocksPlaced > 0) {
                items.push({
                  label: isIt ? 'Piazzati' : 'Placed',
                  value: `+${fmtNum(combo.deltas.blocksPlaced)}`,
                  tone: 'text-amber-300 border-amber-400/35 bg-amber-400/10',
                });
              }
              if (combo.deltas.blocksMined > 0) {
                items.push({
                  label: isIt ? 'Rotti' : 'Mined',
                  value: `+${fmtNum(combo.deltas.blocksMined)}`,
                  tone: 'text-cyan-300 border-cyan-400/35 bg-cyan-400/10',
                });
              }
              if (combo.deltas.mobKills > 0) {
                items.push({
                  label: 'Mob',
                  value: `+${fmtNum(combo.deltas.mobKills)}`,
                  tone: 'text-purple-300 border-purple-400/35 bg-purple-400/10',
                });
              }
              if (combo.deltas.distanceKm > 0) {
                items.push({
                  label: isIt ? 'Distanza' : 'Distance',
                  value: `+${fmtNum(combo.deltas.distanceKm, 1)} km`,
                  tone: 'text-teal-300 border-teal-400/35 bg-teal-400/10',
                });
              }
              if (combo.deltas.playTimeHours > 0) {
                items.push({
                  label: 'Playtime',
                  value: `+${fmtNum(combo.deltas.playTimeHours, 1)} h`,
                  tone: 'text-sky-300 border-sky-400/35 bg-sky-400/10',
                });
              }
              if (combo.deltas.bedrockRemoved > 0) {
                items.push({
                  label: 'Bedrock',
                  value: `+${fmtNum(combo.deltas.bedrockRemoved)}`,
                  tone: 'text-indigo-300 border-indigo-400/35 bg-indigo-400/10',
                });
              }

              return (
                <div
                  key={combo.id}
                  className={`rounded-2xl p-4 sm:p-5 border flex flex-col justify-between gap-4 ${
                    idx === 0
                      ? 'bg-[#0C1018]/95 border-amber-400/40'
                      : 'bg-[#0C1018]/95 border-white/10'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Flame
                            className={`w-4 h-4 ${
                              idx === 0 ? 'text-amber-300' : 'text-accent-cyan'
                            }`}
                          />
                          <h3 className="text-sm sm:text-base font-heading font-bold text-white">
                            {isIt ? combo.titleIt : combo.titleEn}
                          </h3>
                        </div>
                        <p className="text-xs text-text-secondary mt-1">
                          {isIt ? combo.subtitleIt : combo.subtitleEn}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 shrink-0 tabular-nums">
                        ~{fmtHours(combo.estimatedHours, isIt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {items.map((chip) => (
                        <span
                          key={chip.label}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums ${chip.tone}`}
                        >
                          <span className="opacity-75">{chip.label}:</span>
                          <span className="font-semibold">{chip.value}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
                    <div className="text-[11px] font-mono text-text-muted tabular-nums">
                      {fmtNum(combo.projectedScore, 1)} pt vs {fmtNum(combo.targetScore, 1)} pt ·{' '}
                      <span
                        className={
                          combo.overtakesTarget ? 'text-emerald-300' : 'text-amber-300'
                        }
                      >
                        {combo.overtakesTarget
                          ? isIt
                            ? 'Sorpasso garantito'
                            : 'Overtake verified'
                          : isIt
                            ? 'Avvicinamento massimo'
                            : 'Max progress'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => loadScenarioIntoSimulator(combo.deltas)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-xs font-mono font-semibold text-amber-200 transition-colors cursor-pointer active:scale-[0.97]"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {isDefenseMode
                          ? isIt
                            ? `Simula attacco di ${effectiveTargetRow.name}`
                            : `Simulate ${effectiveTargetRow.name}`
                          : isIt
                            ? 'Carica nel Simulatore'
                            : 'Load in Simulator'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 6 Solo Stat Paths */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {soloPaths.map((path, idx) => {
              const Icon =
                path.metric === 'blocksPlaced'
                  ? Hammer
                  : path.metric === 'blocksMined'
                    ? Pickaxe
                    : path.metric === 'mobKills'
                      ? Swords
                      : path.metric === 'distanceKm'
                        ? Footprints
                        : path.metric === 'bedrockRemoved'
                          ? Layers
                          : Clock;

              const isTopSpeed = idx === 0 && path.achievableAlone;

              return (
                <div
                  key={path.metric}
                  className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                    isTopSpeed
                      ? 'bg-[#0C1018]/95 border-emerald-400/45'
                      : 'bg-[#0C1018]/90 border-white/10'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-text-secondary">
                        <Icon className="w-3.5 h-3.5 text-amber-300" />
                        <span>{isIt ? path.labelIt : path.labelEn}</span>
                      </span>
                      {isTopSpeed && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                          Top 1
                        </span>
                      )}
                    </div>

                    {path.achievableAlone ? (
                      <>
                        <div className="text-lg font-heading font-bold text-white tabular-nums">
                          {formatMetricDelta(path.metric, path.deltaNeeded)}
                        </div>
                        <div className="text-[11px] font-mono text-text-muted tabular-nums space-y-0.5">
                          <div>
                            {isIt ? 'Nuovo tot:' : 'New total:'}{' '}
                            <span className="text-text-secondary">
                              {path.metric === 'playTimeHours' ||
                              path.metric === 'distanceKm'
                                ? `${fmtNum(path.newTotal, 1)} ${path.unit}`
                                : fmtNum(Math.round(path.newTotal))}
                            </span>
                          </div>
                          <div>
                            ETA:{' '}
                            <span className="text-amber-300 font-semibold">
                              ~{fmtHours(path.estimatedHours, isIt)}
                            </span>
                          </div>
                          <div>
                            {isIt ? 'Resa:' : 'Rate:'}{' '}
                            <span className="text-emerald-300">
                              +{fmtNum(path.ptsPerHour, 2)} pt/h
                            </span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs font-mono font-semibold text-rose-300">
                          {isIt ? 'Non basta da solo' : 'Not enough solo'}
                        </div>
                        <div className="text-[11px] font-mono text-text-muted tabular-nums">
                          Max: +{fmtNum(path.maxGainPossible, 2)} pt
                        </div>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!path.achievableAlone}
                    onClick={() => loadScenarioIntoSimulator(path.deltas)}
                    className={`w-full py-1.5 rounded-lg text-[11px] font-mono border transition-colors ${
                      path.achievableAlone
                        ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/15 text-text-primary cursor-pointer active:scale-[0.97]'
                        : 'bg-white/[0.02] border-white/[0.05] text-text-muted opacity-50 cursor-not-allowed'
                    }`}
                  >
                    {isIt ? 'Simula' : 'Simulate'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 04 // LIVE WHAT-IF SIMULATOR + DEATH PENALTY */}
        <section id="secret-simulator-section" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-amber-300">
              04 // {isIt ? 'Simulatore Live "What-If" & Impatto Morti' : 'Live "What-If" Simulator & Death Penalty'}
            </h2>
            {hasActiveWhatIf && (
              <button
                type="button"
                onClick={() => setWhatIfDeltas(ZERO_DELTAS)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] font-mono text-amber-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isIt ? 'Azzera Simulatore' : 'Reset Simulator'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Controls */}
            <div className="lg:col-span-7 rounded-2xl bg-[#0C1018]/95 border border-white/10 p-5 space-y-4">
              {sliderConfigs.map((cfg) => {
                const val = whatIfDeltas[cfg.key];
                return (
                  <div key={cfg.key} className="space-y-2 pb-3 border-b border-white/[0.06] last:border-b-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`sim-${cfg.key}`}
                        className="text-xs font-mono text-text-primary"
                      >
                        {isIt ? cfg.labelIt : cfg.labelEn}
                      </label>

                      <div className="flex items-center gap-1.5">
                        {cfg.nudges.map((n) => (
                          <button
                            key={n.label}
                            type="button"
                            onClick={() =>
                              setWhatIfDeltas((prev) => ({
                                ...prev,
                                [cfg.key]: Math.round((prev[cfg.key] + n.add) * 10) / 10,
                              }))
                            }
                            className="px-2 py-0.5 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10px] font-mono text-text-secondary hover:text-white cursor-pointer"
                          >
                            {n.label}
                          </button>
                        ))}
                        <input
                          id={`sim-input-${cfg.key}`}
                          type="number"
                          min={0}
                          step={cfg.step}
                          value={val}
                          onChange={(e) => {
                            const num = Math.max(0, Number(e.target.value) || 0);
                            setWhatIfDeltas((prev) => ({
                              ...prev,
                              [cfg.key]: num,
                            }));
                          }}
                          className={`w-24 px-2 py-1 rounded bg-[#070A0F] border border-white/15 text-right text-xs font-mono font-bold tabular-nums focus:outline-none focus:border-amber-300 ${cfg.accentText}`}
                        />
                      </div>
                    </div>

                    <input
                      id={`sim-${cfg.key}`}
                      type="range"
                      min={0}
                      max={Math.max(cfg.max, val)}
                      step={cfg.step}
                      value={val}
                      onChange={(e) => {
                        const num = Math.max(0, Number(e.target.value) || 0);
                        setWhatIfDeltas((prev) => ({
                          ...prev,
                          [cfg.key]: num,
                        }));
                      }}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>

            {/* Right Projection + Live Reordered Table + Death Alert */}
            <div className="lg:col-span-5 space-y-4">
              {/* Live Projection Box */}
              <div
                className={`rounded-2xl p-5 border space-y-4 ${
                  whatIfEval.overtakesTarget
                    ? 'bg-emerald-500/[0.09] border-emerald-400/50'
                    : 'bg-[#0C1018]/95 border-amber-400/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                    {isIt ? `Proiezione per ${selectedRow.name}` : `Projection for ${selectedRow.name}`}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold tabular-nums border ${
                      whatIfEval.playerRank < selectedRow.rank
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : whatIfEval.playerRank > selectedRow.rank
                          ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                          : 'bg-white/[0.06] border-white/15 text-text-primary'
                    }`}
                  >
                    #{selectedRow.rank} → #{whatIfEval.playerRank}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-3xl font-heading font-bold text-white tabular-nums">
                      {fmtNum(whatIfEval.playerExactPct, 2)} pt
                    </div>
                    <div className="text-xs font-mono text-text-secondary tabular-nums mt-0.5">
                      {isIt ? 'Base:' : 'Baseline:'}{' '}
                      {fmtNum(whatIfEval.baselinePlayerExactPct, 2)} pt{' '}
                      <span
                        className={
                          whatIfEval.playerExactPct >= whatIfEval.baselinePlayerExactPct
                            ? 'text-emerald-300'
                            : 'text-rose-400'
                        }
                      >
                        ({whatIfEval.playerExactPct >= whatIfEval.baselinePlayerExactPct ? '+' : ''}
                        {fmtNum(
                          whatIfEval.playerExactPct - whatIfEval.baselinePlayerExactPct,
                          2
                        )}{' '}
                        pt)
                      </span>
                    </div>
                  </div>

                  <div className="text-right font-mono text-xs tabular-nums">
                    {isDefenseMode ? (
                      <div className="text-emerald-300">
                        +{fmtNum(Math.max(0, whatIfEval.playerExactPct - whatIfEval.targetExactPct), 2)} pt{' '}
                        {isIt ? 'su #2' : 'over #2'}
                      </div>
                    ) : whatIfEval.overtakesTarget ? (
                      <div className="text-emerald-300 font-bold">
                        {isIt ? 'SORPASSO RIUSCITO!' : 'TARGET OVERTAKEN!'}
                      </div>
                    ) : (
                      <div className="text-amber-300">
                        {isIt ? 'Mancano' : 'Gap'}: {fmtNum(whatIfEval.gapAfter, 2)} pt
                      </div>
                    )}
                    <div className="text-[10px] text-text-muted mt-0.5">
                      vs {effectiveTargetRow.name} ({fmtNum(whatIfEval.targetExactPct, 2)} pt)
                    </div>
                  </div>
                </div>

                {/* Live Mini Roster Ordering */}
                <div className="space-y-1.5 pt-3 border-t border-white/10">
                  {whatIfEval.rankedList.slice(0, 6).map((r) => {
                    const isMe = r.id === selectedRow.id;
                    const isTgt = r.id === effectiveTargetRow.id;
                    return (
                      <div
                        key={r.id}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums ${
                          isMe
                            ? 'bg-amber-400/20 border border-amber-300/50 text-white font-semibold'
                            : isTgt
                              ? 'bg-cyan-400/10 border border-cyan-400/35 text-cyan-200'
                              : 'bg-white/[0.02] text-text-secondary'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 text-text-muted">#{r.rank}</span>
                          <span className="font-pixel text-[11px] truncate">
                            {r.name}
                          </span>
                        </div>
                        <span>{fmtNum(r.exactPct, 2)} pt</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Death Penalty Warning Card */}
              <div className="rounded-2xl bg-rose-500/[0.06] border border-rose-400/30 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-rose-300 uppercase tracking-wider">
                    {deathImpact.causesRankDrop ? (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {isIt ? 'Alert Penalità Morti' : 'Death Penalty Alert'}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-rose-200 tabular-nums">
                    -1 morte = -{fmtNum(deathImpact.lossOneDeath, 2)} pt
                  </span>
                </div>

                <p className="text-xs text-text-secondary leading-relaxed">
                  {deathImpact.causesRankDrop && deathImpact.overtakenByName
                    ? isIt
                      ? `Attenzione: morire 1 sola volta ti fa perdere il posto contro ${deathImpact.overtakenByName}!`
                      : `Warning: 1 single death drops your rank behind ${deathImpact.overtakenByName}!`
                    : isIt
                      ? `1 morte riduce il tuo rapporto sopravvivenza da ${fmtNum(
                          deathImpact.baselineSurvivalRatio,
                          1
                        )} a ${fmtNum(deathImpact.afterOneDeathSurvivalRatio, 1)} h/m (-${fmtNum(
                          deathImpact.lossThreeDeaths,
                          2
                        )} pt con 3 morti).`
                      : `1 death drops your survival ratio from ${fmtNum(
                          deathImpact.baselineSurvivalRatio,
                          1
                        )} to ${fmtNum(deathImpact.afterOneDeathSurvivalRatio, 1)} h/d (-${fmtNum(
                          deathImpact.lossThreeDeaths,
                          2
                        )} pt at 3 deaths).`}
                </p>

                {deathImpact.lossOneDeath > 0.001 && (
                  <div className="text-[11px] font-mono text-rose-200/90 pt-1 border-t border-rose-400/20 tabular-nums">
                    {isIt ? 'Costo per recuperare 1 morte:' : 'Cost to recover 1 death:'}{' '}
                    <span className="text-white font-semibold">
                      +{fmtNum(deathImpact.recoveryPlacedBlocks)}{' '}
                      {isIt ? 'piazzati' : 'placed'}
                    </span>{' '}
                    {isIt ? 'oppure' : 'or'}{' '}
                    <span className="text-white font-semibold">
                      +{fmtNum(deathImpact.recoveryPlaytimeHours, 1)} h AFK
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </section>
  );
};

export const SecretRankLabPage: React.FC = () => {
  if (!isSecretLabUnlocked()) {
    return <Navigate to="/" replace />;
  }
  return <SecretRankLabConsole />;
};

export default SecretRankLabPage;
