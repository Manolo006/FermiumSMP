import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDownUp,
  ArrowLeft,
  Award,
  Box,
  Clock,
  Compass,
  Crown,
  Footprints,
  Hammer,
  HeartPulse,
  Info,
  Layers,
  Pickaxe,
  Radio,
  Search,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { MemberStatsModal } from '../components/ui/MemberStatsModal';
import {
  BlockTextureIcon,
  MobTextureIcon,
} from '../components/ui/MinecraftTextureIcon';
import { useSiteContent } from '../context/SiteContentContext';
import { getMemberSkinUrls } from '../data/members';
import { usePlayerStatsLive } from '../hooks/usePlayerStats';
import { useLanguage } from '../i18n/LanguageContext';
import type { MemberRoleGroup } from '../types';
import {
  buildAssetCatalog,
  formatStatNumber,
  GENERAL_METRIC_MAP,
  GENERAL_METRICS,
  type GeneralMetricKey,
  type LeaderboardMode,
  type LeaderboardRankedRow,
  rankRosterForSelection,
  resolveOfficialRoster,
} from '../utils/leaderboardQuery';
import {
  isSecretKeyword,
  SECRET_LAB_PATH,
  unlockSecretLab,
} from '../_secret_lab/secretGate';

type RoleFilter = 'all' | MemberRoleGroup;

const MODE_TABS: Array<{
  mode: LeaderboardMode;
  labelIt: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
}> = [
  {
    mode: 'general',
    labelIt: 'Generale',
    labelEn: 'General',
    icon: Trophy,
    activeClass: 'bg-accent-cyan text-[#061018] shadow-glow-cyan font-semibold',
  },
  {
    mode: 'mined_block',
    labelIt: 'Blocchi Scavati',
    labelEn: 'Blocks Mined',
    icon: Pickaxe,
    activeClass: 'bg-cyan-300 text-[#061018] shadow-glow-cyan font-semibold',
  },
  {
    mode: 'placed_block',
    labelIt: 'Blocchi Piazzati',
    labelEn: 'Blocks Placed',
    icon: Hammer,
    activeClass: 'bg-amber-300 text-[#181205] font-semibold',
  },
  {
    mode: 'killed_mob',
    labelIt: 'Mob Uccisi',
    labelEn: 'Mob Kills',
    icon: Swords,
    activeClass: 'bg-purple-400 text-[#140821] font-semibold',
  },
];

const METRIC_ICONS: Record<
  GeneralMetricKey,
  React.ComponentType<{ className?: string }>
> = {
  overall: Sparkles,
  playTimeHours: Clock,
  blocksMined: Pickaxe,
  blocksPlaced: Hammer,
  mobKills: Swords,
  distanceKm: Footprints,
  survival: HeartPulse,
  bedrockRemoved: Layers,
  deaths: Skull,
  carpetScore: Award,
};

const ROLE_STYLES: Record<
  MemberRoleGroup,
  { badge: string; dot: string; label: string }
> = {
  owner: {
    badge: 'bg-role-owner/15 border-role-owner/40 text-role-owner',
    dot: 'bg-role-owner',
    label: 'Owner',
  },
  member: {
    badge: 'bg-role-member/15 border-role-member/40 text-role-member',
    dot: 'bg-role-member',
    label: 'Member',
  },
  trial: {
    badge: 'bg-role-trial/15 border-role-trial/40 text-role-trial',
    dot: 'bg-role-trial',
    label: 'Trial',
  },
};

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return 'bg-amber-400/20 border-amber-300/65 text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.28)]';
  }
  if (rank === 2) return 'bg-slate-300/15 border-slate-300/45 text-slate-200';
  if (rank === 3) return 'bg-orange-500/15 border-orange-400/45 text-orange-300';
  return 'bg-white/[0.04] border-white/10 text-text-muted';
}

function formatRelativeTime(ms: number | null, isIt: boolean): string {
  if (!ms) return isIt ? 'Dati statici / cache' : 'Cached / fallback data';
  const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (sec < 60) return isIt ? 'Aggiornato ora' : 'Updated just now';
  const min = Math.round(sec / 60);
  if (min < 60) return isIt ? `${min} min fa` : `${min}m ago`;
  const hrs = Math.round(min / 60);
  return isIt ? `${hrs}h fa` : `${hrs}h ago`;
}

