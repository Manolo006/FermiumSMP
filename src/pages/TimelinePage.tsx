import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { TimelineEventFormModal } from '../components/admin/lazyModals';
import { useAdminAuth } from '../context/AdminAuthContext';
import { useSiteContent } from '../context/SiteContentContext';
import { formatTimelineDate } from '../data/timeline';
import { getWorldAgeDays } from '../data/statistics';
import { useLanguage } from '../i18n/LanguageContext';
import type { TimelineEventItem } from '../types';

interface CameraWindow {
  start: number;
  end: number;
}

interface PlacedNode {
  event: TimelineEventItem;
  xPx: number;
  cardCenterPx: number;
  side: 'top' | 'bottom';
  tier: 0 | 1;
  isExpandedCard: boolean;
}

const CARD_WIDTH_PX = 172;
const CARD_MIN_SEPARATION_PX = 184;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function chooseTickStep(pxPerDay: number): number {
  const candidates = [1, 2, 5, 10, 15, 30, 50, 100, 180, 365];
  for (const step of candidates) {
    if (step * pxPerDay >= 72) return step;
  }
  return 365;
}

/**
 * Pure cursor-anchored zoom transform in world-day coordinates `[start, end]`.
 * Keeps `anchorDay = cam.start + u * (cam.end - cam.start)` locked at normalized
 * screen position `u` (except when hitting [0, maxSpan] world bounds).
 */
export function computeZoomedCamera(
  cam: CameraWindow,
  ratioU: number,
  nextSpanRaw: number,
  minSpan: number,
  maxSpan: number
): CameraWindow {
  const u = clamp(ratioU, 0, 1);
  const curSpan = Math.max(0.0001, cam.end - cam.start);
  const anchorDay = cam.start + u * curSpan;
  const nextSpan = clamp(nextSpanRaw, minSpan, maxSpan);
  const maxStart = Math.max(0, maxSpan - nextSpan);
  const nextStart = clamp(anchorDay - u * nextSpan, 0, maxStart);
  return {
    start: nextStart,
    end: Math.min(maxSpan, nextStart + nextSpan),
  };
}

