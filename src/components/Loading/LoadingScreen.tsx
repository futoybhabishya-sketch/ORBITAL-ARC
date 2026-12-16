import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, SkipForward } from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';

export interface LoaderMilestoneState {
  fontsReady: boolean;
  assetsReady: boolean;
  launchesReady: boolean;
  newsReady: boolean;
  launchesMode?: 'live' | 'cached' | 'fallback';
  newsMode?: 'live' | 'cached' | 'fallback';
  errorMessage?: string | null;
}

interface LoadingScreenProps {
  visible: boolean;
  isExiting: boolean;
  milestones: LoaderMilestoneState;
  timedOutWaiting: boolean;
  onSkip: () => void;
  onRetrySync: () => void;
  onStageReadyComplete: () => void;
}

type BootStage = 1 | 2 | 3 | 4;

const STAGE_COPY: Record<BootStage, { code: string; headline: string; detail: string }> = {
  1: {
    code: 'STAGE 01 · SYSTEM INITIALIZATION',
    headline: 'INITIALIZING ORBITAL SYSTEMS...',
    detail: 'Calibrating mission-control typography, HUD coordinate frame, and audio bus.',
  },
  2: {
    code: 'STAGE 02 · EARTH NETWORK',
    headline: 'ESTABLISHING SATELLITE NETWORK...',
    detail: 'Preparing planetary trajectory arcs and orbital ephemeris viewport.',
  },
  3: {
    code: 'STAGE 03 · DATA SYNCHRONIZATION',
    headline: 'SYNCHRONIZING MISSION DATABASE...',
    detail: 'Loading upcoming orbital manifests, launch pads, and aerospace dispatches.',
  },
  4: {
    code: 'STAGE 04 · SYSTEM READY',
    headline: 'ALL SYSTEMS OPERATIONAL.',
    detail: 'Entering ORBITAL ARC launch intelligence command environment.',
  },
};

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  visible,
  isExiting,
  milestones,
  timedOutWaiting,
  onSkip,
  onRetrySync,
  onStageReadyComplete,
}) => {
  const { settings, runtimeStatus, playCue } = useMissionAudio();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedCallbackSentRef = useRef(false);
  const lastAudioStageRef = useRef<BootStage | 0>(0);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  // Track real elapsed minimum display gate so stages 1 -> 2 -> 3 stay legible without fake progress tricks
  const [stageGate, setStageGate] = useState<1 | 2 | 3>(prefersReducedMotion ? 3 : 1);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!visible || prefersReducedMotion) {
      setStageGate(3);
      return;
    }
    const t1 = window.setTimeout(() => setStageGate(2), 450);
    const t2 = window.setTimeout(() => setStageGate(3), 980);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [visible, prefersReducedMotion]);

  // Prevent background scrolling while active
  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible]);

  // Compute genuine measured completion percentage from actual app milestones (25% per real subsystem)
  const completedCount =
    (milestones.fontsReady ? 1 : 0) +
    (milestones.assetsReady ? 1 : 0) +
    (milestones.launchesReady ? 1 : 0) +
    (milestones.newsReady ? 1 : 0);

  const allEssentialReady =
    (milestones.fontsReady &&
      milestones.assetsReady &&
      milestones.launchesReady &&
      milestones.newsReady) ||
    timedOutWaiting;

  const measuredPercent = allEssentialReady ? 100 : completedCount * 25;

  const currentStage: BootStage = useMemo(() => {
    if (allEssentialReady && stageGate === 3) return 4;
    if (stageGate >= 3 || milestones.assetsReady) return 3;
    if (stageGate >= 2 || milestones.fontsReady) return 2;
    return 1;
  }, [allEssentialReady, stageGate, milestones.assetsReady, milestones.fontsReady]);

  // Trigger subtle audio cues ONLY when user has already enabled + unlocked sound (zero autoplay)
  useEffect(() => {
    if (!visible || isExiting) return;
    if (!settings.enabled || settings.muted || runtimeStatus !== 'ready') return;
    if (currentStage <= lastAudioStageRef.current) return;
    lastAudioStageRef.current = currentStage;

    if (currentStage === 2) playCue('orbital-toggle');
    else if (currentStage === 3) playCue('section-switch');
    else if (currentStage === 4) playCue('data-refresh');
  }, [visible, isExiting, currentStage, settings.enabled, settings.muted, runtimeStatus, playCue]);

  // Notify parent when Stage 4 settles briefly so smooth exit transition begins
  useEffect(() => {
    if (!visible || currentStage !== 4 || completedCallbackSentRef.current) return;
    const delayMs = prefersReducedMotion ? 180 : 520;
    const timer = window.setTimeout(() => {
      if (!completedCallbackSentRef.current) {
        completedCallbackSentRef.current = true;
        onStageReadyComplete();
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [visible, currentStage, prefersReducedMotion, onStageReadyComplete]);

  // Lightweight 2D Canvas: deep-space starfield, glowing atmospheric Earth, orbital rings & moving satellites
  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars = Array.from({ length: 130 }, (_, i) => ({
      x: ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1,
      y: ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1,
      r: 0.55 + (i % 3) * 0.45,
      alpha: 0.25 + ((i * 17) % 65) / 100,
      speed: 0.004 + (i % 5) * 0.002,
    }));

    const satellites = [
      { rxMul: 1.52, ryMul: 0.44, tilt: -0.32, speed: 0.65, phase: 0.4, color: '#38bdf8' },
      { rxMul: 1.78, ryMul: 0.52, tilt: 0.42, speed: -0.45, phase: 2.3, color: '#7dd3fc' },
      { rxMul: 2.02, ryMul: 0.36, tilt: 0.08, speed: 0.35, phase: 4.1, color: '#34d399' },
    ];

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    const startTime = performance.now();

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawFrame = (now: number) => {
      const elapsedSec = prefersReducedMotion ? 0 : (now - startTime) / 1000;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Deep space radial vignette
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        10,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      bgGrad.addColorStop(0, '#071428');
      bgGrad.addColorStop(0.45, '#040914');
      bgGrad.addColorStop(1, '#02040a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Starfield drift
      for (const s of stars) {
        const sx = ((s.x + elapsedSec * s.speed * 0.14) % 1) * width;
        const sy = s.y * height;
        const twinkle = prefersReducedMotion
          ? s.alpha
          : s.alpha * (0.72 + 0.28 * Math.sin(elapsedSec * 1.4 + s.x * 18));
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(219, 238, 255, ${twinkle.toFixed(3)})`;
        ctx.fill();
      }

      // Central atmospheric Earth + orbital tracks
      const cx = width * 0.5;
      const cy = height * 0.46;
      const earthR = Math.min(width, height) * (width < 640 ? 0.175 : 0.155);
      const earthReveal = currentStage >= 2 ? 1 : 0.35;

      // Outer atmospheric blue halo
      const haloGrad = ctx.createRadialGradient(cx, cy, earthR * 0.85, cx, cy, earthR * 1.75);
      haloGrad.addColorStop(0, `rgba(56, 189, 248, ${(0.34 * earthReveal).toFixed(3)})`);
      haloGrad.addColorStop(0.45, `rgba(14, 116, 204, ${(0.14 * earthReveal).toFixed(3)})`);
      haloGrad.addColorStop(1, 'rgba(2, 6, 16, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, earthR * 1.75, 0, Math.PI * 2);
      ctx.fill();

      // Earth body (day/night directional terminator)
      ctx.save();
      ctx.globalAlpha = earthReveal;
      ctx.beginPath();
      ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
      ctx.clip();

      const bodyGrad = ctx.createRadialGradient(
        cx - earthR * 0.36,
        cy - earthR * 0.32,
        earthR * 0.12,
        cx + earthR * 0.2,
        cy + earthR * 0.2,
        earthR * 1.25
      );
      bodyGrad.addColorStop(0, '#38bdf8');
      bodyGrad.addColorStop(0.32, '#0b5cad');
      bodyGrad.addColorStop(0.7, '#062044');
      bodyGrad.addColorStop(1, '#020712');
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(cx - earthR, cy - earthR, earthR * 2, earthR * 2);

      // Subtle latitude/longitude geodesic lines on Earth globe
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
      ctx.lineWidth = 1;
      for (let lat = -2; lat <= 2; lat++) {
        const yOff = (lat / 3) * earthR * 0.72;
        const rx = Math.sqrt(Math.max(0, earthR * earthR - yOff * yOff));
        ctx.beginPath();
        ctx.ellipse(cx, cy + yOff, rx, rx * 0.18, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Subtle drifting specular cloud/continent highlights
      const lonShift = ((elapsedSec * 14) % (earthR * 2)) - earthR;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.12)';
      ctx.beginPath();
      ctx.ellipse(cx + lonShift * 0.45, cy - earthR * 0.18, earthR * 0.38, earthR * 0.16, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx - lonShift * 0.3, cy + earthR * 0.24, earthR * 0.3, earthR * 0.13, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Atmospheric rim highlight
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, earthR - 0.5, -Math.PI * 0.85, Math.PI * 0.15);
      ctx.stroke();
      ctx.restore();

      // Rotating orbital rings & satellite silhouettes (Stage 2+)
      if (currentStage >= 2) {
        satellites.forEach((sat, idx) => {
          const rx = earthR * sat.rxMul;
          const ry = earthR * sat.ryMul;
          const tilt = sat.tilt + (prefersReducedMotion ? 0 : Math.sin(elapsedSec * 0.18 + idx) * 0.03);

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(tilt);

          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.strokeStyle = idx === 2 ? 'rgba(52, 211, 153, 0.22)' : 'rgba(56, 189, 248, 0.26)';
          ctx.lineWidth = 1;
          ctx.setLineDash(idx === 1 ? [4, 6] : []);
          ctx.stroke();
          ctx.setLineDash([]);

          // Satellite position along ellipse
          const angle = sat.phase + elapsedSec * sat.speed;
          const sx = Math.cos(angle) * rx;
          const sy = Math.sin(angle) * ry;

          // Subtle glow + tiny solar-wing satellite silhouette
          const satGlow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 10);
          satGlow.addColorStop(0, 'rgba(125, 211, 252, 0.75)');
          satGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = satGlow;
          ctx.beginPath();
          ctx.arc(sx, sy, 10, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(angle + Math.PI / 2);
          ctx.fillStyle = sat.color;
          // Solar panels
          ctx.fillRect(-7, -1.5, 4.5, 3);
          ctx.fillRect(2.5, -1.5, 4.5, 3);
          // Satellite bus
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-1.8, -2.2, 3.6, 4.4);
          ctx.restore();

          ctx.restore();
        });
      }

      ctx.restore();

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    if (prefersReducedMotion) {
      drawFrame(startTime);
    } else {
      rafId = requestAnimationFrame(drawFrame);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [visible, currentStage, prefersReducedMotion]);

  if (!visible) return null;

  const stageInfo = STAGE_COPY[currentStage];
  const hasFallbackNotice =
    milestones.launchesMode === 'fallback' ||
    milestones.newsMode === 'fallback' ||
    Boolean(milestones.errorMessage) ||
    timedOutWaiting;

  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - measuredPercent / 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ORBITAL ARC System Initialization"
      className={`fixed inset-0 z-[120] overflow-hidden select-none text-slate-100 bg-[#02040a] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Background Canvas: Starfield, Earth & Orbital Rings */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full block transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isExiting ? 'scale-[1.16] translate-y-6' : 'scale-100 translate-y-0'
        }`}
      />

      {/* Fine Technical HUD Grid & Subtle Vignette */}
      <div className="absolute inset-0 mc-grid-bg opacity-35 pointer-events-none" aria-hidden="true" />
      <div
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-[#02040a]/75 via-transparent to-[#02040a]/90"
        aria-hidden="true"
      />

      {/* HUD Framing Corner Brackets */}
      <div className="pointer-events-none absolute inset-4 sm:inset-7" aria-hidden="true">
        <div className="absolute top-0 left-0 w-6 h-6 border-t border-l border-sky-400/45" />
        <div className="absolute top-0 right-0 w-6 h-6 border-t border-r border-sky-400/45" />
        <div className="absolute bottom-0 left-0 w-6 h-6 border-b border-l border-sky-400/45" />
        <div className="absolute bottom-0 right-0 w-6 h-6 border-b border-r border-sky-400/45" />
      </div>

      {/* Main Centered HUD Layout */}
      <div className="relative z-10 h-full flex flex-col justify-between px-6 py-7 sm:px-10 sm:py-9 max-w-[1180px] mx-auto">
        {/* Top Row: Brand Identity + Skip Intro */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col">
            <span className="font-display font-bold text-2xl sm:text-3xl tracking-[0.16em] uppercase text-white">
              ORBITAL ARC
            </span>
            <span className="font-mono-tech text-[11px] tracking-[0.18em] uppercase text-sky-300/85">
              Space Mission Control &amp; Launch Intelligence
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (settings.enabled && !settings.muted) {
                playCue('ui-click', true);
              }
              onSkip();
            }}
            aria-label="Skip Intro and open ORBITAL ARC"
            className="min-h-[40px] px-4 py-2 rounded border border-sky-400/35 bg-[#060c18]/85 hover:bg-sky-500/20 hover:border-sky-300 text-xs font-label font-semibold tracking-[0.16em] uppercase text-sky-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <span>SKIP INTRO</span>
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center Spacer so Earth remains unobstructed focal anchor */}
        <div className="flex-1 flex items-center justify-center pointer-events-none">
          <div className="relative flex items-center justify-center">
            <svg
              width="116"
              height="116"
              viewBox="0 0 116 116"
              aria-hidden="true"
              className={`transition-opacity duration-500 ${
                currentStage === 4 ? 'opacity-95' : 'opacity-85'
              }`}
            >
              <circle
                cx="58"
                cy="58"
                r={ringRadius}
                fill="rgba(3, 8, 18, 0.32)"
                stroke="rgba(56, 189, 248, 0.22)"
                strokeWidth="2.5"
              />
              <circle
                cx="58"
                cy="58"
                r={ringRadius}
                fill="none"
                stroke={currentStage === 4 ? '#34d399' : '#38bdf8'}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 58 58)"
                style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.16, 1, 0.3, 1), stroke 220ms ease' }}
              />
              {!allEssentialReady && !prefersReducedMotion && (
                <circle
                  cx="58"
                  cy="58"
                  r={ringRadius + 9}
                  fill="none"
                  stroke="rgba(125, 211, 252, 0.45)"
                  strokeWidth="1.2"
                  strokeDasharray="18 74"
                  className="origin-center animate-[spin_2.8s_linear_infinite]"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              {currentStage === 4 ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-400 mb-0.5" />
              ) : (
                <span className="font-mono-tech text-lg font-semibold tabular-nums text-white">
                  {measuredPercent}%
                </span>
              )}
              <span className="font-mono-tech text-[9px] tracking-[0.18em] uppercase text-sky-300">
                {currentStage === 4 ? 'READY' : `${completedCount}/4 SYNC`}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Telemetry Status Console */}
        <div className="space-y-4">
          <div className="rounded-lg border border-sky-400/25 bg-[#050b16]/90 px-5 py-4 sm:px-6 sm:py-5 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
              <span className="font-mono-tech text-[11px] tracking-[0.18em] uppercase text-sky-300">
                {stageInfo.code}
              </span>
              <span className="font-mono-tech text-[11px] tabular-nums text-slate-300">
                Subsystems Verified: {completedCount} / 4
              </span>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-[0.08em] uppercase text-white">
                {stageInfo.headline}
              </h2>
              <span className="text-xs text-slate-300">{stageInfo.detail}</span>
            </div>

            {/* Measured Progress Bar + Honest Indeterminate Scanner while network awaits */}
            <div className="mt-3.5 relative h-1.5 w-full rounded-full bg-slate-900 overflow-hidden border border-sky-400/20">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  currentStage === 4 ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
                style={{ width: `${measuredPercent}%` }}
              />
              {!allEssentialReady && !prefersReducedMotion && (
                <div className="absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-sky-200/75 to-transparent animate-[pulse_1.6s_ease-in-out_infinite]" />
              )}
            </div>

            {/* Real Subsystem Verification Matrix */}
            <div className="mt-3.5 grid grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] font-mono-tech">
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-sky-400/15 bg-slate-950/70">
                <span className="text-slate-400">CORE UI</span>
                <span className={milestones.fontsReady ? 'text-emerald-300' : 'text-sky-300'}>
                  {milestones.fontsReady ? 'READY' : 'LOADING'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-sky-400/15 bg-slate-950/70">
                <span className="text-slate-400">VISUAL ASSETS</span>
                <span className={milestones.assetsReady ? 'text-emerald-300' : 'text-sky-300'}>
                  {milestones.assetsReady ? 'READY' : 'CHECKING'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-sky-400/15 bg-slate-950/70">
                <span className="text-slate-400">LAUNCH API</span>
                <span
                  className={
                    !milestones.launchesReady
                      ? 'text-sky-300'
                      : milestones.launchesMode === 'fallback'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }
                >
                  {!milestones.launchesReady
                    ? 'SYNCING'
                    : milestones.launchesMode === 'fallback'
                    ? 'FALLBACK'
                    : 'SYNCED'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-sky-400/15 bg-slate-950/70">
                <span className="text-slate-400">NEWS WIRE</span>
                <span
                  className={
                    !milestones.newsReady
                      ? 'text-sky-300'
                      : milestones.newsMode === 'fallback'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }
                >
                  {!milestones.newsReady
                    ? 'SYNCING'
                    : milestones.newsMode === 'fallback'
                    ? 'BACKUP'
                    : 'SYNCED'}
                </span>
              </div>
            </div>

            {/* Graceful Fallback / Recoverable Error Notice */}
            {hasFallbackNotice && (
              <div className="mt-3 pt-3 border-t border-amber-400/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {milestones.errorMessage ||
                      (timedOutWaiting
                        ? 'External aerospace APIs took longer than expected — continuing with resilient telemetry fallback.'
                        : 'External feed unavailable — verified backup orbital records active.')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-label font-semibold uppercase tracking-wider text-amber-200 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry Sync</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