function parseModeParam(raw: string | null): LeaderboardMode {
  if (
    raw === 'general' ||
    raw === 'mined_block' ||
    raw === 'placed_block' ||
    raw === 'killed_mob'
  ) {
    return raw;
  }
  return 'general';
}

function parseMetricParam(raw: string | null): GeneralMetricKey {
  if (raw && GENERAL_METRIC_MAP.has(raw as GeneralMetricKey)) {
    return raw as GeneralMetricKey;
  }
  return 'overall';
}

const PlayerBustAvatar: React.FC<{
  name: string;
  uuid?: string;
  sizeClass?: string;
  className?: string;
}> = ({ name, uuid, sizeClass = 'w-10 h-10', className = '' }) => {
  const candidates = useMemo(() => getMemberSkinUrls(name, 'bust', uuid), [name, uuid]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [name, uuid]);

  const src = candidates[idx];
  return (
    <div
      className={`${sizeClass} rounded-xl bg-[#0D1219] border border-white/10 overflow-hidden flex items-end justify-center shrink-0 ${className}`}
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
        <span className="text-xs font-mono text-text-muted self-center">
          {name.slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  );
};

export const LeaderboardPage: React.FC = () => {
  const { lang } = useLanguage();
  const isIt = lang === 'it';
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { members } = useSiteContent();
  const { stats: liveStats, updatedAtMs, source } = usePlayerStatsLive();

  const [mode, setMode] = useState<LeaderboardMode>(() =>
    parseModeParam(searchParams.get('mode'))
  );
  const [generalMetric, setGeneralMetric] = useState<GeneralMetricKey>(() =>
    parseMetricParam(searchParams.get('metric'))
  );
  const [deathsAscending, setDeathsAscending] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string>(
    () => searchParams.get('item')?.trim().toLowerCase() ?? ''
  );
  const [assetSearch, setAssetSearch] = useState('');
  const [playerSearch, setPlayerSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [selectedModalMemberId, setSelectedModalMemberId] = useState<string | null>(
    null
  );

  // Sync URL query params for clean bookmarking
  useEffect(() => {
    const next = new URLSearchParams();
    next.set('mode', mode);
    if (mode === 'general') {
      next.set('metric', generalMetric);
    } else if (selectedItemId) {
      next.set('item', selectedItemId);
    }
    setSearchParams(next, { replace: true });
  }, [mode, generalMetric, selectedItemId, setSearchParams]);

  const {
    roster,
    maxCarpetScore,
    maxBlocksMined,
  } = useMemo(() => resolveOfficialRoster(members, liveStats), [members, liveStats]);

  // Precompute catalogs for each detailed mode
  const assetCatalog = useMemo(() => {
    if (mode === 'general') return [];
    return buildAssetCatalog(roster, mode);
  }, [roster, mode]);

  // Ensure selectedItemId resolves cleanly inside active catalog
  const activeAsset = useMemo(() => {
    if (mode === 'general' || assetCatalog.length === 0) return null;
    const found = assetCatalog.find((item) => item.id === selectedItemId);
    return found ?? assetCatalog[0];
  }, [mode, assetCatalog, selectedItemId]);

  useEffect(() => {
    if (mode !== 'general' && activeAsset && activeAsset.id !== selectedItemId) {
      setSelectedItemId(activeAsset.id);
    }
  }, [mode, activeAsset, selectedItemId]);

  const filteredAssetCatalog = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    if (!q) return assetCatalog;
    return assetCatalog.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)
    );
  }, [assetCatalog, assetSearch]);

  const rankingResult = useMemo(() => {
    if (mode === 'general') {
      return rankRosterForSelection(roster, {
        mode: 'general',
        metric: generalMetric,
        ascending: deathsAscending,
      });
    }
    if (!activeAsset) {
      return { rows: [], totalSum: 0, leaderValue: 0 };
    }
    return rankRosterForSelection(roster, {
      mode,
      assetId: activeAsset.id,
    });
  }, [roster, mode, generalMetric, deathsAscending, activeAsset]);

  const activeMetricMeta = useMemo(
    () => GENERAL_METRIC_MAP.get(generalMetric) ?? GENERAL_METRICS[0],
    [generalMetric]
  );

  // Filter visible rows by role + player search
  const visibleRows = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return rankingResult.rows.filter((row) => {
      if (roleFilter !== 'all' && row.entry.member.roleGroup !== roleFilter) {
        return false;
      }
      if (q && !row.entry.member.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rankingResult.rows, roleFilter, playerSearch]);

  const showPodium =
    visibleRows.length >= 3 &&
    rankingResult.leaderValue > 0 &&
    playerSearch.trim().length === 0 &&
    roleFilter === 'all';

  const podiumRows: LeaderboardRankedRow[] = showPodium
    ? [visibleRows[1], visibleRows[0], visibleRows[2]]
    : [];

  const handlePlayerSearchChange = (value: string) => {
    if (isSecretKeyword(value)) {
      setPlayerSearch('');
      unlockSecretLab();
      navigate(SECRET_LAB_PATH);
      return;
    }
    setPlayerSearch(value);
  };

  const formatRowValue = (val: number): string => {
    if (mode === 'general') {
      return activeMetricMeta.formatValue(val, isIt);
    }
    return formatStatNumber(val);
  };

  const formatMetricSummary = (val: number): string => {
    if (mode === 'general') {
      if (generalMetric === 'overall' || generalMetric === 'survival') {
        return activeMetricMeta.formatValue(Math.round(val * 10) / 10, isIt);
      }
      return activeMetricMeta.formatValue(
        generalMetric === 'playTimeHours' || generalMetric === 'distanceKm'
          ? Math.round(val * 10) / 10
          : Math.round(val),
        isIt
      );
    }
    return formatStatNumber(Math.round(val));
  };

  const barGradientClass =
    mode === 'general'
      ? activeMetricMeta.barGradient
      : mode === 'mined_block'
        ? 'from-cyan-600 via-accent-cyan to-teal-300'
        : mode === 'placed_block'
          ? 'from-amber-600 via-amber-400 to-yellow-300'
          : 'from-purple-600 via-purple-400 to-fuchsia-400';

  const activeAccentText =
    mode === 'general'
      ? activeMetricMeta.accentText
      : mode === 'mined_block'
        ? 'text-accent-cyan'
        : mode === 'placed_block'
          ? 'text-amber-300'
          : 'text-purple-300';

  const activeModalIdx = useMemo(() => {
    if (!selectedModalMemberId || visibleRows.length === 0) return null;
    const idx = visibleRows.findIndex(
      (r) => r.entry.member.id === selectedModalMemberId
    );
    return idx >= 0 ? idx : null;
  }, [selectedModalMemberId, visibleRows]);

  const modalEntry = activeModalIdx !== null ? visibleRows[activeModalIdx]?.entry : null;

  const avgValue =
    rankingResult.rows.length > 0
      ? rankingResult.totalSum / rankingResult.rows.length
      : 0;

  return (
    <section className="relative min-h-screen pt-28 pb-24 overflow-hidden">
      {/* Background atmosphere matching main Fermium design system */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] ambient-hero-glow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] tech-grid-fade opacity-75"
      />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Top bar + Title */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-mono text-text-secondary hover:text-text-primary transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isIt ? 'Torna alla Home' : 'Back Home'}</span>
              </Link>
              <Badge variant="cyan">
                {isIt ? 'TELEMETRIA ROSTER UFFICIALE' : 'OFFICIAL ROSTER TELEMETRY'}
              </Badge>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-white/[0.04] border border-white/10 text-text-secondary">
                <Radio
                  className={`w-3 h-3 ${
                    source === 'firestore'
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                />
                <span>{formatRelativeTime(updatedAtMs, isIt)}</span>
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-heading font-bold tracking-tight text-text-primary">
              {isIt ? 'Classifica ' : 'Fermium '}
              <span className="text-accent-cyan">
                {isIt ? 'Fermium SMP' : 'Leaderboard'}
              </span>
            </h1>

            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              {isIt
                ? 'Confronta tutti i membri ufficiali su indice Overall, playtime, blocchi rotti o piazzati e mob uccisi — fino al singolo blocco o mob.'
                : 'Compare every official member across Overall index, playtime, specific mined/placed blocks, and mob kills.'}
            </p>
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
            <div className="glass-panel rounded-2xl px-3.5 py-2.5 min-w-[96px]">
              <div className="text-[10px] font-mono uppercase tracking-wider text-text-muted">
                {isIt ? 'Membri' : 'Roster'}
              </div>
              <div className="text-lg sm:text-xl font-heading font-bold text-text-primary tabular-nums mt-0.5">
                {roster.length}
              </div>
            </div>
            <div className="glass-panel rounded-2xl px-3.5 py-2.5 min-w-[116px]">
              <div className="text-[10px] font-mono uppercase tracking-wider text-text-muted">
                {isIt ? 'Totale / Somma' : 'Roster Sum'}
              </div>
              <div
                className={`text-lg sm:text-xl font-heading font-bold tabular-nums mt-0.5 ${activeAccentText}`}
              >
                {generalMetric === 'overall' && mode === 'general'
                  ? `${formatStatNumber(avgValue, 1)} pt avg`
                  : formatMetricSummary(rankingResult.totalSum)}
              </div>
            </div>
            <div className="glass-panel rounded-2xl px-3.5 py-2.5 min-w-[116px]">
              <div className="text-[10px] font-mono uppercase tracking-wider text-text-muted">
                Leader #1
              </div>
              <div className="text-sm sm:text-base font-pixel text-amber-300 truncate max-w-[120px] mt-1">
                {rankingResult.rows[0]?.entry.member.name ?? '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Control Dock */}
        <div className="glass-panel border-gradient-cyan rounded-2xl p-4 sm:p-5 space-y-5">
          {/* Row 1: Primary Mode Tabs + Player Filter Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label={isIt ? 'Modalità classifica' : 'Leaderboard mode'}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            >
              {MODE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.mode;
                return (
                  <button
                    key={tab.mode}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setMode(tab.mode);
                      setAssetSearch('');
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-mono transition-[background-color,color,border-color,box-shadow,transform] duration-150 ease-out-Quart cursor-pointer active:scale-[0.97] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan/80 ${
                      active
                        ? tab.activeClass
                        : 'bg-white/[0.04] text-text-secondary border border-white/10 hover:text-text-primary hover:bg-white/[0.08]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{isIt ? tab.labelIt : tab.labelEn}</span>
                  </button>
                );
              })}
            </div>

            {/* Player search input */}
            <div className="relative w-full lg:w-64 shrink-0">
              <label htmlFor="leaderboard-player-search" className="sr-only">
                {isIt ? 'Cerca giocatore' : 'Search player'}
              </label>
              <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="leaderboard-player-search"
                type="text"
                value={playerSearch}
                onChange={(e) => handlePlayerSearchChange(e.target.value)}
                placeholder={isIt ? 'Cerca giocatore...' : 'Filter player...'}
                className="w-full pl-10 pr-8 py-2 rounded-xl bg-[#0D1219]/90 border border-white/10 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-cyan/60 transition-colors"
              />
              {playerSearch && (
                <button
                  type="button"
                  onClick={() => setPlayerSearch('')}
                  aria-label={isIt ? 'Pulisci ricerca' : 'Clear search'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="h-px bg-white/[0.07]" aria-hidden="true" />

          {/* Row 2: Contextual Picker */}
          {mode === 'general' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {GENERAL_METRICS.map((m) => {
                  const Icon = METRIC_ICONS[m.key];
                  const active = generalMetric === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setGeneralMetric(m.key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono transition-[background-color,color,border-color,transform] duration-150 cursor-pointer active:scale-[0.97] ${
                        active
                          ? `${m.badgeBg} border`
                          : 'bg-white/[0.03] border border-white/[0.08] text-text-secondary hover:text-text-primary hover:bg-white/[0.07]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{isIt ? m.labelIt : m.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-text-secondary">
                <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-text-muted">
                  <Compass className="w-3.5 h-3.5 text-accent-cyan shrink-0" />
                  <span>
                    {isIt ? activeMetricMeta.shortDescIt : activeMetricMeta.shortDescEn}
                  </span>
                </p>

                {activeMetricMeta.allowSortFlip && (
                  <button
                    type="button"
                    onClick={() => setDeathsAscending((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-[11px] font-mono text-text-primary transition-colors cursor-pointer active:scale-[0.97]"
                  >
                    <ArrowDownUp className="w-3.5 h-3.5 text-rose-400" />
                    <span>
                      {deathsAscending
                        ? isIt
                          ? 'Ordine: Meno morti prima'
                          : 'Order: Fewest deaths first'
                        : isIt
                          ? 'Ordine: Più morti prima'
                          : 'Order: Most deaths first'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {assetCatalog.length > 0 ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {activeAsset &&
                        (mode === 'killed_mob' ? (
                          <MobTextureIcon
                            mobId={activeAsset.id}
                            label={activeAsset.label}
                            sizeClass="w-8 h-8"
                          />
                        ) : (
                          <BlockTextureIcon
                            blockId={activeAsset.id}
                            label={activeAsset.label}
                            sizeClass="w-8 h-8"
                          />
                        ))}
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-text-muted">
                          {mode === 'killed_mob'
                            ? isIt
                              ? 'Mob Selezionato'
                              : 'Selected Mob'
                            : mode === 'placed_block'
                              ? isIt
                                ? 'Blocco Piazzato Selezionato'
                                : 'Selected Placed Block'
                              : isIt
                                ? 'Blocco Scavato Selezionato'
                                : 'Selected Mined Block'}
                        </div>
                        <div className="text-sm sm:text-base font-heading font-semibold text-text-primary flex items-center gap-2">
                          <span className="truncate">{activeAsset?.label}</span>
                          {activeAsset && (
                            <span className="text-xs font-mono text-text-muted tabular-nums">
                              ({activeAsset.playerCount}/{roster.length}{' '}
                              {isIt ? 'giocatori' : 'players'})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <label htmlFor="asset-picker-search" className="sr-only">
                        {mode === 'killed_mob'
                          ? isIt
                            ? 'Cerca mob'
                            : 'Search mob'
                          : isIt
                            ? 'Cerca blocco (es. piston, stone)'
                            : 'Search block (e.g. piston, stone)'}
                      </label>
                      <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="asset-picker-search"
                        type="text"
                        value={assetSearch}
                        onChange={(e) => setAssetSearch(e.target.value)}
                        placeholder={
                          mode === 'killed_mob'
                            ? isIt
                              ? 'Cerca mob (es. enderman, piglin)...'
                              : 'Search mob...'
                            : isIt
                              ? 'Cerca blocco (es. piston, deepslate)...'
                              : 'Search block (e.g. piston, stone)...'
                        }
                        className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#0D1219]/90 border border-white/10 text-xs font-mono text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-cyan/60"
                      />
                      {assetSearch && (
                        <button
                          type="button"
                          onClick={() => setAssetSearch('')}
                          aria-label={isIt ? 'Reset ricerca blocco' : 'Clear block filter'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-text-muted hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Visual Asset Chips Grid */}
                  {filteredAssetCatalog.length > 0 ? (
                    <div className="max-h-48 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                      {filteredAssetCatalog.map((item) => {
                        const isSelected = activeAsset?.id === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => setSelectedItemId(item.id)}
                            className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition-[background-color,border-color,transform] duration-150 cursor-pointer active:scale-[0.97] ${
                              isSelected
                                ? 'bg-accent-cyan/15 border-accent-cyan/55 shadow-[0_0_16px_rgba(34,211,238,0.16)]'
                                : 'bg-[#0D1219]/75 border-white/[0.08] hover:border-white/20 hover:bg-white/[0.05]'
                            }`}
                          >
                            {mode === 'killed_mob' ? (
                              <MobTextureIcon
                                mobId={item.id}
                                label={item.label}
                                sizeClass="w-7 h-7"
                              />
                            ) : (
                              <BlockTextureIcon
                                blockId={item.id}
                                label={item.label}
                                sizeClass="w-7 h-7"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-mono font-medium text-text-primary truncate">
                                {item.label}
                              </div>
                              <div className="text-[10px] font-mono text-text-muted tabular-nums">
                                {formatStatNumber(item.totalCount)}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs font-mono text-text-muted py-3 text-center">
                      {isIt
                        ? `Nessun risultato per "${assetSearch}".`
                        : `No matching entry for "${assetSearch}".`}
                    </p>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-5 flex items-start gap-3 text-xs font-mono text-amber-100/90">
                  <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-200">
                      {isIt
                        ? 'Catalogo Top 30 pronto per la mod server v1.3.0'
                        : 'Top 30 catalog ready for server mod v1.3.0'}
                    </p>
                    <p className="text-text-secondary leading-relaxed">
                      {isIt
                        ? 'I dati live attuali non includono ancora questa categoria dettagliata. Appena aggiorni le regole Firestore e il file fermium-status-1.3.0+mc26.2.jar sul server, tutti i blocchi piazzati e i mob uccisi appariranno qui automaticamente.'
                        : 'Live data does not include this breakdown yet. Once you publish the updated Firestore rules and swap to fermium-status-1.3.0+mc26.2.jar on the server, every placed block and killed mob will populate here automatically.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Row 3: Role Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {(['all', 'owner', 'member', 'trial'] as const).map((role) => {
                const active = roleFilter === role;
                const count =
                  role === 'all'
                    ? roster.length
                    : roster.filter((r) => r.member.roleGroup === role).length;
                if (role !== 'all' && count === 0) return null;
                return (
                  <button
                    key={role}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRoleFilter(role)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono transition-colors cursor-pointer active:scale-[0.97] ${
                      active
                        ? 'bg-white/15 border border-white/25 text-white font-semibold'
                        : 'bg-white/[0.03] border border-white/[0.07] text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {role !== 'all' && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${ROLE_STYLES[role].dot}`}
                      />
                    )}
                    <span>
                      {role === 'all'
                        ? isIt
                          ? 'Tutti i ruoli'
                          : 'All roles'
                        : ROLE_STYLES[role].label}
                    </span>
                    <span className="text-[10px] text-text-muted tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {mode !== 'general' && activeAsset && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-text-muted">
                <Layers className="w-3.5 h-3.5 text-accent-cyan" />
                <span>
                  {isIt
                    ? 'Copertura fino alla Top 30 personale di ogni membro'
                    : 'Backed by each member’s Top 30 telemetry'}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Top-3 Podium */}
        {showPodium && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-end pt-2">
            {podiumRows.map((row) => {
              const isFirst = row.rank === 1;
              const roleTheme = ROLE_STYLES[row.entry.member.roleGroup];
              const cardBorder = isFirst
                ? 'border-amber-300/45 shadow-[0_0_32px_-8px_rgba(251,191,36,0.3)] md:-translate-y-2'
                : row.rank === 2
                  ? 'border-slate-300/25'
                  : 'border-orange-400/25';

              return (
                <button
                  key={row.entry.member.id}
                  type="button"
                  onClick={() => setSelectedModalMemberId(row.entry.member.id)}
                  className={`group glass-panel rounded-2xl border ${cardBorder} p-5 flex flex-col items-center text-center relative overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out-Quart hover:-translate-y-1 cursor-pointer active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan/80 ${
                    isFirst ? 'order-1 md:order-2' : row.rank === 2 ? 'order-2 md:order-1' : 'order-3'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute -top-12 w-36 h-24 rounded-full blur-2xl pointer-events-none opacity-35 ${
                      isFirst
                        ? 'bg-amber-400'
                        : row.rank === 2
                          ? 'bg-slate-300'
                          : 'bg-orange-400'
                    }`}
                  />

                  <div className="relative w-full flex items-center justify-between mb-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold border tabular-nums ${getRankBadgeClass(
                        row.rank
                      )}`}
                    >
                      {isFirst && <Crown className="w-3 h-3" />}
                      <span>#{row.rank}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${roleTheme.badge}`}
                    >
                      {roleTheme.label}
                    </span>
                  </div>

                  <PlayerBustAvatar
                    name={row.entry.member.name}
                    uuid={row.entry.member.uuid}
                    sizeClass={isFirst ? 'w-24 h-24' : 'w-20 h-20'}
                    className="mb-3 bg-[#0B0F14]/90"
                  />

                  <div className="font-pixel text-base sm:text-lg text-text-primary tracking-tight">
                    {row.entry.member.name}
                  </div>

                  <div
                    className={`mt-1.5 text-xl sm:text-2xl font-heading font-bold tabular-nums ${
                      isFirst ? 'text-amber-300' : activeAccentText
                    }`}
                  >
                    {row.hasData ? formatRowValue(row.value) : '—'}
                  </div>

                  <div className="mt-1 text-[11px] font-mono text-text-muted tabular-nums">
                    {generalMetric === 'overall' && mode === 'general'
                      ? `Overall #${row.entry.overallRank} · Carpet ${formatStatNumber(
                          row.entry.stats.carpetScore
                        )}`
                      : row.hasData
                        ? `${formatStatNumber(row.shareOfRosterPct, 1)}% ${
                            isIt ? 'del server' : 'of server'
                          }`
                        : isIt
                          ? 'Fuori dalla Top 30'
                          : 'Outside Top 30'}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Full Ranked Leaderboard List */}
        <div className="glass-panel rounded-2xl border border-white/[0.08] overflow-hidden">
          <div className="px-4 sm:px-6 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Box className="w-4 h-4 text-accent-cyan" />
              <h2 className="text-sm sm:text-base font-heading font-semibold text-text-primary">
                {mode === 'general'
                  ? `${isIt ? 'Classifica' : 'Leaderboard'} · ${
                      isIt ? activeMetricMeta.labelIt : activeMetricMeta.labelEn
                    }`
                  : activeAsset
                    ? `${activeAsset.label} · ${
                        mode === 'killed_mob'
                          ? isIt
                            ? 'Mob Uccisi'
                            : 'Mob Kills'
                          : mode === 'placed_block'
                            ? isIt
                              ? 'Piazzati'
                              : 'Placed'
                            : isIt
                              ? 'Scavati'
                              : 'Mined'
                      }`
                    : isIt
                      ? 'Dettaglio per Blocco / Mob'
                      : 'Per Block / Mob Breakdown'}
              </h2>
            </div>

            <span className="text-[11px] font-mono text-text-muted tabular-nums">
              {visibleRows.length} / {roster.length}{' '}
              {isIt ? 'membri mostrati' : 'shown'}
            </span>
          </div>

          {visibleRows.length > 0 && (mode === 'general' || activeAsset) ? (
            <div className="divide-y divide-white/[0.06]">
              {visibleRows.map((row) => {
                const roleTheme = ROLE_STYLES[row.entry.member.roleGroup];
                return (
                  <button
                    key={row.entry.member.id}
                    type="button"
                    onClick={() => setSelectedModalMemberId(row.entry.member.id)}
                    className="w-full px-4 sm:px-6 py-3.5 flex items-center gap-3 sm:gap-4 text-left hover:bg-white/[0.035] transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-cyan"
                  >
                    <span
                      className={`w-9 text-center py-1 rounded-lg text-xs font-mono font-semibold border shrink-0 tabular-nums ${getRankBadgeClass(
                        row.rank
                      )}`}
                    >
                      #{row.rank}
                    </span>

                    <PlayerBustAvatar
                      name={row.entry.member.name}
                      uuid={row.entry.member.uuid}
                      sizeClass="w-10 h-10"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-pixel text-sm sm:text-base text-text-primary truncate">
                            {row.entry.member.name}
                          </span>
                          <span
                            className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-mono border ${roleTheme.badge}`}
                          >
                            {roleTheme.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 tabular-nums">
                          {row.hasData ? (
                            <>
                              <span
                                className={`text-sm sm:text-base font-heading font-bold ${activeAccentText}`}
                              >
                                {formatRowValue(row.value)}
                              </span>
                              <span className="hidden sm:inline-block text-[11px] font-mono text-text-muted w-14 text-right">
                                {formatStatNumber(row.shareOfRosterPct, 1)}%
                              </span>
                            </>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-white/[0.04] border border-white/10 text-text-muted">
                              {isIt ? '< Top 30 / n.d.' : '< Top 30 / n/a'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                        <div
                          style={{ width: `${row.pctOfLeader}%` }}
                          className={`h-full rounded-full bg-gradient-to-r ${barGradientClass} transition-[width] duration-300 ease-out`}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="px-6 py-12 text-center text-xs font-mono text-text-muted">
              {isIt
                ? 'Nessun membro corrisponde ai filtri selezionati.'
                : 'No roster member matches the active filters.'}
            </div>
          )}
        </div>
      </div>

      {/* Inspect any row directly inside MemberStatsModal */}
      <MemberStatsModal
        member={modalEntry?.member ?? null}
        stats={modalEntry?.stats ?? null}
        originMetrics={null}
        rank={modalEntry?.overallRank ?? 1}
        totalMembers={roster.length}
        overallSharePct={modalEntry?.overallSharePct}
        maxCarpetScore={maxCarpetScore}
        maxBlocksMined={maxBlocksMined}
        onClose={() => setSelectedModalMemberId(null)}
        onPrev={() => {
          if (activeModalIdx === null || visibleRows.length === 0) return;
          const prevIdx =
            (activeModalIdx - 1 + visibleRows.length) % visibleRows.length;
          setSelectedModalMemberId(visibleRows[prevIdx].entry.member.id);
        }}
        onNext={() => {
          if (activeModalIdx === null || visibleRows.length === 0) return;
          const nextIdx = (activeModalIdx + 1) % visibleRows.length;
          setSelectedModalMemberId(visibleRows[nextIdx].entry.member.id);
        }}
      />
    </section>
  );
};