export const TimelinePage: React.FC = () => {
  const { lang } = useLanguage();
  const isIt = lang === 'it';
  const { isAdmin } = useAdminAuth();
  const { timeline, saveTimelineEvent, deleteTimelineEvent } = useSiteContent();

  const currentWorldDay = useMemo(() => getWorldAgeDays(), []);
  const maxEventDay = useMemo(
    () => timeline.reduce((acc, ev) => Math.max(acc, ev.day), 0),
    [timeline]
  );
  const spanDays = Math.max(currentWorldDay, maxEventDay, 1);
  const minSpan = Math.min(spanDays, 3.5);

  const [camera, setCamera] = useState<CameraWindow>(() => ({
    start: 0,
    end: spanDays,
  }));
  const cameraRef = useRef<CameraWindow>({ start: 0, end: spanDays });

  const [viewportWidth, setViewportWidth] = useState<number>(1040);
  const [hoverInfo, setHoverInfo] = useState<{
    xPx: number;
    day: number;
  } | null>(null);
  const lastAnchorRatioRef = useRef<number | null>(null);

  const [selectedId, setSelectedId] = useState<string>(
    () => timeline[timeline.length - 1]?.id ?? ''
  );
  const [filterMode, setFilterMode] = useState<'all' | 'major'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TimelineEventItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startCam: CameraWindow;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startCam: { start: 0, end: spanDays },
    moved: false,
  });

  // Sync camera bounds if spanDays grows (e.g., new day threshold crossed)
  const prevSpanDaysRef = useRef<number>(spanDays);
  useEffect(() => {
    const prevSpan = prevSpanDaysRef.current;
    prevSpanDaysRef.current = spanDays;
    setCamera((prev) => {
      const wasFullView =
        Math.abs(prev.start) < 0.01 && Math.abs(prev.end - prevSpan) < 0.05;
      const next = wasFullView
        ? { start: 0, end: spanDays }
        : {
            start: clamp(prev.start, 0, Math.max(0, spanDays - minSpan)),
            end: clamp(prev.end, minSpan, spanDays),
          };
      cameraRef.current = next;
      return next;
    });
  }, [spanDays, minSpan]);

  // Keep selectedId synced when timeline loads or mutates
  useEffect(() => {
    if (timeline.length === 0) {
      setSelectedId('');
      return;
    }
    if (!timeline.some((ev) => ev.id === selectedId)) {
      setSelectedId(timeline[timeline.length - 1].id);
    }
  }, [timeline, selectedId]);

  // Measure interactive timeline width
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const syncWidth = () => {
      if (el.clientWidth > 0) setViewportWidth(el.clientWidth);
    };
    syncWidth();
    const ro = new ResizeObserver(syncWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const trackPadX = viewportWidth >= 640 ? 104 : 44;
  const innerWidth = Math.max(160, viewportWidth - trackPadX * 2);
  const visibleSpan = Math.max(0.0001, camera.end - camera.start);
  const zoomFactor = spanDays / visibleSpan;
  const pxPerDay = innerWidth / visibleSpan;

  const dayToPx = useCallback(
    (day: number) =>
      trackPadX + ((day - camera.start) / visibleSpan) * innerWidth,
    [camera.start, innerWidth, trackPadX, visibleSpan]
  );

  const commitCamera = useCallback((next: CameraWindow) => {
    cameraRef.current = next;
    setCamera(next);
  }, []);

  // Anchor resolution for toolbar slider / buttons:
  // 1) Last hovered cursor ratio inside the canvas if present
  // 2) Active event's visible screen ratio if inside window
  // 3) Viewport center (0.5)
  const resolveAnchorRatio = useCallback((): number => {
    if (lastAnchorRatioRef.current !== null) {
      return lastAnchorRatioRef.current;
    }
    const cam = cameraRef.current;
    const active = timeline.find((ev) => ev.id === selectedId);
    if (active && active.day >= cam.start && active.day <= cam.end) {
      return clamp((active.day - cam.start) / Math.max(0.0001, cam.end - cam.start), 0, 1);
    }
    return 0.5;
  }, [selectedId, timeline]);

  const zoomAt = useCallback(
    (targetSpan: number, ratioU: number) => {
      const next = computeZoomedCamera(
        cameraRef.current,
        ratioU,
        targetSpan,
        minSpan,
        spanDays
      );
      commitCamera(next);
    },
    [commitCamera, minSpan, spanDays]
  );

  const focusDay = useCallback(
    (day: number, targetSpanDays = Math.min(spanDays, Math.max(minSpan, 12))) => {
      const safeSpan = clamp(targetSpanDays, minSpan, spanDays);
      const maxStart = Math.max(0, spanDays - safeSpan);
      const start = clamp(day - safeSpan / 2, 0, maxStart);
      commitCamera({ start, end: Math.min(spanDays, start + safeSpan) });
    },
    [commitCamera, minSpan, spanDays]
  );

  // Non-passive mouse wheel zoom strictly locked to cursor position
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      const cam = cameraRef.current;
      const curSpan = cam.end - cam.start;

      // Trackpad horizontal swipe pans along the axis
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        if (curSpan >= spanDays - 0.05) return;
        e.preventDefault();
        const deltaPx = e.shiftKey ? e.deltaY : e.deltaX;
        const dxDays = (deltaPx / innerWidth) * curSpan;
        const nextStart = clamp(cam.start + dxDays, 0, Math.max(0, spanDays - curSpan));
        commitCamera({ start: nextStart, end: nextStart + curSpan });
        return;
      }

      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const u = clamp((e.clientX - rect.left - trackPadX) / innerWidth, 0, 1);
      lastAnchorRatioRef.current = u;

      const scaleFactor = e.deltaY < 0 ? 1 / 1.24 : 1.24;
      const next = computeZoomedCamera(
        cam,
        u,
        curSpan * scaleFactor,
        minSpan,
        spanDays
      );
      commitCamera(next);
      setHoverInfo({
        xPx: trackPadX + u * innerWidth,
        day: clamp(
          Math.round(next.start + u * (next.end - next.start)),
          0,
          spanDays
        ),
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [commitCamera, innerWidth, minSpan, spanDays, trackPadX]);

  // Semantic LOD layout within the visible window:
  // - Major milestones (`isMajor === true`) ALWAYS show a floating preview card.
  // - Standard events render cleanly as cyan dots when zoomed out, expanding smoothly
  //   into full cards once zoomed in wherever horizontal clearance >= CARD_MIN_SEPARATION_PX.
  const placedNodes: PlacedNode[] = useMemo(() => {
    const visibleEvents = timeline.filter(
      (ev) => ev.day >= camera.start - visibleSpan * 0.25 && ev.day <= camera.end + visibleSpan * 0.25
    );
    const lanes: Record<'top-0' | 'bottom-0' | 'top-1' | 'bottom-1', number[]> = {
      'top-0': [],
      'bottom-0': [],
      'top-1': [],
      'bottom-1': [],
    };
    const slotOrder: Array<{
      key: keyof typeof lanes;
      side: 'top' | 'bottom';
      tier: 0 | 1;
    }> = [
      { key: 'top-0', side: 'top', tier: 0 },
      { key: 'bottom-0', side: 'bottom', tier: 0 },
      { key: 'top-1', side: 'top', tier: 1 },
      { key: 'bottom-1', side: 'bottom', tier: 1 },
    ];
    const hasClearance = (lane: keyof typeof lanes, x: number) =>
      lanes[lane].every((usedX) => Math.abs(usedX - x) >= CARD_MIN_SEPARATION_PX);

    const halfW = CARD_WIDTH_PX / 2;
    const minCardX = halfW + 10;
    const maxCardX = Math.max(minCardX, viewportWidth - halfW - 10);

    const majors = visibleEvents.filter((ev) => ev.isMajor);
    const standards = visibleEvents.filter((ev) => !ev.isMajor);
    const map = new Map<string, PlacedNode>();

    majors.forEach((ev, idx) => {
      const xPx = dayToPx(ev.day);
      const cardCenterPx = clamp(xPx, minCardX, maxCardX);
      const pref = idx % 2 === 0 ? 0 : 1;
      const ordered = [
        slotOrder[pref],
        slotOrder[pref === 0 ? 1 : 0],
        slotOrder[pref === 0 ? 2 : 3],
        slotOrder[pref === 0 ? 3 : 2],
      ];
      let chosen = ordered[0];
      for (const s of ordered) {
        if (hasClearance(s.key, cardCenterPx)) {
          chosen = s;
          break;
        }
      }
      lanes[chosen.key].push(cardCenterPx);
      map.set(ev.id, {
        event: ev,
        xPx,
        cardCenterPx,
        side: chosen.side,
        tier: chosen.tier,
        isExpandedCard: true,
      });
    });

    const allowStandardExpand = zoomFactor >= 1.65;
    standards.forEach((ev, idx) => {
      const xPx = dayToPx(ev.day);
      const cardCenterPx = clamp(xPx, minCardX, maxCardX);
      let chosen: (typeof slotOrder)[number] | null = null;

      if (allowStandardExpand) {
        const pref = idx % 2 === 0 ? 1 : 0;
        const ordered = [
          slotOrder[pref],
          slotOrder[pref === 0 ? 1 : 0],
          slotOrder[pref === 0 ? 2 : 3],
          slotOrder[pref === 0 ? 3 : 2],
        ];
        for (const s of ordered) {
          if (hasClearance(s.key, cardCenterPx)) {
            chosen = s;
            break;
          }
        }
      }

      if (chosen) {
        lanes[chosen.key].push(cardCenterPx);
        map.set(ev.id, {
          event: ev,
          xPx,
          cardCenterPx,
          side: chosen.side,
          tier: chosen.tier,
          isExpandedCard: true,
        });
      } else {
        const topBlocked =
          lanes['top-0'].some((usedX) => Math.abs(usedX - xPx) < halfW + 12) ||
          lanes['top-1'].some((usedX) => Math.abs(usedX - xPx) < halfW + 12);
        const bottomBlocked =
          lanes['bottom-0'].some((usedX) => Math.abs(usedX - xPx) < halfW + 12) ||
          lanes['bottom-1'].some((usedX) => Math.abs(usedX - xPx) < halfW + 12);
        const pinSide: 'top' | 'bottom' =
          bottomBlocked && !topBlocked
            ? 'top'
            : topBlocked && !bottomBlocked
              ? 'bottom'
              : idx % 2 === 0
                ? 'top'
                : 'bottom';
        map.set(ev.id, {
          event: ev,
          xPx,
          cardCenterPx: xPx,
          side: pinSide,
          tier: 0,
          isExpandedCard: false,
        });
      }
    });

    return visibleEvents.map((ev) => map.get(ev.id)!).filter(Boolean);
  }, [camera.end, camera.start, dayToPx, timeline, viewportWidth, visibleSpan, zoomFactor]);

  // Adaptive day ticks inside the current visible window
  const rulerTicks = useMemo(() => {
    const step = chooseTickStep(pxPerDay);
    const firstTick = Math.ceil(camera.start / step) * step;
    const ticks: Array<{ day: number; xPx: number }> = [];
    for (let d = firstTick; d <= camera.end + 0.001; d += step) {
      const safeDay = Math.round(d);
      if (safeDay >= 0 && safeDay <= spanDays) {
        ticks.push({ day: safeDay, xPx: dayToPx(safeDay) });
      }
    }
    return ticks;
  }, [camera.end, camera.start, dayToPx, pxPerDay, spanDays]);

  const activeIdx = useMemo(() => {
    const idx = timeline.findIndex((ev) => ev.id === selectedId);
    return idx >= 0 ? idx : Math.max(0, timeline.length - 1);
  }, [timeline, selectedId]);
  const activeEvent = timeline[activeIdx] ?? null;

  const hasBothMajorAndRegular = useMemo(
    () => timeline.some((e) => e.isMajor) && timeline.some((e) => !e.isMajor),
    [timeline]
  );

  const visibleArchiveEvents = useMemo(() => {
    if (filterMode === 'major') return timeline.filter((e) => e.isMajor);
    return timeline;
  }, [timeline, filterMode]);

  // Slider maps exponentially [0..100] <-> [spanDays..minSpan] for linear-feeling magnification
  const sliderValue = useMemo(() => {
    if (spanDays <= minSpan) return 0;
    const ratio = Math.log(spanDays / visibleSpan) / Math.log(spanDays / minSpan);
    return clamp(Math.round(ratio * 100), 0, 100);
  }, [minSpan, spanDays, visibleSpan]);

  const handleSliderChange = (rawPct: number) => {
    if (spanDays <= minSpan) return;
    const targetSpan =
      spanDays * Math.pow(minSpan / spanDays, clamp(rawPct, 0, 100) / 100);
    zoomAt(targetSpan, resolveAnchorRatio());
  };

  // Pointer interactions on stage
  const handleStageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startCam: cameraRef.current,
      moved: false,
    };
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = clamp((e.clientX - rect.left - trackPadX) / innerWidth, 0, 1);
    lastAnchorRatioRef.current = u;

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      if (Math.abs(dx) > 4) dragRef.current.moved = true;
      const startCam = dragRef.current.startCam;
      const curSpan = startCam.end - startCam.start;
      const shiftDays = -(dx / innerWidth) * curSpan;
      const nextStart = clamp(
        startCam.start + shiftDays,
        0,
        Math.max(0, spanDays - curSpan)
      );
      const next = { start: nextStart, end: nextStart + curSpan };
      commitCamera(next);
      setHoverInfo({
        xPx: trackPadX + u * innerWidth,
        day: clamp(Math.round(next.start + u * curSpan), 0, spanDays),
      });
      return;
    }

    const cam = cameraRef.current;
    setHoverInfo({
      xPx: trackPadX + u * innerWidth,
      day: clamp(
        Math.round(cam.start + u * (cam.end - cam.start)),
        0,
        spanDays
      ),
    });
  };

  const handleStageMouseLeave = () => {
    setHoverInfo(null);
    if (dragRef.current.active) {
      dragRef.current.active = false;
      window.setTimeout(() => {
        dragRef.current.moved = false;
      }, 40);
    }
  };

  const handleStageMouseUp = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    window.setTimeout(() => {
      dragRef.current.moved = false;
    }, 40);
  };

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const u = clamp((e.clientX - rect.left - trackPadX) / innerWidth, 0, 1);
    lastAnchorRatioRef.current = u;
    zoomAt((cameraRef.current.end - cameraRef.current.start) / 2.2, u);
  };

  const handleNodeClick = (placed: PlacedNode) => {
    if (dragRef.current.moved) return;
    setSelectedId(placed.event.id);
    if (!placed.isExpandedCard) {
      focusDay(
        placed.event.day,
        Math.min(visibleSpan * 0.45, Math.max(minSpan, Math.round(spanDays * 0.22)))
      );
    }
  };

  const handleDelete = async (ev: TimelineEventItem) => {
    const ok = window.confirm(
      isIt
        ? `Eliminare "${ev.title}" (Day ${ev.day}) dalla timeline?`
        : `Delete "${ev.titleEn || ev.title}" (Day ${ev.day})?`
    );
    if (!ok) return;
    setActionError(null);
    try {
      await deleteTimelineEvent(ev.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  const isZoomed = zoomFactor > 1.03;
  const viewStartDay = Math.max(0, Math.round(camera.start));
  const viewEndDay = Math.min(spanDays, Math.round(camera.end));

  return (
    <div className="min-h-screen pt-28 pb-24 bg-bg-main relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[440px] ambient-hero-glow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px] tech-grid-fade opacity-65"
      />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 text-left">
        {/* Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <span className="inline-block text-xs font-mono uppercase tracking-[0.2em] text-accent-cyan mb-2">
              DAY 0 — DAY {currentWorldDay}
            </span>
            <h1 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-text-primary">
              Timeline<span className="text-accent-cyan">.</span>
            </h1>
            <p className="mt-3 text-sm sm:text-base text-text-secondary leading-relaxed">
              {isIt
                ? 'Cronologia del mondo Fermium. Gli eventi importanti restano fissati sull’asse; usa la rotella sul grafico per zoomare sui singoli giorni.'
                : 'Fermium world chronology. Major milestones stay pinned on the axis; scroll over the track to zoom into individual days.'}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingEvent(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent-cyan hover:bg-accent-cyan-hover text-[#061018] font-heading font-semibold text-xs sm:text-sm shadow-glow-cyan transition-colors cursor-pointer active:scale-[0.96] shrink-0 self-start md:self-auto"
            >
              <Plus className="w-4 h-4 stroke-[2.25]" />
              <span>{isIt ? 'Aggiungi tappa' : 'Add milestone'}</span>
            </button>
          )}
        </div>

        {actionError && (
          <div className="rounded-xl border border-white/15 bg-bg-secondary px-4 py-3 text-xs font-mono text-text-primary">
            {actionError}
          </div>
        )}

        {/* Interactive Cursor-Anchored Timeline Stage */}
        <div className="rounded-2xl bg-[#0B1018]/90 border border-white/[0.08] overflow-hidden isolate shadow-glass">
          {/* Quiet Utility Bar */}
          <div className="px-4 sm:px-6 py-3 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3 bg-[#090D14]/80">
            <div className="flex items-center gap-4 text-xs font-mono">
              <span className="text-text-primary font-semibold tabular-nums">
                Day {viewStartDay} — Day {viewEndDay}
              </span>
              <span className="hidden sm:inline text-text-muted text-[11px]">
                {hoverInfo
                  ? `${isIt ? 'Cursore' : 'Cursor'}: Day ${hoverInfo.day}`
                  : isIt
                    ? 'Scorri con la rotella sul grafico per zoomare'
                    : 'Scroll on the canvas to zoom at cursor'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {isZoomed && (
                <button
                  type="button"
                  onClick={() => commitCamera({ start: 0, end: spanDays })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-mono text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>1×</span>
                </button>
              )}

              <div className="flex items-center gap-1.5 rounded-xl bg-[#070A0F] border border-white/10 px-2 py-1">
                <button
                  type="button"
                  onClick={() => zoomAt(visibleSpan * 1.4, resolveAnchorRatio())}
                  aria-label={isIt ? 'Riduci zoom' : 'Zoom out'}
                  className="p-1 rounded-lg text-text-secondary hover:text-white cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>

                <input
                  type="range"
                  aria-label={isIt ? 'Livello zoom timeline' : 'Timeline zoom'}
                  min={0}
                  max={100}
                  step={1}
                  value={sliderValue}
                  onChange={(e) => handleSliderChange(Number(e.target.value))}
                  className="w-24 sm:w-32 accent-accent-cyan cursor-pointer"
                />

                <button
                  type="button"
                  onClick={() => zoomAt(visibleSpan / 1.4, resolveAnchorRatio())}
                  aria-label={isIt ? 'Aumenta zoom' : 'Zoom in'}
                  className="p-1 rounded-lg text-text-secondary hover:text-white cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>

                <span className="text-[11px] font-mono font-semibold text-accent-cyan tabular-nums w-11 text-right">
                  {zoomFactor.toFixed(1)}×
                </span>
              </div>
            </div>
          </div>

          {/* Interactive World-Space Axis Canvas */}
          <div
            ref={stageRef}
            onMouseDown={handleStageMouseDown}
            onMouseMove={handleStageMouseMove}
            onMouseUp={handleStageMouseUp}
            onMouseLeave={handleStageMouseLeave}
            onDoubleClick={handleStageDoubleClick}
            className={`relative h-[370px] sm:h-[400px] w-full overflow-hidden select-none ${
              isZoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
            }`}
          >
            {/* Cursor Hairline Readout */}
            {hoverInfo && (
              <div
                aria-hidden="true"
                style={{ left: `${hoverInfo.xPx}px` }}
                className="pointer-events-none absolute top-5 bottom-8 w-px bg-accent-cyan/25"
              >
                <span className="absolute top-0 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#070A0F]/90 border border-accent-cyan/35 text-[10px] font-mono text-accent-cyan tabular-nums whitespace-nowrap">
                  Day {hoverInfo.day}
                </span>
              </div>
            )}

            {/* Today Vertical Marker */}
            {currentWorldDay >= camera.start - 0.5 &&
              currentWorldDay <= camera.end + 0.5 && (
                <div
                  aria-hidden="true"
                  style={{ left: `${dayToPx(currentWorldDay)}px` }}
                  className="pointer-events-none absolute top-5 bottom-8 w-px bg-white/15"
                >
                  <span className="absolute bottom-0 -translate-x-1/2 px-2 py-0.5 rounded bg-[#070A0F] border border-white/15 text-[10px] font-mono text-text-secondary whitespace-nowrap tabular-nums">
                    {isIt ? `Oggi · D${currentWorldDay}` : `Today · D${currentWorldDay}`}
                  </span>
                </div>
              )}

            {/* Horizontal Cyan Laser Rail */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-gradient-to-r from-accent-cyan/20 via-accent-cyan/75 to-accent-cyan/20"
            />

            {/* Adaptive Day Ruler Ticks */}
            {rulerTicks.map((tick) => (
              <div
                key={tick.day}
                style={{ left: `${tick.xPx}px` }}
                className="pointer-events-none absolute top-1/2 -translate-x-1/2"
              >
                <div className="w-px h-2.5 bg-white/20 mx-auto -mt-1.5" />
                <span className="block mt-2 text-[10px] font-mono text-text-muted tabular-nums whitespace-nowrap">
                  D{tick.day}
                </span>
              </div>
            ))}

            {/* Timeline Markers & Floating Immersive Cards */}
            {placedNodes.map((placed) => {
              const { event, xPx, cardCenterPx, side, tier, isExpandedCard } =
                placed;
              const isSelected = event.id === activeEvent?.id;
              const titleText = isIt ? event.title : event.titleEn || event.title;
              const stemHeight = !isExpandedCard ? 0 : tier === 0 ? 22 : 112;

              return (
                <React.Fragment key={event.id}>
                  {/* Node Marker strictly pinned on axis */}
                  <button
                    type="button"
                    onClick={() => handleNodeClick(placed)}
                    style={{ left: `${xPx}px` }}
                    title={`Day ${event.day} · ${titleText}`}
                    aria-label={`Day ${event.day}: ${titleText}`}
                    className={`group/pin absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 p-1.5 transition-transform duration-150 cursor-pointer ${
                      isSelected ? 'scale-125' : 'hover:scale-125'
                    }`}
                  >
                    {event.isMajor ? (
                      <span
                        className={`block w-3.5 h-3.5 rotate-45 rounded-[2px] border-2 border-[#070A0F] bg-yellow-400 shadow-[0_0_12px_rgba(250,204,21,0.65)] ${
                          isSelected ? 'ring-2 ring-yellow-300/60' : ''
                        }`}
                      />
                    ) : (
                      <span
                        className={`block w-2.5 h-2.5 rounded-full border-2 border-[#070A0F] bg-accent-cyan ${
                          isSelected ? 'ring-2 ring-accent-cyan/60' : ''
                        }`}
                      />
                    )}

                    {!isExpandedCard && (
                      <span
                        className={`absolute ${
                          side === 'top' ? '-top-5' : 'top-5'
                        } left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#070A0F]/95 border border-white/15 group-hover/pin:border-accent-cyan/60 text-[11px] font-mono text-text-secondary group-hover/pin:text-white tabular-nums whitespace-nowrap`}
                      >
                        D{event.day}
                      </span>
                    )}
                  </button>

                  {/* Connector & Floating Full-Bleed Card */}
                  {isExpandedCard && (
                    <>
                      <div
                        aria-hidden="true"
                        style={{
                          left: `${xPx}px`,
                          height: `${stemHeight}px`,
                        }}
                        className={`pointer-events-none absolute top-1/2 -translate-x-1/2 w-px ${
                          side === 'top' ? '-translate-y-full' : ''
                        } ${
                          event.isMajor ? 'bg-yellow-400/55' : 'bg-accent-cyan/45'
                        }`}
                      />

                      <button
                        type="button"
                        onClick={() => handleNodeClick(placed)}
                        style={{
                          width: `${CARD_WIDTH_PX}px`,
                          left: `${cardCenterPx}px`,
                          ...(side === 'top'
                            ? { bottom: `calc(50% + ${stemHeight}px)` }
                            : { top: `calc(50% + ${stemHeight}px)` }),
                        }}
                        className={`group/card absolute -translate-x-1/2 h-[88px] rounded-xl overflow-hidden isolate bg-[#070A10] text-left transition-[transform,box-shadow] duration-150 cursor-pointer active:scale-[0.97] ${
                          event.isMajor
                            ? isSelected
                              ? 'ring-2 ring-inset ring-yellow-400 shadow-[0_0_24px_-4px_rgba(250,204,21,0.45)] z-30'
                              : 'ring-1 ring-inset ring-yellow-400/55 hover:ring-yellow-300 z-10'
                            : isSelected
                              ? 'ring-2 ring-inset ring-accent-cyan shadow-[0_0_24px_-4px_rgba(34,211,238,0.45)] z-30'
                              : 'ring-1 ring-inset ring-white/15 hover:ring-accent-cyan/65 z-10'
                        }`}
                      >
                        {event.imageUrl ? (
                          <img
                            src={event.imageUrl}
                            alt={titleText}
                            loading="lazy"
                            className="absolute inset-0 w-full h-full object-cover rounded-[inherit] transition-transform duration-300 group-hover/card:scale-105"
                          />
                        ) : (
                          <div className="absolute inset-0 pattern-dots opacity-50" />
                        )}

                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#05080D]/95 via-[#05080D]/40 to-transparent"
                        />

                        <div className="relative h-full p-2.5 flex flex-col justify-between">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`px-1.5 py-0.5 rounded bg-[#06090E]/85 border text-[11px] font-mono font-semibold tabular-nums ${
                                event.isMajor
                                  ? 'border-yellow-400/50 text-yellow-300'
                                  : 'border-accent-cyan/45 text-accent-cyan'
                              }`}
                            >
                              Day {event.day}
                            </span>

                            {event.versionTag && (
                              <span className="px-1.5 py-0.5 rounded bg-yellow-400 text-[#070A0F] text-[11px] font-mono font-bold">
                                v{event.versionTag}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] font-heading font-semibold text-white leading-tight line-clamp-2">
                            {titleText}
                          </div>
                        </div>
                      </button>
                    </>
                  )}
                </React.Fragment>
              );
            })}

            {/* Axis Legend Micro-strip */}
            <div className="pointer-events-none absolute bottom-2.5 left-4 sm:left-6 flex items-center gap-4 text-[10px] font-mono text-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rotate-45 rounded-[1px] bg-yellow-400" />
                <span>{isIt ? 'Importante' : 'Major'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-accent-cyan" />
                <span>{isIt ? 'Giornaliera' : 'Daily'}</span>
              </span>
            </div>
          </div>
        </div>

        {/* IMMERSIVE SPOTLIGHT + ARCHIVE OR CLEAN EMPTY STATE */}
        {timeline.length === 0 ? (
          <div className="rounded-2xl bg-[#0B1018]/85 border border-white/[0.08] px-6 py-12 text-center space-y-3">
            <h2 className="text-lg font-heading font-semibold text-text-primary">
              {isIt ? 'Nessuna tappa pubblicata' : 'No milestones published yet'}
            </h2>
            <p className="text-sm text-text-secondary max-w-md mx-auto">
              {isIt
                ? 'Le tappe caricate dallo staff appariranno lungo la linea temporale a partire dal Giorno 0.'
                : 'Milestones published by staff will appear along the timeline starting from Day 0.'}
            </p>
            {isAdmin && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingEvent(null);
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-cyan hover:bg-accent-cyan-hover text-[#061018] font-heading font-semibold text-xs cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {isIt ? 'Aggiungi la prima tappa' : 'Publish first milestone'}
                  </span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Immersive Widescreen Spotlight */}
            {activeEvent && (
              <div className="relative rounded-2xl overflow-hidden isolate aspect-[16/9] sm:aspect-[21/9] min-h-[260px] bg-[#080C12] ring-1 ring-inset ring-white/10 shadow-glass">
                {activeEvent.imageUrl ? (
                  <img
                    src={activeEvent.imageUrl}
                    alt={
                      isIt
                        ? activeEvent.title
                        : activeEvent.titleEn || activeEvent.title
                    }
                    className="absolute inset-0 w-full h-full object-cover rounded-[inherit]"
                  />
                ) : (
                  <div className="absolute inset-0 pattern-dots opacity-45" />
                )}

                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#06090F] via-[#06090F]/45 to-[#06090F]/20"
                />

                {/* Top Bar: Day Pill + Top-Right Navigation */}
                <div className="relative z-10 h-full p-5 sm:p-8 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-lg bg-[#06090F]/85 border text-xs font-mono font-semibold tabular-nums ${
                          activeEvent.isMajor
                            ? 'border-yellow-400/55 text-yellow-300'
                            : 'border-accent-cyan/45 text-accent-cyan'
                        }`}
                      >
                        Day {activeEvent.day}
                      </span>

                      {activeEvent.versionTag && (
                        <span className="px-2.5 py-1 rounded-lg bg-yellow-400 text-[#06090F] text-xs font-mono font-bold">
                          v{activeEvent.versionTag}
                        </span>
                      )}

                      <span className="px-2.5 py-1 rounded-lg bg-[#06090F]/80 border border-white/10 text-xs font-mono text-text-secondary">
                        {formatTimelineDate(activeEvent.dateIso, isIt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={activeIdx <= 0}
                        onClick={() => {
                          const prev = timeline[activeIdx - 1];
                          if (prev) setSelectedId(prev.id);
                        }}
                        aria-label={isIt ? 'Tappa precedente' : 'Previous event'}
                        className="p-2 rounded-xl bg-[#06090F]/80 hover:bg-[#06090F] border border-white/15 text-text-secondary hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        disabled={activeIdx >= timeline.length - 1}
                        onClick={() => {
                          const next = timeline[activeIdx + 1];
                          if (next) setSelectedId(next.id);
                        }}
                        aria-label={isIt ? 'Tappa successiva' : 'Next event'}
                        className="p-2 rounded-xl bg-[#06090F]/80 hover:bg-[#06090F] border border-white/15 text-text-secondary hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => focusDay(activeEvent.day)}
                        aria-label={isIt ? 'Centra sulla timeline' : 'Focus on timeline'}
                        title={isIt ? 'Centra sulla timeline' : 'Focus on timeline'}
                        className="p-2 rounded-xl bg-[#06090F]/80 hover:bg-[#06090F] border border-accent-cyan/40 text-accent-cyan cursor-pointer transition-colors"
                      >
                        <Crosshair className="w-4 h-4" />
                      </button>

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEvent(activeEvent);
                              setModalOpen(true);
                            }}
                            aria-label={isIt ? 'Modifica' : 'Edit'}
                            className="p-2 rounded-xl bg-[#06090F]/80 hover:bg-[#06090F] border border-white/15 text-text-secondary hover:text-accent-cyan cursor-pointer transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(activeEvent)}
                            aria-label={isIt ? 'Elimina' : 'Delete'}
                            className="p-2 rounded-xl bg-[#06090F]/80 hover:bg-[#06090F] border border-white/15 text-text-secondary hover:text-white cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Bottom Headline Overlay */}
                  <div className="max-w-2xl space-y-1.5">
                    <h2 className="text-2xl sm:text-3xl font-heading font-bold text-white tracking-tight">
                      {isIt
                        ? activeEvent.title
                        : activeEvent.titleEn || activeEvent.title}
                    </h2>
                    {(activeEvent.subtitle || activeEvent.subtitleEn) && (
                      <p className="text-sm text-text-secondary leading-relaxed">
                        {isIt
                          ? activeEvent.subtitle
                          : activeEvent.subtitleEn || activeEvent.subtitle}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Full-Bleed Immersive Card Grid (No Boxy Footers, Zero Corner Bleed) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-mono uppercase tracking-[0.16em] text-text-muted">
                  {isIt
                    ? `Archivio (${visibleArchiveEvents.length})`
                    : `Archive (${visibleArchiveEvents.length})`}
                </span>

                {hasBothMajorAndRegular && (
                  <div className="inline-flex items-center p-0.5 rounded-xl bg-[#0B1018] border border-white/10 text-xs font-mono">
                    <button
                      type="button"
                      onClick={() => setFilterMode('all')}
                      className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                        filterMode === 'all'
                          ? 'bg-accent-cyan text-[#061018] font-semibold'
                          : 'text-text-secondary hover:text-white'
                      }`}
                    >
                      {isIt ? 'Tutte' : 'All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterMode('major')}
                      className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                        filterMode === 'major'
                          ? 'bg-yellow-400 text-[#06090F] font-semibold'
                          : 'text-text-secondary hover:text-white'
                      }`}
                    >
                      {isIt ? 'Importanti' : 'Major'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {visibleArchiveEvents.map((ev) => {
                  const isSelected = ev.id === activeEvent?.id;
                  const titleText = isIt ? ev.title : ev.titleEn || ev.title;
                  const subText = isIt
                    ? ev.subtitle
                    : ev.subtitleEn || ev.subtitle;

                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(ev.id);
                        focusDay(ev.day);
                      }}
                      className={`group relative flex flex-col justify-end text-left w-full aspect-[16/10] rounded-2xl overflow-hidden isolate bg-[#080C12] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 cursor-pointer active:scale-[0.98] ${
                        isSelected
                          ? ev.isMajor
                            ? 'ring-2 ring-inset ring-yellow-400 shadow-[0_0_24px_-6px_rgba(250,204,21,0.35)]'
                            : 'ring-2 ring-inset ring-accent-cyan shadow-[0_0_24px_-6px_rgba(34,211,238,0.35)]'
                          : 'ring-1 ring-inset ring-white/10 hover:ring-white/30'
                      }`}
                    >
                      {ev.imageUrl ? (
                        <img
                          src={ev.imageUrl}
                          alt={titleText}
                          loading="lazy"
                          className="absolute inset-0 w-full h-full object-cover rounded-[inherit] transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="absolute inset-0 pattern-dots opacity-40" />
                      )}

                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#05080D]/95 via-[#05080D]/40 to-transparent"
                      />

                      <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md bg-[#06090E]/85 border text-[11px] font-mono font-semibold tabular-nums ${
                              ev.isMajor
                                ? 'border-yellow-400/50 text-yellow-300'
                                : 'border-accent-cyan/45 text-accent-cyan'
                            }`}
                          >
                            Day {ev.day}
                          </span>

                          {ev.versionTag && (
                            <span className="px-2 py-0.5 rounded-md bg-yellow-400 text-[#06090F] text-[10px] font-mono font-bold">
                              v{ev.versionTag}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="text-[11px] font-mono text-text-secondary/90">
                            {formatTimelineDate(ev.dateIso, isIt)}
                          </div>
                          <h3 className="text-base font-heading font-bold text-white leading-snug">
                            {titleText}
                          </h3>
                          {subText && (
                            <p className="text-xs text-text-secondary line-clamp-1">
                              {subText}
                            </p>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Modal */}
      {isAdmin && (
        <React.Suspense fallback={null}>
          <TimelineEventFormModal
            isOpen={modalOpen}
            initialEvent={editingEvent}
            onClose={() => {
              setModalOpen(false);
              setEditingEvent(null);
            }}
            onSave={saveTimelineEvent}
          />
        </React.Suspense>
      )}
    </div>
  );
};
