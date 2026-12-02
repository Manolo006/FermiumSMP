import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  History,
  Maximize2,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Tag,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { TimelineEventFormModal } from '../components/admin/AdminModals';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useSiteContent } from '../context/SiteContentContext';
import {
  formatTimelineDate,
  sortTimelineEvents,
  TIMELINE_CATEGORY_META,
} from '../data/timeline';
import { getWorldAgeDays } from '../data/statistics';
import { useLanguage } from '../i18n/LanguageContext';
import type { TimelineCategory, TimelineEventItem } from '../types';

type TimelineFilterMode = 'all' | 'major' | TimelineCategory;

interface PlacedTimelineCard {
  event: TimelineEventItem;
  xPx: number;
  side: 'top' | 'bottom';
  tier: 0 | 1; // 0 = near axis, 1 = outer row when staggered
  isExpandedCard: boolean;
}

const TRACK_PAD_X = 82;
const CARD_WIDTH_PX = 164;
const CARD_MIN_SEPARATION_PX = 176;

function chooseTickStep(pxPerDay: number): number {
  const candidates = [1, 2, 5, 10, 15, 30, 50, 100, 180, 365];
  for (const step of candidates) {
    if (step * pxPerDay >= 64) return step;
  }
  return 365;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const TimelinePage: React.FC = () => {
  const { lang } = useLanguage();
  const isIt = lang === 'it';
  const { isAdmin } = useAdminAuth();
  const { timeline, saveTimelineEvent, deleteTimelineEvent } = useSiteContent();

  // Optional local sandbox overrides so anyone can preview the staff upload flow even when logged out
  const [sandboxEvents, setSandboxEvents] = useState<TimelineEventItem[]>([]);

  const allEvents = useMemo(() => {
    if (sandboxEvents.length === 0) return timeline;
    const map = new Map<string, TimelineEventItem>();
    for (const ev of timeline) map.set(ev.id, ev);
    for (const ev of sandboxEvents) map.set(ev.id, ev);
    return sortTimelineEvents(Array.from(map.values()));
  }, [timeline, sandboxEvents]);

  const currentWorldDay = useMemo(() => getWorldAgeDays(), []);
  const maxEventDay = useMemo(
    () => allEvents.reduce((acc, ev) => Math.max(acc, ev.day), 0),
    [allEvents]
  );
  const spanDays = Math.max(currentWorldDay, maxEventDay, 1);
  const maxZoom = useMemo(
    () => Math.max(10, Math.min(80, Math.ceil(spanDays / 4.5))),
    [spanDays]
  );

  const [zoom, setZoom] = useState<number>(1);
  const [viewportWidth, setViewportWidth] = useState<number>(1024);
  const [selectedId, setSelectedId] = useState<string>(
    () => allEvents[allEvents.length - 1]?.id ?? ''
  );
  const [filterMode, setFilterMode] = useState<TimelineFilterMode>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TimelineEventItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollLeftRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({ active: false, startX: 0, startScrollLeft: 0, moved: false });

  // Measure horizontal track container smoothly
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setViewportWidth(el.clientWidth);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep selectedId valid if events list changes
  useEffect(() => {
    if (allEvents.length === 0) return;
    if (!allEvents.some((ev) => ev.id === selectedId)) {
      setSelectedId(allEvents[allEvents.length - 1].id);
    }
  }, [allEvents, selectedId]);

  // Apply scrollLeft atomically right after React renders new zoomed width
  useLayoutEffect(() => {
    if (pendingScrollLeftRef.current !== null && viewportRef.current) {
      viewportRef.current.scrollLeft = pendingScrollLeftRef.current;
      pendingScrollLeftRef.current = null;
    }
  }, [zoom, viewportWidth]);

  const trackWidth = Math.max(viewportWidth, Math.round(viewportWidth * zoom));
  const usableWidth = Math.max(120, trackWidth - TRACK_PAD_X * 2);
  const pxPerDay = usableWidth / spanDays;

  const dayToPx = useCallback(
    (day: number) => TRACK_PAD_X + (clamp(day, 0, spanDays) / spanDays) * usableWidth,
    [spanDays, usableWidth]
  );

  // Zoom around a specific clientX cursor position or viewport center
  const applyZoomAnchored = useCallback(
    (rawTargetZoom: number, clientXInViewport?: number) => {
      const container = viewportRef.current;
      const nextZoom = Math.round(clamp(rawTargetZoom, 1, maxZoom) * 100) / 100;
      if (!container) {
        setZoom(nextZoom);
        return;
      }

      const currentTrackWidth = Math.max(viewportWidth, Math.round(viewportWidth * zoom));
      const currentUsable = Math.max(120, currentTrackWidth - TRACK_PAD_X * 2);
      const anchorOffsetX =
        typeof clientXInViewport === 'number'
          ? clientXInViewport
          : viewportWidth / 2;

      const worldX = container.scrollLeft + anchorOffsetX;
      const anchorDay = clamp(
        ((worldX - TRACK_PAD_X) / currentUsable) * spanDays,
        0,
        spanDays
      );

      const nextTrackWidth = Math.max(viewportWidth, Math.round(viewportWidth * nextZoom));
      const nextUsable = Math.max(120, nextTrackWidth - TRACK_PAD_X * 2);
      const nextWorldX = TRACK_PAD_X + (anchorDay / spanDays) * nextUsable;

      pendingScrollLeftRef.current = clamp(
        nextWorldX - anchorOffsetX,
        0,
        Math.max(0, nextTrackWidth - viewportWidth)
      );
      setZoom(nextZoom);
    },
    [maxZoom, spanDays, viewportWidth, zoom]
  );

  // Focus & zoom cleanly onto a given day range
  const focusDayRange = useCallback(
    (startDay: number, endDay: number) => {
      const safeSpan = Math.max(3, endDay - startDay);
      const desiredZoom = clamp(spanDays / safeSpan, 1, maxZoom);
      const centerDay = (startDay + endDay) / 2;
      const nextTrackWidth = Math.max(viewportWidth, Math.round(viewportWidth * desiredZoom));
      const nextUsable = Math.max(120, nextTrackWidth - TRACK_PAD_X * 2);
      const centerX = TRACK_PAD_X + (clamp(centerDay, 0, spanDays) / spanDays) * nextUsable;

      pendingScrollLeftRef.current = clamp(
        centerX - viewportWidth / 2,
        0,
        Math.max(0, nextTrackWidth - viewportWidth)
      );
      setZoom(Math.round(desiredZoom * 100) / 100);
    },
    [maxZoom, spanDays, viewportWidth]
  );

  // Non-passive wheel zoom right on the timeline canvas
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // Allow horizontal touchpad swipes to pan naturally when zoomed
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        return;
      }
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const factor = e.deltaY < 0 ? 1.24 : 1 / 1.24;
      applyZoomAnchored(zoom * factor, cursorX);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyZoomAnchored, zoom]);

  // Semantic LOD Layout:
  // 1) All `isMajor` events ALWAYS expand as floating milestone cards even at 1x zoom.
  // 2) Standard events appear as clean interactive day pins at low zoom (`zoom < 1.65`),
  //    and smoothly expand into floating cards once zoomed in wherever lane clearance exists.
  const placedEvents: PlacedTimelineCard[] = useMemo(() => {
    const lanes: Record<'top-0' | 'bottom-0' | 'top-1' | 'bottom-1', number[]> = {
      'top-0': [],
      'bottom-0': [],
      'top-1': [],
      'bottom-1': [],
    };

    const hasClearance = (lane: keyof typeof lanes, x: number, minGap: number) =>
      lanes[lane].every((usedX) => Math.abs(usedX - x) >= minGap);

    const slotOrder: Array<{ key: keyof typeof lanes; side: 'top' | 'bottom'; tier: 0 | 1 }> = [
      { key: 'top-0', side: 'top', tier: 0 },
      { key: 'bottom-0', side: 'bottom', tier: 0 },
      { key: 'top-1', side: 'top', tier: 1 },
      { key: 'bottom-1', side: 'bottom', tier: 1 },
    ];

    const resultMap = new Map<string, PlacedTimelineCard>();
    const majors = allEvents.filter((ev) => ev.isMajor);
    const standards = allEvents.filter((ev) => !ev.isMajor);

    // First reserve slots for Major milestones (guaranteed always visible!)
    majors.forEach((ev, idx) => {
      const xPx = dayToPx(ev.day);
      const preferredFirst = idx % 2 === 0 ? 0 : 1;
      const orderedSlots = [
        slotOrder[preferredFirst],
        slotOrder[preferredFirst === 0 ? 1 : 0],
        slotOrder[preferredFirst === 0 ? 2 : 3],
        slotOrder[preferredFirst === 0 ? 3 : 2],
      ];

      let chosen = orderedSlots[0];
      for (const slot of orderedSlots) {
        if (hasClearance(slot.key, xPx, CARD_MIN_SEPARATION_PX)) {
          chosen = slot;
          break;
        }
      }
      lanes[chosen.key].push(xPx);
      resultMap.set(ev.id, {
        event: ev,
        xPx,
        side: chosen.side,
        tier: chosen.tier,
        isExpandedCard: true,
      });
    });

    // Next place standard events: always expandable when zoomed & free of overlap
    const allowStandardExpand = zoom >= 1.65;
    standards.forEach((ev, idx) => {
      const xPx = dayToPx(ev.day);
      let chosen: (typeof slotOrder)[number] | null = null;

      if (allowStandardExpand) {
        const preferredFirst = idx % 2 === 1 ? 0 : 1;
        const orderedSlots = [
          slotOrder[preferredFirst],
          slotOrder[preferredFirst === 0 ? 1 : 0],
          slotOrder[preferredFirst === 0 ? 2 : 3],
          slotOrder[preferredFirst === 0 ? 3 : 2],
        ];
        for (const slot of orderedSlots) {
          if (hasClearance(slot.key, xPx, CARD_MIN_SEPARATION_PX)) {
            chosen = slot;
            break;
          }
        }
      }

      if (chosen) {
        lanes[chosen.key].push(xPx);
        resultMap.set(ev.id, {
          event: ev,
          xPx,
          side: chosen.side,
          tier: chosen.tier,
          isExpandedCard: true,
        });
      } else {
        // Place compact day badge away from any nearby expanded card
        const topBlocked =
          lanes['top-0'].some((usedX) => Math.abs(usedX - xPx) < CARD_WIDTH_PX * 0.56) ||
          lanes['top-1'].some((usedX) => Math.abs(usedX - xPx) < CARD_WIDTH_PX * 0.56);
        const bottomBlocked =
          lanes['bottom-0'].some((usedX) => Math.abs(usedX - xPx) < CARD_WIDTH_PX * 0.56) ||
          lanes['bottom-1'].some((usedX) => Math.abs(usedX - xPx) < CARD_WIDTH_PX * 0.56);
        const pinSide: 'top' | 'bottom' =
          bottomBlocked && !topBlocked
            ? 'top'
            : topBlocked && !bottomBlocked
              ? 'bottom'
              : idx % 2 === 0
                ? 'top'
                : 'bottom';

        resultMap.set(ev.id, {
          event: ev,
          xPx,
          side: pinSide,
          tier: 0,
          isExpandedCard: false,
        });
      }
    });

    return allEvents
      .map((ev) => resultMap.get(ev.id)!)
      .filter(Boolean);
  }, [allEvents, dayToPx, zoom]);

  const expandedCardsCount = useMemo(
    () => placedEvents.filter((p) => p.isExpandedCard).length,
    [placedEvents]
  );

  // Adaptive ruler ticks
  const rulerTicks = useMemo(() => {
    const step = chooseTickStep(pxPerDay);
    const ticks: Array<{ day: number; xPx: number }> = [];
    for (let d = 0; d <= spanDays; d += step) {
      ticks.push({ day: d, xPx: dayToPx(d) });
    }
    if (ticks[ticks.length - 1]?.day !== spanDays && (spanDays % step) * pxPerDay >= 46) {
      ticks.push({ day: spanDays, xPx: dayToPx(spanDays) });
    }
    return ticks;
  }, [dayToPx, pxPerDay, spanDays]);

  const activeIdx = useMemo(() => {
    const idx = allEvents.findIndex((ev) => ev.id === selectedId);
    return idx >= 0 ? idx : Math.max(0, allEvents.length - 1);
  }, [allEvents, selectedId]);

  const activeEvent = allEvents[activeIdx] ?? null;

  const filteredListEvents = useMemo(() => {
    if (filterMode === 'all') return allEvents;
    if (filterMode === 'major') return allEvents.filter((e) => e.isMajor);
    return allEvents.filter((e) => e.category === filterMode);
  }, [allEvents, filterMode]);

  const handleSelectPinOrCard = (placed: PlacedTimelineCard) => {
    if (dragStateRef.current.moved) return;
    setSelectedId(placed.event.id);
    if (!placed.isExpandedCard) {
      const targetZoom = clamp(
        Math.max(zoom * 2.2, spanDays / Math.max(6, Math.min(18, spanDays * 0.25))),
        2.5,
        maxZoom
      );
      focusDayRange(
        Math.max(0, placed.event.day - Math.max(3, Math.round(spanDays / targetZoom / 2))),
        Math.min(spanDays, placed.event.day + Math.max(3, Math.round(spanDays / targetZoom / 2)))
      );
    }
  };

  const handleSaveModal = async (
    input: Omit<TimelineEventItem, 'id'> & { id?: string }
  ) => {
    setActionError(null);
    if (isAdmin) {
      await saveTimelineEvent(input);
      return;
    }
    // Non-admin interactive test sandbox so placeholder flow is testable immediately
    const sandboxId = input.id?.trim() || `local-${Date.now()}`;
    const newItem: TimelineEventItem = {
      ...input,
      id: sandboxId,
      createdAt: Date.now(),
    };
    setSandboxEvents((prev) => {
      const rest = prev.filter((item) => item.id !== sandboxId);
      return [...rest, newItem];
    });
    setSelectedId(sandboxId);
  };

  const handleDeleteEvent = async (ev: TimelineEventItem) => {
    const confirmMsg = isIt
      ? `Rimuovere "${ev.title}" (Day ${ev.day}) dalla timeline?`
      : `Delete "${ev.titleEn || ev.title}" (Day ${ev.day}) from the timeline?`;
    if (!window.confirm(confirmMsg)) return;
    setActionError(null);

    if (sandboxEvents.some((s) => s.id === ev.id) && !isAdmin) {
      setSandboxEvents((prev) => prev.filter((s) => s.id !== ev.id));
      return;
    }

    try {
      await deleteTimelineEvent(ev.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleMajor = async (ev: TimelineEventItem) => {
    setActionError(null);
    const updated = { ...ev, isMajor: !ev.isMajor };
    if (!isAdmin) {
      setSandboxEvents((prev) => {
        const rest = prev.filter((x) => x.id !== ev.id);
        return [...rest, updated];
      });
      return;
    }
    try {
      await saveTimelineEvent(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  // Drag-to-pan handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (zoom <= 1.02 || !viewportRef.current) return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: viewportRef.current.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !viewportRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 4) dragStateRef.current.moved = true;
    viewportRef.current.scrollLeft = dragStateRef.current.startScrollLeft - dx;
  };

  const endDrag = () => {
    window.setTimeout(() => {
      dragStateRef.current.moved = false;
    }, 40);
    dragStateRef.current.active = false;
  };

  return (
    <div className="min-h-screen pt-28 pb-24 bg-bg-main relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[500px] ambient-hero-glow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] tech-grid-fade opacity-75"
      />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 text-left">
        {/* Header */}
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
                <History className="w-3.5 h-3.5" />
                <span>
                  DAY 0 → DAY {currentWorldDay} ({isIt ? 'LIVE' : 'LIVE'})
                </span>
              </Badge>
              {sandboxEvents.length > 0 && !isAdmin && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-amber-400/15 border border-amber-300/40 text-amber-300">
                  {isIt ? 'Modifiche locali attive' : 'Local preview active'}
                </span>
              )}
            </div>

            <h1 className="text-3xl sm:text-5xl font-heading font-bold tracking-tight text-text-primary">
              {isIt ? 'Timeline ' : 'Server '}
              <span className="text-accent-cyan">
                {isIt ? 'del Mondo' : 'Timeline'}
              </span>
            </h1>

            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              {isIt
                ? 'Esplora la storia di Fermium SMP dal Giorno 0 a oggi: dezoomata mostra solo i grandi traguardi e i cambi di versione; zoomando sui giorni si aprono tutte le farm e i perimetri.'
                : 'Explore Fermium SMP from Day 0 to today: zoomed out highlights evergreen milestones and version upgrades; zooming in reveals day-by-day farms and perimeters.'}
            </p>
          </div>

          {/* Staff / Sandbox Action */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingEvent(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent-cyan hover:bg-accent-cyan-hover text-[#061018] font-heading font-semibold text-xs sm:text-sm shadow-glow-cyan transition-all cursor-pointer active:scale-[0.97]"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>
                {isAdmin
                  ? isIt
                    ? 'Aggiungi Tappa (Oggi)'
                    : 'Add Event (Today)'
                  : isIt
                    ? 'Prova Aggiunta Tappa (Oggi)'
                    : 'Test Add Event (Today)'}
              </span>
            </button>

            {sandboxEvents.length > 0 && !isAdmin && (
              <button
                type="button"
                onClick={() => setSandboxEvents([])}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-mono text-text-secondary hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {actionError && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-mono text-rose-200">
            {actionError}
          </div>
        )}

        {/* INTERACTIVE SEMANTIC-ZOOM TIMELINE CANVAS */}
        <div className="glass-panel border-gradient-cyan rounded-3xl overflow-hidden">
          {/* Top Zoom Toolbar */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#0C1119]/80">
            {/* Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyZoomAnchored(1)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-mono border transition-colors cursor-pointer ${
                  zoom <= 1.05
                    ? 'bg-accent-cyan/15 border-accent-cyan/50 text-accent-cyan font-semibold'
                    : 'bg-white/[0.04] border-white/10 text-text-secondary hover:text-white'
                }`}
              >
                <Maximize2 className="w-3 h-3" />
                <span>{isIt ? 'Vista Completa (1×)' : 'Full View (1×)'}</span>
              </button>

              <button
                type="button"
                onClick={() => focusDayRange(0, Math.min(spanDays, 18))}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-mono text-text-secondary hover:text-white transition-colors cursor-pointer"
              >
                {isIt ? 'Inizio (D0–18)' : 'Early (D0–18)'}
              </button>

              <button
                type="button"
                onClick={() =>
                  focusDayRange(
                    Math.max(0, spanDays - 14),
                    spanDays
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-mono text-text-secondary hover:text-white transition-colors cursor-pointer"
              >
                {isIt ? `Ultimi Giorni (D${Math.max(0, spanDays - 14)}–${spanDays})` : `Recent Days`}
              </button>
            </div>

            {/* Zoom Slider & Readout */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="hidden sm:inline-block px-2 py-1 rounded-md bg-white/[0.04] border border-white/10 text-[10px] font-mono text-text-muted tabular-nums">
                {expandedCardsCount}/{allEvents.length}{' '}
                {isIt ? 'card visibili' : 'cards visible'}
              </span>

              <div className="flex items-center gap-1.5 bg-[#090D14] border border-white/10 rounded-xl px-2 py-1">
                <button
                  type="button"
                  onClick={() => applyZoomAnchored(zoom / 1.4)}
                  aria-label={isIt ? 'Riduci zoom' : 'Zoom out'}
                  className="p-1 rounded-lg text-text-secondary hover:text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>

                <input
                  type="range"
                  aria-label={isIt ? 'Livello zoom timeline' : 'Timeline zoom level'}
                  min={1}
                  max={maxZoom}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => applyZoomAnchored(Number(e.target.value))}
                  className="w-24 sm:w-32 accent-accent-cyan cursor-pointer"
                />

                <button
                  type="button"
                  onClick={() => applyZoomAnchored(zoom * 1.4)}
                  aria-label={isIt ? 'Aumenta zoom' : 'Zoom in'}
                  className="p-1 rounded-lg text-text-secondary hover:text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>

                <span className="text-[11px] font-mono font-semibold text-accent-cyan tabular-nums min-w-[3.2rem] text-right">
                  {zoom.toFixed(1)}×
                </span>
              </div>
            </div>
          </div>

          {/* Semantic Legend Strip */}
          <div className="px-4 sm:px-6 py-2 bg-[#090D14]/60 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-text-muted">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-amber-200/90">
                <Star className="w-3 h-3 text-amber-300 fill-amber-300" />
                <span>
                  {isIt
                    ? 'Milestone Principale / Versione (Sempre visibile anche a 1×)'
                    : 'Major Milestone / Version (Always visible at 1×)'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-text-secondary">
                <span className="w-2.5 h-2.5 rounded-full bg-accent-cyan ring-2 ring-accent-cyan/30" />
                <span>
                  {isIt
                    ? 'Tappa Giornaliera (Usa rotella / slider per espandere)'
                    : 'Daily Event (Scroll / zoom in to expand)'}
                </span>
              </span>
            </div>

            <span className="hidden md:inline-block text-[10px] text-text-muted">
              {isIt
                ? 'Rotella mouse sul grafico per zoomare · Trascina per scorrere'
                : 'Mouse wheel to zoom · Drag to pan'}
            </span>
          </div>

          {/* Horizontal Scrollable & Wheel-Zoomable Axis Stage */}
          <div
            ref={viewportRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={endDrag}
            onMouseLeave={endDrag}
            className={`relative w-full overflow-x-auto select-none ${
              zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            <div
              className="relative h-[430px] sm:h-[460px]"
              style={{ width: `${trackWidth}px` }}
            >
              {/* Today Vertical Beam Marker at World Age */}
              <div
                aria-hidden="true"
                style={{ left: `${dayToPx(currentWorldDay)}px` }}
                className="pointer-events-none absolute top-4 bottom-8 w-px bg-gradient-to-b from-transparent via-accent-cyan/45 to-transparent"
              >
                <span className="absolute -top-0.5 -translate-x-1/2 px-2 py-0.5 rounded-md bg-accent-cyan/15 border border-accent-cyan/40 text-[9px] font-mono font-bold text-accent-cyan whitespace-nowrap">
                  {isIt ? `Oggi · D${currentWorldDay}` : `Today · D${currentWorldDay}`}
                </span>
              </div>

              {/* Central Horizontal Laser Axis */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-accent-cyan/25 via-accent-cyan/75 to-amber-300/75 shadow-[0_0_16px_rgba(34,211,238,0.4)]"
              />

              {/* Adaptive Day Ruler Ticks */}
              {rulerTicks.map((tick) => (
                <div
                  key={tick.day}
                  style={{ left: `${tick.xPx}px` }}
                  className="pointer-events-none absolute top-1/2 -translate-x-1/2"
                >
                  <div className="w-px h-3 bg-white/25 mx-auto -mt-1.5" />
                  <span className="block mt-1.5 text-[10px] font-mono text-text-muted/85 tabular-nums whitespace-nowrap">
                    D{tick.day}
                  </span>
                </div>
              ))}

              {/* Timeline Nodes & Cards */}
              {placedEvents.map((placed) => {
                const { event, xPx, side, tier, isExpandedCard } = placed;
                const isSelected = event.id === activeEvent?.id;
                const catMeta = TIMELINE_CATEGORY_META[event.category];
                const titleText = isIt ? event.title : event.titleEn || event.title;

                const stemHeight = !isExpandedCard
                  ? 0
                  : tier === 0
                    ? 26
                    : 108;

                return (
                  <div
                    key={event.id}
                    style={{ left: `${xPx}px` }}
                    className="absolute top-1/2 -translate-x-1/2"
                  >
                    {/* Anchor Marker directly on Axis */}
                    <button
                      type="button"
                      onClick={() => handleSelectPinOrCard(placed)}
                      title={`Day ${event.day} · ${titleText}`}
                      aria-label={`Day ${event.day}: ${titleText}`}
                      className={`group/dot relative z-20 -translate-y-1/2 flex items-center justify-center transition-transform duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                        isSelected ? 'scale-125' : 'hover:scale-125'
                      }`}
                    >
                      {event.isMajor ? (
                        <span
                          className={`w-4 h-4 rotate-45 rounded-[3px] border-2 shadow-lg transition-colors ${
                            event.category === 'version'
                              ? 'bg-amber-300 border-[#070A0F] shadow-[0_0_16px_rgba(252,211,77,0.7)]'
                              : 'bg-accent-cyan border-[#070A0F] shadow-[0_0_16px_rgba(34,211,238,0.65)]'
                          }`}
                        />
                      ) : (
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 border-[#070A0F] transition-colors ${
                            catMeta.dotBg
                          } ${
                            isSelected
                              ? 'ring-4 ring-accent-cyan/35'
                              : 'ring-2 ring-white/15'
                          }`}
                        />
                      )}

                      {/* Compact Day Badge on unexpanded standard pins */}
                      {!isExpandedCard && (
                        <span
                          className={`absolute ${
                            side === 'top' ? '-top-7' : 'top-5'
                          } left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#0C121B]/95 border border-white/15 group-hover/dot:border-accent-cyan/60 text-[9px] font-mono text-text-secondary group-hover/dot:text-white whitespace-nowrap tabular-nums shadow-md`}
                        >
                          D{event.day}
                        </span>
                      )}
                    </button>

                    {/* Expanded Floating Card (Always rendered for isMajor, LOD for standard) */}
                    {isExpandedCard && (
                      <>
                        {/* Vertical Connector Stem */}
                        <div
                          aria-hidden="true"
                          style={{ height: `${stemHeight}px` }}
                          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 w-px ${
                            side === 'top' ? 'bottom-2' : 'top-2'
                          } ${
                            event.isMajor
                              ? event.category === 'version'
                                ? 'bg-gradient-to-b from-amber-300/80 to-amber-300/20'
                                : 'bg-gradient-to-b from-accent-cyan/80 to-accent-cyan/20'
                              : 'bg-white/25'
                          }`}
                        />

                        <button
                          type="button"
                          onClick={() => handleSelectPinOrCard(placed)}
                          style={{
                            width: `${CARD_WIDTH_PX}px`,
                            ...(side === 'top'
                              ? { bottom: `${stemHeight + 8}px` }
                              : { top: `${stemHeight + 8}px` }),
                          }}
                          className={`absolute left-1/2 -translate-x-1/2 z-10 rounded-xl border p-2 text-left transition-[transform,border-color,box-shadow,background-color] duration-150 cursor-pointer active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                            isSelected
                              ? 'bg-[#121A26] border-accent-cyan shadow-[0_0_24px_-4px_rgba(34,211,238,0.45)] z-30'
                              : event.isMajor
                                ? 'bg-[#0E141E]/95 border-amber-300/35 hover:border-amber-300/75 shadow-glass-sm'
                                : 'bg-[#0D131D]/90 border-white/15 hover:border-accent-cyan/50 shadow-glass-sm'
                          }`}
                        >
                          {/* Tiny Preview Strip */}
                          <div className="relative h-12 w-full rounded-lg overflow-hidden bg-[#080B10] border border-white/[0.07] mb-1.5">
                            {event.imageUrl ? (
                              <img
                                src={event.imageUrl}
                                alt={titleText}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center pattern-dots">
                                <History className="w-4 h-4 text-text-muted" />
                              </div>
                            )}
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#06090E]/85 border border-white/15 text-[9px] font-mono font-bold text-accent-cyan tabular-nums">
                              D{event.day}
                            </span>
                            {event.versionTag ? (
                              <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-amber-400/90 text-[#0B0F14] text-[9px] font-mono font-bold">
                                v{event.versionTag}
                              </span>
                            ) : event.isMajor ? (
                              <Star className="absolute top-1.5 right-1.5 w-3 h-3 text-amber-300 fill-amber-300 drop-shadow" />
                            ) : null}
                          </div>

                          <div className="text-[11px] font-heading font-semibold text-text-primary leading-tight line-clamp-2">
                            {titleText}
                          </div>
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* SELECTED EVENT SPOTLIGHT VIEWER */}
        {activeEvent && (
          <div className="glass-panel rounded-3xl border border-white/10 p-5 sm:p-7">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Image Preview */}
              <div className="lg:col-span-6 relative aspect-[16/9] rounded-2xl overflow-hidden bg-[#090D14] border border-white/10">
                {activeEvent.imageUrl ? (
                  <img
                    src={activeEvent.imageUrl}
                    alt={isIt ? activeEvent.title : activeEvent.titleEn || activeEvent.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center pattern-dots">
                    <History className="w-10 h-10 text-text-muted" />
                  </div>
                )}

                <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[#070B11]/90 border border-accent-cyan/45 text-xs font-mono font-bold text-accent-cyan tabular-nums">
                    DAY {activeEvent.day}
                  </span>
                  {activeEvent.versionTag && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-[#090D14] text-xs font-mono font-bold">
                      MC {activeEvent.versionTag}
                    </span>
                  )}
                </div>
              </div>

              {/* Event Metadata & Actions */}
              <div className="lg:col-span-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono ${
                      TIMELINE_CATEGORY_META[activeEvent.category].pillClass
                    }`}
                  >
                    <Tag className="w-3 h-3" />
                    <span>
                      {isIt
                        ? TIMELINE_CATEGORY_META[activeEvent.category].labelIt
                        : TIMELINE_CATEGORY_META[activeEvent.category].labelEn}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 text-[11px] font-mono text-text-secondary">
                    <Calendar className="w-3 h-3 text-accent-cyan" />
                    <span>{formatTimelineDate(activeEvent.dateIso, isIt)}</span>
                  </span>

                  {activeEvent.isMajor && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-300/45 text-[11px] font-mono text-amber-300">
                      <Star className="w-3 h-3 fill-amber-300" />
                      <span>{isIt ? 'Sempre Visibile' : 'Pinned Milestone'}</span>
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-2xl sm:text-3xl font-heading font-bold text-text-primary tracking-tight">
                    {isIt
                      ? activeEvent.title
                      : activeEvent.titleEn || activeEvent.title}
                  </h2>
                  {(activeEvent.subtitle || activeEvent.subtitleEn) && (
                    <p className="mt-2 text-sm text-text-secondary leading-relaxed">
                      {isIt
                        ? activeEvent.subtitle
                        : activeEvent.subtitleEn || activeEvent.subtitle}
                    </p>
                  )}
                </div>

                {/* Prev / Next + Zoom + Staff Actions */}
                <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={activeIdx <= 0}
                      onClick={() => {
                        const prev = allEvents[activeIdx - 1];
                        if (prev) setSelectedId(prev.id);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-mono text-text-secondary hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>{isIt ? 'Prec.' : 'Prev'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={activeIdx >= allEvents.length - 1}
                      onClick={() => {
                        const next = allEvents[activeIdx + 1];
                        if (next) setSelectedId(next.id);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-mono text-text-secondary hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span>{isIt ? 'Succ.' : 'Next'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        focusDayRange(
                          Math.max(0, activeEvent.day - 4),
                          Math.min(spanDays, activeEvent.day + 4)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-accent-cyan/15 hover:bg-accent-cyan/25 border border-accent-cyan/35 text-xs font-mono text-accent-cyan cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>{isIt ? 'Zooma qui' : 'Focus Day'}</span>
                    </button>
                  </div>

                  {/* Quick edit / pin / delete controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleMajor(activeEvent)}
                      title={
                        activeEvent.isMajor
                          ? isIt
                            ? 'Rimuovi fissaggio permanente (solo zoom)'
                            : 'Unpin major milestone'
                          : isIt
                            ? 'Fissa sempre visibile anche da dezoomato'
                            : 'Pin always visible'
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-mono transition-colors cursor-pointer ${
                        activeEvent.isMajor
                          ? 'bg-amber-400/15 border-amber-300/45 text-amber-300'
                          : 'bg-white/[0.04] border-white/10 text-text-secondary hover:text-white'
                      }`}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          activeEvent.isMajor ? 'fill-amber-300' : ''
                        }`}
                      />
                      <span className="hidden sm:inline">
                        {activeEvent.isMajor
                          ? isIt
                            ? 'Fissata'
                            : 'Pinned'
                          : isIt
                            ? 'Fissa'
                            : 'Pin'}
                      </span>
                    </button>

                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvent(activeEvent);
                            setModalOpen(true);
                          }}
                          aria-label={isIt ? 'Modifica tappa' : 'Edit event'}
                          className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-text-secondary hover:text-accent-cyan cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(activeEvent)}
                          aria-label={isIt ? 'Elimina tappa' : 'Delete event'}
                          className="p-2 rounded-xl bg-white/[0.04] hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-text-secondary hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FILTERABLE ARCHIVE GRID OF ALL TIMELINE MILESTONES */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-accent-cyan" />
              <h2 className="text-lg font-heading font-bold text-text-primary">
                {isIt ? 'Tutte le Tappe del Server' : 'All Server Milestones'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', labelIt: 'Tutte', labelEn: 'All' },
                  { id: 'major', labelIt: 'Solo Principali (1×)', labelEn: 'Major Only (1×)' },
                  { id: 'version', labelIt: 'Versioni', labelEn: 'Versions' },
                  { id: 'perimeter', labelIt: 'Perimetri', labelEn: 'Perimeters' },
                  { id: 'farm', labelIt: 'Farm', labelEn: 'Farms' },
                ] as const
              ).map((pill) => {
                const active = filterMode === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilterMode(pill.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono border transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent-cyan text-[#061018] border-accent-cyan font-semibold'
                        : 'bg-white/[0.03] border-white/10 text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {isIt ? pill.labelIt : pill.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredListEvents.map((ev) => {
              const catMeta = TIMELINE_CATEGORY_META[ev.category];
              const isSelected = ev.id === activeEvent?.id;
              const titleText = isIt ? ev.title : ev.titleEn || ev.title;
              const subText = isIt ? ev.subtitle : ev.subtitleEn || ev.subtitle;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(ev.id);
                    focusDayRange(
                      Math.max(0, ev.day - 5),
                      Math.min(spanDays, ev.day + 5)
                    );
                  }}
                  className={`group glass-panel rounded-2xl overflow-hidden border text-left transition-[transform,border-color] duration-200 hover:-translate-y-1 cursor-pointer active:scale-[0.98] ${
                    isSelected
                      ? 'border-accent-cyan/75 shadow-[0_0_24px_-6px_rgba(34,211,238,0.35)]'
                      : 'border-white/[0.08] hover:border-white/25'
                  }`}
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#090D14]">
                    {ev.imageUrl ? (
                      <img
                        src={ev.imageUrl}
                        alt={titleText}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center pattern-dots">
                        <History className="w-7 h-7 text-text-muted" />
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#06090E]/90 border border-accent-cyan/45 text-[11px] font-mono font-bold text-accent-cyan tabular-nums">
                        Day {ev.day}
                      </span>
                      {ev.versionTag && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-400 text-[#090D14] text-[11px] font-mono font-bold">
                          v{ev.versionTag}
                        </span>
                      )}
                    </div>
                    {ev.isMajor && (
                      <span className="absolute top-2.5 right-2.5 p-1 rounded-md bg-[#06090E]/85 border border-amber-300/45">
                        <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span
                        className={`px-2 py-0.5 rounded-md border ${catMeta.pillClass}`}
                      >
                        {isIt ? catMeta.labelIt : catMeta.labelEn}
                      </span>
                      <span className="text-text-muted">
                        {formatTimelineDate(ev.dateIso, isIt)}
                      </span>
                    </div>

                    <h3 className="text-base font-heading font-bold text-text-primary group-hover:text-accent-cyan transition-colors">
                      {titleText}
                    </h3>

                    {subText && (
                      <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
                        {subText}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add / Edit Timeline Event Modal */}
      <TimelineEventFormModal
        isOpen={modalOpen}
        initialEvent={editingEvent}
        onClose={() => {
          setModalOpen(false);
          setEditingEvent(null);
        }}
        onSave={handleSaveModal}
      />
    </div>
  );
};
