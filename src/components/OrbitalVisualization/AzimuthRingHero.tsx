import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Crosshair, Eye, Plus, Check } from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import { ApiSyncMeta, LaunchItem } from '../../types/space';
import {
  formatCountdown,
  getAgencyDisplay,
  getEstimatedInclinationDeg,
  getMissionTitle,
  getRocketShortName,
  getStatusPresentation,
  resolveLaunchImage,
  SVG_ROCKET_FALLBACK,
} from '../../utils/formatters';

interface AzimuthRingHeroProps {
  launches: LaunchItem[];
  nowMs: number;
  selectedLaunchId: string | null;
  theme: 'dark' | 'light';
  isTracked: (id: string) => boolean;
  onSelectMission: (launch: LaunchItem) => void;
  onInspectMission: (launch: LaunchItem) => void;
  onToggleTrack: (launch: LaunchItem) => void;
  apiMeta: ApiSyncMeta;
}

const RING_STEP_RAD = 0.285;

export const AzimuthRingHero: React.FC<AzimuthRingHeroProps> = ({
  launches,
  nowMs,
  theme,
  isTracked,
  onSelectMission,
  onInspectMission,
  onToggleTrack,
  apiMeta,
}) => {
  const heroLaunches = useMemo(() => {
    const slice = launches.slice(0, 6);
    if (slice.length === 0) return [];
    const filled = [...slice];
    while (filled.length < 6) {
      filled.push(slice[filled.length % slice.length]);
    }
    return filled;
  }, [launches]);

  const { playCue } = useMissionAudio();
  const [activeIndex, setActiveIndex] = useState(0);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const themeRef = useRef<'dark' | 'light'>(theme);
  themeRef.current = theme;

  const animStateRef = useRef({
    currentAngle: 0,
    targetAngle: 0,
    isAnimating: false,
    isDragging: false,
    dragStartX: 0,
    dragLastX: 0,
    dragMoved: false,
    activeIndex: 0,
    cx: 0,
    cy: 0,
    R: 1180,
    width: 0,
    height: 0,
    dpr: 1,
    rafId: 0,
  });

  const activeLaunch = heroLaunches[activeIndex] || launches[0] || null;

  const drawRing = (angleRad: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { cx, cy, R, width, height, dpr } = animStateRef.current;
    if (!width || !height) return;

    const isLight = themeRef.current === 'light';

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const halfSpan = Math.asin(Math.min(0.95, (width * 0.65) / R)) + 0.14;
    const startTheta = -Math.PI / 2 - halfSpan;
    const endTheta = -Math.PI / 2 + halfSpan;

    // Ring band
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R + 32, startTheta, endTheta);
    ctx.arc(cx, cy, R - 130, endTheta, startTheta, true);
    ctx.closePath();
    const rimGrad = ctx.createRadialGradient(cx, cy, R - 130, cx, cy, R + 32);
    if (isLight) {
      rimGrad.addColorStop(0, 'rgba(232, 240, 248, 0.96)');
      rimGrad.addColorStop(0.22, 'rgba(255, 255, 255, 0.98)');
      rimGrad.addColorStop(0.75, 'rgba(244, 247, 251, 0.98)');
      rimGrad.addColorStop(0.96, 'rgba(220, 232, 244, 0.98)');
      rimGrad.addColorStop(1, 'rgba(2, 132, 199, 0.2)');
    } else {
      rimGrad.addColorStop(0, 'rgba(9, 16, 29, 0.94)');
      rimGrad.addColorStop(0.2, 'rgba(18, 28, 46, 0.96)');
      rimGrad.addColorStop(0.75, 'rgba(12, 20, 34, 0.98)');
      rimGrad.addColorStop(0.96, 'rgba(28, 44, 68, 0.96)');
      rimGrad.addColorStop(1, 'rgba(56, 189, 248, 0.25)');
    }
    ctx.fillStyle = rimGrad;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, R + 28, startTheta, endTheta);
    ctx.strokeStyle = isLight ? 'rgba(15, 26, 40, 0.16)' : 'rgba(125, 211, 252, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R - 122, startTheta, endTheta);
    ctx.strokeStyle = isLight ? 'rgba(15, 26, 40, 0.12)' : 'rgba(125, 211, 252, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R - 18, startTheta, endTheta);
    ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.28)' : 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    const degPerRad = 180 / Math.PI;
    const minDeg = Math.floor((startTheta - angleRad + Math.PI / 2) * degPerRad) - 2;
    const maxDeg = Math.ceil((endTheta - angleRad + Math.PI / 2) * degPerRad) + 2;

    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let deg = minDeg; deg <= maxDeg; deg++) {
      const theta = -Math.PI / 2 + angleRad + deg / degPerRad;
      if (theta < startTheta - 0.03 || theta > endTheta + 0.03) continue;

      const isMajor = deg % 10 === 0;
      const isMid = deg % 5 === 0 && !isMajor;
      const rOuter = R + 16;
      const rInner = isMajor ? R - 8 : isMid ? R + 1 : R + 8;

      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      ctx.beginPath();
      ctx.moveTo(cx + rInner * cos, cy + rInner * sin);
      ctx.lineTo(cx + rOuter * cos, cy + rOuter * sin);
      if (isLight) {
        ctx.strokeStyle = isMajor
          ? 'rgba(15, 26, 40, 0.45)'
          : isMid
          ? 'rgba(15, 26, 40, 0.24)'
          : 'rgba(15, 26, 40, 0.11)';
      } else {
        ctx.strokeStyle = isMajor
          ? 'rgba(125, 211, 252, 0.65)'
          : isMid
          ? 'rgba(125, 211, 252, 0.32)'
          : 'rgba(125, 211, 252, 0.14)';
      }
      ctx.lineWidth = isMajor ? 1.5 : 1;
      ctx.stroke();

      if (isMajor) {
        const displayDeg = (((deg + 360) % 360) + 360) % 360;
        const labelR = R - 34;
        ctx.save();
        ctx.translate(cx + labelR * cos, cy + labelR * sin);
        ctx.rotate(theta + Math.PI / 2);
        ctx.fillStyle = isLight ? 'rgba(66, 84, 106, 0.9)' : 'rgba(159, 178, 200, 0.85)';
        ctx.fillText(`${String(displayDeg).padStart(3, '0')}°`, 0, 0);
        ctx.restore();
      }
    }

    const pointerY = cy - (R + 36);
    ctx.beginPath();
    ctx.moveTo(cx, pointerY + 13);
    ctx.lineTo(cx - 7, pointerY);
    ctx.lineTo(cx + 7, pointerY);
    ctx.closePath();
    ctx.fillStyle = isLight ? '#0284c7' : '#38bdf8';
    ctx.fill();

    ctx.restore();
  };

  useEffect(() => {
    drawRing(animStateRef.current.currentAngle);
  }, [theme]);

  const positionSlots = () => {
    const s = animStateRef.current;
    if (!s.width || heroLaunches.length === 0) return;

    const slotW = s.width < 768 ? 164 : 210;
    const halfW = slotW / 2;

    let nearestIdx = 0;
    let nearestAbs = Infinity;

    for (let i = 0; i < heroLaunches.length; i++) {
      const relAngle = i * RING_STEP_RAD + s.currentAngle;
      const absA = Math.abs(relAngle);
      if (absA < nearestAbs) {
        nearestAbs = absA;
        nearestIdx = i;
      }

      const el = slotRefs.current[i];
      if (!el) continue;

      const theta = -Math.PI / 2 + relAngle;
      const slotR = s.R - 18;
      const x = s.cx + slotR * Math.cos(theta) - halfW;
      const y = s.cy + slotR * Math.sin(theta) - (s.width < 768 ? 64 : 84);
      const rotDeg = (relAngle * 180) / Math.PI;
      const scale = Math.max(0.76, 1 - Math.abs(relAngle) * 0.32);
      const opacity =
        Math.abs(relAngle) > 0.72 ? 0 : Math.max(0.28, 1 - Math.abs(relAngle) * 1.15);

      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(
        2
      )}px, 0) rotate(${rotDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(Math.round(50 - Math.abs(relAngle) * 30));
    }

    if (nearestIdx !== s.activeIndex) {
      s.activeIndex = nearestIdx;
      setActiveIndex(nearestIdx);
      const nextLaunch = heroLaunches[nearestIdx];
      if (nextLaunch) onSelectMission(nextLaunch);
    }
  };

  const requestRedraw = () => {
    const s = animStateRef.current;
    if (s.isAnimating) return;
    s.isAnimating = true;

    const step = () => {
      if (!s.isAnimating) return;
      if (!s.isDragging) {
        const diff = s.targetAngle - s.currentAngle;
        s.currentAngle += diff * 0.16;
        if (Math.abs(diff) < 0.0006) {
          s.currentAngle = s.targetAngle;
          s.isAnimating = false;
        }
      }
      drawRing(s.currentAngle);
      positionSlots();
      if (s.isAnimating) {
        s.rafId = requestAnimationFrame(step);
      }
    };
    s.rafId = requestAnimationFrame(step);
  };

  const rotateToIndex = (idx: number) => {
    const maxIdx = Math.max(0, heroLaunches.length - 1);
    const clamped = Math.max(0, Math.min(maxIdx, idx));
    animStateRef.current.targetAngle = -clamped * RING_STEP_RAD;
    requestRedraw();
  };

  useEffect(() => {
    const computeGeometry = () => {
      const vp = viewportRef.current;
      const canvas = canvasRef.current;
      if (!vp || !canvas) return;
      const rect = vp.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = rect.width || window.innerWidth;
      const h = rect.height || 400;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);

      const R = Math.max(920, w * 1.15);
      const cx = w / 2;
      const topMargin = w < 768 ? 114 : 134;
      const cy = R + topMargin;

      Object.assign(animStateRef.current, { cx, cy, R, width: w, height: h, dpr });
      drawRing(animStateRef.current.currentAngle);
      positionSlots();
    };

    computeGeometry();
    const ro = new ResizeObserver(computeGeometry);
    if (viewportRef.current) ro.observe(viewportRef.current);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(animStateRef.current.rafId);
    };
  }, [heroLaunches.length]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const s = animStateRef.current;
      if (!s.isDragging) return;
      const dx = e.clientX - s.dragLastX;
      if (Math.abs(e.clientX - s.dragStartX) > 6) s.dragMoved = true;
      s.dragLastX = e.clientX;
      const minAngle = -Math.max(0, heroLaunches.length - 1) * RING_STEP_RAD;
      s.currentAngle = Math.max(minAngle, Math.min(0, s.currentAngle + dx * 0.0012));
      s.targetAngle = s.currentAngle;
      requestRedraw();
    };

    const onPointerUp = () => {
      const s = animStateRef.current;
      if (!s.isDragging) return;
      s.isDragging = false;
      const snappedIdx = Math.round(-s.currentAngle / RING_STEP_RAD);
      rotateToIndex(snappedIdx);
      window.setTimeout(() => {
        s.dragMoved = false;
      }, 60);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [heroLaunches.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        rotateToIndex(Math.round(-animStateRef.current.targetAngle / RING_STEP_RAD) - 1);
      } else if (e.key === 'ArrowRight') {
        rotateToIndex(Math.round(-animStateRef.current.targetAngle / RING_STEP_RAD) + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [heroLaunches.length]);

  if (!activeLaunch) return null;

  const statusMeta = getStatusPresentation(activeLaunch);
  const bgUrl = resolveLaunchImage(activeLaunch);
  const tracked = isTracked(activeLaunch.id);

  const statusToneClasses =
    statusMeta.tone === 'emerald'
      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
      : statusMeta.tone === 'amber'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
      : statusMeta.tone === 'red'
      ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/35'
      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35';

  return (
    <section
      id="trajectory"
      aria-label="Orbital Trajectory Azimuth Selector"
      className="relative min-h-[730px] overflow-hidden border-b border-[var(--line-subtle)] bg-[var(--bg-void)] flex flex-col justify-between"
    >
      <div className="absolute inset-0 z-0 pointer-events-none">
        <img
          key={activeLaunch.id}
          src={bgUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = SVG_ROCKET_FALLBACK;
          }}
          className="w-full h-full object-cover object-center opacity-25 dark:opacity-35 scale-[1.02] transition-opacity duration-500"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              theme === 'light'
                ? 'linear-gradient(180deg, rgba(244, 247, 251, 0.84) 0%, rgba(232, 240, 248, 0.78) 45%, rgba(244, 247, 251, 0.96) 100%)'
                : 'linear-gradient(180deg, rgba(5, 9, 17, 0.84) 0%, rgba(9, 16, 29, 0.72) 45%, rgba(5, 9, 17, 0.96) 100%)',
          }}
        />
        <div className="absolute inset-0 mc-grid-bg opacity-65" />
      </div>

      <div className="relative z-10 pt-8 pb-4 px-4 sm:px-6 text-center max-w-4xl mx-auto w-full">
        <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs font-label tracking-[0.2em] uppercase text-[var(--ink-secondary)] mb-3">
          <span>{getAgencyDisplay(activeLaunch)}</span>
          <span aria-hidden="true">·</span>
          <span>{getRocketShortName(activeLaunch)}</span>
          <span aria-hidden="true">·</span>
          <span>{activeLaunch.pad?.location?.name || activeLaunch.pad?.name || 'Launch Pad'}</span>
          <span aria-hidden="true">·</span>
          <span
            className={
              apiMeta.launchesMode === 'fallback'
                ? 'text-amber-600 dark:text-amber-300'
                : 'text-sky-600 dark:text-sky-300'
            }
          >
            {apiMeta.launchesMode === 'live'
              ? 'LL2 LIVE'
              : apiMeta.launchesMode === 'cached'
              ? 'LL2 CACHED'
              : 'DEMONSTRATION FALLBACK'}
          </span>
        </div>

        <h1
          className="font-display font-bold uppercase tracking-wide text-slate-900 dark:text-white mx-auto mb-4 leading-[0.98]"
          style={{ fontSize: 'clamp(2.2rem, 4.4vw, 3.85rem)', textWrap: 'balance', maxWidth: '20ch' }}
        >
          {getMissionTitle(activeLaunch)}
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-4 mb-5">
          <div
            className="font-display font-bold tabular-nums tracking-wider text-slate-900 dark:text-white"
            style={{ fontSize: 'clamp(2rem, 3.8vw, 3.1rem)', lineHeight: 1 }}
          >
            {formatCountdown(activeLaunch.net, nowMs)}
          </div>
          <span
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded border text-xs font-label font-semibold tracking-[0.16em] uppercase ${statusToneClasses}`}
          >
            <span aria-hidden="true">{statusMeta.symbol}</span>
            <span>{statusMeta.label}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onInspectMission(activeLaunch)}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 rounded bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 font-label font-semibold text-sm tracking-[0.14em] uppercase transition-colors"
          >
            <Eye className="w-4 h-4" />
            <span>Mission Dossier</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleTrack(activeLaunch)}
            className={`inline-flex items-center gap-2 min-h-[42px] px-4 py-2.5 rounded border font-label font-semibold text-sm tracking-[0.14em] uppercase transition-colors ${
              tracked
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-white/90 dark:bg-slate-900/80 border-[var(--line-subtle)] text-slate-900 dark:text-[var(--ink-primary)] hover:border-sky-500/50'
            }`}
          >
            {tracked ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{tracked ? 'Tracked' : 'Track Mission'}</span>
          </button>

          <div className="inline-flex items-center gap-1 p-1 rounded border border-[var(--line-subtle)] bg-white/90 dark:bg-slate-950/80">
            <button
              type="button"
              onClick={() => {
                playCue('ui-click');
                rotateToIndex(activeIndex - 1);
              }}
              aria-label="Previous Launch"
              className="w-9 h-9 rounded grid place-items-center text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono-tech text-xs px-2 text-[var(--ink-secondary)]">
              {String(activeIndex + 1).padStart(2, '0')} /{' '}
              {String(heroLaunches.length).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => {
                playCue('ui-click');
                rotateToIndex(activeIndex + 1);
              }}
              aria-label="Next Launch"
              className="w-9 h-9 rounded grid place-items-center text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={viewportRef}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const s = animStateRef.current;
          s.isDragging = true;
          s.dragMoved = false;
          s.dragStartX = e.clientX;
          s.dragLastX = e.clientX;
          requestRedraw();
        }}
        onWheel={(e) => {
          const useH = Math.abs(e.deltaX) > Math.abs(e.deltaY);
          if (useH || e.shiftKey) {
            e.preventDefault();
            const delta = useH ? e.deltaX : e.deltaY;
            const s = animStateRef.current;
            const minAngle = -Math.max(0, heroLaunches.length - 1) * RING_STEP_RAD;
            s.targetAngle = Math.max(minAngle, Math.min(0, s.targetAngle - delta * 0.0015));
            requestRedraw();
            window.setTimeout(() => {
              rotateToIndex(Math.round(-animStateRef.current.targetAngle / RING_STEP_RAD));
            }, 150);
          }
        }}
        className="relative z-10 w-full h-[380px] sm:h-[420px] mt-auto cursor-grab active:cursor-grabbing select-none touch-pan-y"
      >
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block pointer-events-none" />

        <div className="absolute inset-0 pointer-events-none">
          {heroLaunches.map((launch, idx) => {
            const isCenter = idx === activeIndex;
            const orbit = launch.mission?.orbit?.abbrev || 'ORBIT TBD';
            const prob =
              typeof launch.probability === 'number' && launch.probability >= 0
                ? `${launch.probability}% GO`
                : 'TBD';
            const inc = `${getEstimatedInclinationDeg(launch).toFixed(1)}°`;
            const leoCap = launch.rocket?.configuration?.leo_capacity;
            const capStr =
              typeof leoCap === 'number' && leoCap > 0
                ? `${(leoCap / 1000).toFixed(1)} t LEO`
                : 'N/A';

            return (
              <div
                key={`${launch.id}-${idx}`}
                ref={(el) => {
                  slotRefs.current[idx] = el;
                }}
                className="absolute left-0 top-0 w-[164px] md:w-[210px] pointer-events-auto will-change-transform"
              >
                {isCenter && (
                  <>
                    <div className="hidden md:block absolute -top-5 -left-16 bg-white/95 dark:bg-slate-950/95 border border-[var(--line-subtle)] rounded px-2.5 py-1 pointer-events-none shadow-sm">
                      <span className="block text-[10px] font-label tracking-[0.16em] uppercase text-[var(--ink-muted)]">
                        Regime
                      </span>
                      <span className="font-mono-tech text-xs text-sky-600 dark:text-sky-300">
                        {orbit}
                      </span>
                    </div>
                    <div className="hidden md:block absolute -top-5 -right-16 bg-white/95 dark:bg-slate-950/95 border border-[var(--line-subtle)] rounded px-2.5 py-1 pointer-events-none shadow-sm">
                      <span className="block text-[10px] font-label tracking-[0.16em] uppercase text-[var(--ink-muted)]">
                        Weather
                      </span>
                      <span className="font-mono-tech text-xs text-emerald-700 dark:text-emerald-300">
                        {prob}
                      </span>
                    </div>
                    <div className="hidden md:block absolute bottom-10 -left-20 bg-white/95 dark:bg-slate-950/95 border border-[var(--line-subtle)] rounded px-2.5 py-1 pointer-events-none shadow-sm">
                      <span className="block text-[10px] font-label tracking-[0.16em] uppercase text-[var(--ink-muted)]">
                        Vehicle Cap
                      </span>
                      <span className="font-mono-tech text-xs text-slate-800 dark:text-slate-200">
                        {capStr}
                      </span>
                    </div>
                    <div className="hidden md:block absolute bottom-10 -right-16 bg-white/95 dark:bg-slate-950/95 border border-[var(--line-subtle)] rounded px-2.5 py-1 pointer-events-none shadow-sm">
                      <span className="block text-[10px] font-label tracking-[0.16em] uppercase text-[var(--ink-muted)]">
                        Est. Incl.
                      </span>
                      <span className="font-mono-tech text-xs text-slate-800 dark:text-slate-200">
                        {inc}
                      </span>
                    </div>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (animStateRef.current.dragMoved) return;
                    if (idx === activeIndex) {
                      onInspectMission(launch);
                    } else {
                      playCue('ui-click');
                      rotateToIndex(idx);
                    }
                  }}
                  className={`w-full text-left rounded-lg p-2 mc-brushed-metal transition-transform duration-200 hover:-translate-y-1 ${
                    isCenter
                      ? 'border-sky-500/60 shadow-[0_0_24px_rgba(2,132,199,0.16)]'
                      : 'opacity-90'
                  }`}
                >
                  <div className="w-full aspect-[4/3] rounded overflow-hidden bg-slate-200 dark:bg-slate-900">
                    <img
                      src={resolveLaunchImage(launch)}
                      alt={getMissionTitle(launch)}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = SVG_ROCKET_FALLBACK;
                      }}
                      className="w-full h-full object-cover block"
                    />
                  </div>
                  <div className="pt-2 px-0.5 flex items-baseline justify-between gap-2">
                    <span className="font-display font-semibold text-sm uppercase tracking-wide text-slate-900 dark:text-slate-100 truncate">
                      {getRocketShortName(launch)}
                    </span>
                    <span className="font-label text-[11px] tracking-[0.14em] uppercase text-[var(--ink-muted)] shrink-0">
                      {launch.launch_service_provider?.abbrev || 'ORBIT'}
                    </span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-3 py-1 rounded border border-[var(--line-subtle)] bg-white/92 dark:bg-slate-950/90 text-[11px] font-label tracking-[0.18em] uppercase text-[var(--ink-secondary)] whitespace-nowrap pointer-events-none">
          <Crosshair className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span>Drag Arc · Shift+Scroll · Arrow Keys</span>
        </div>
      </div>
    </section>
  );
};
