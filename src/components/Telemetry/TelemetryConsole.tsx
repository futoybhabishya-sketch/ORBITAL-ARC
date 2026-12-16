import React, { useMemo, useState } from 'react';
import { AlertTriangle, Gauge, Sliders } from 'lucide-react';
import { generateSimulatedAscentProfile } from '../../data/fallbackData';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import { LaunchItem } from '../../types/space';
import { getMissionTitle, getRocketShortName } from '../../utils/formatters';

interface TelemetryConsoleProps {
  selectedLaunch: LaunchItem | null;
  theme: 'dark' | 'light';
}

export const TelemetryConsole: React.FC<TelemetryConsoleProps> = ({ selectedLaunch, theme }) => {
  const { playCue } = useMissionAudio();
  const orbitAbbrev = selectedLaunch?.mission?.orbit?.abbrev || 'LEO';
  const profile = useMemo(() => generateSimulatedAscentProfile(orbitAbbrev), [orbitAbbrev]);

  const [scrubberIndex, setScrubberIndex] = useState(11);
  const [irisPct, setIrisPct] = useState(74);
  const [activeMetric, setActiveMetric] = useState<
    'altitudeKm' | 'velocityKmS' | 'dynamicPressureKpa'
  >('altitudeKm');

  const currentPoint = profile[scrubberIndex] || profile[0];
  const progressPct = Math.round((scrubberIndex / Math.max(1, profile.length - 1)) * 100);
  const isLight = theme === 'light';

  const W = 640;
  const H = 220;
  const PAD_X = 44;
  const PAD_Y = 22;

  const maxVal = useMemo(() => {
    return Math.max(...profile.map((p) => p[activeMetric]), 1);
  }, [profile, activeMetric]);

  const pointsAttr = useMemo(() => {
    return profile
      .map((p, idx) => {
        const x = PAD_X + (idx / Math.max(1, profile.length - 1)) * (W - PAD_X * 2);
        const y = H - PAD_Y - (p[activeMetric] / maxVal) * (H - PAD_Y * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [profile, activeMetric, maxVal]);

  const activeX = PAD_X + (scrubberIndex / Math.max(1, profile.length - 1)) * (W - PAD_X * 2);
  const activeY = H - PAD_Y - (currentPoint[activeMetric] / maxVal) * (H - PAD_Y * 2);

  const metricLabel =
    activeMetric === 'altitudeKm'
      ? 'Altitude (km)'
      : activeMetric === 'velocityKmS'
      ? 'Velocity (km/s)'
      : 'Dynamic Pressure Max-Q (kPa)';

  const bladeAngleOffset = ((100 - irisPct) / 100) * 34;
  const fStop = (1.4 + ((100 - irisPct) / 100) * 14).toFixed(1);

  return (
    <section id="telemetry" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="block font-label text-xs tracking-[0.22em] uppercase text-sky-600 dark:text-sky-400 mb-1.5">
            Ascent Simulation &amp; Optical Calibration
          </span>
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-slate-900 dark:text-white">
            Telemetry &amp; Pad Readiness
          </h2>
        </div>

        <div className="inline-flex items-center gap-2 rounded border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            SIMULATED TELEMETRY PROFILE — Demonstration ascent model only (live rocket telemetry
            stream not broadcast)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-stretch">
        <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs tracking-[0.18em] uppercase text-[var(--ink-secondary)]">
              Pad Optical Aperture
            </span>
            <span className="font-mono-tech text-xs text-sky-600 dark:text-sky-300">
              f/{fStop} · {irisPct}%
            </span>
          </div>

          <div className="w-full max-w-[260px] mx-auto aspect-square">
            <svg
              viewBox="0 0 400 400"
              role="img"
              aria-label="Nine-blade titanium optical telemetry aperture iris"
              className="w-full h-full overflow-visible"
            >
              <defs>
                <linearGradient id="adaptiveBladeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={isLight ? '#ffffff' : '#1e293b'} />
                  <stop offset="55%" stopColor={isLight ? '#e2e8f0' : '#0f172a'} />
                  <stop offset="100%" stopColor={isLight ? '#cbd5e1' : '#070d18'} />
                </linearGradient>
                <clipPath id="adaptiveIrisClip">
                  <circle cx="200" cy="200" r="154" />
                </clipPath>
              </defs>

              <circle
                cx="200"
                cy="200"
                r="186"
                fill={isLight ? '#eef4fa' : '#0b1322'}
                stroke={isLight ? 'rgba(15, 26, 40, 0.14)' : 'rgba(125, 211, 252, 0.2)'}
                strokeWidth="1.5"
              />
              <circle
                cx="200"
                cy="200"
                r="170"
                fill="none"
                stroke={isLight ? 'rgba(2, 132, 199, 0.22)' : 'rgba(56, 189, 248, 0.16)'}
                strokeWidth="1"
                strokeDasharray="3 7"
              />
              <circle cx="200" cy="200" r="154" fill={isLight ? '#dce8f5' : '#050911'} />
              <circle
                cx="200"
                cy="200"
                r="62"
                fill="none"
                stroke={isLight ? 'rgba(2, 132, 199, 0.35)' : 'rgba(56, 189, 248, 0.3)'}
                strokeWidth="1.2"
              />

              <g clipPath="url(#adaptiveIrisClip)">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <path
                    key={idx}
                    d="M 200 44 C 282 44, 344 102, 348 188 L 242 204 C 228 158, 208 130, 170 112 Z"
                    fill="url(#adaptiveBladeGrad)"
                    stroke={isLight ? 'rgba(15, 26, 40, 0.24)' : 'rgba(125, 211, 252, 0.28)'}
                    strokeWidth="1.4"
                    style={{
                      transformOrigin: '200px 200px',
                      transform: `rotate(${idx * 40}deg) translate(${bladeAngleOffset * 0.45}px, ${
                        bladeAngleOffset * 0.6
                      }px) rotate(${-bladeAngleOffset * 0.85}deg)`,
                      transition: 'transform 120ms ease-out',
                    }}
                  />
                ))}
              </g>

              <circle
                cx="200"
                cy="200"
                r="154"
                fill="none"
                stroke={isLight ? 'rgba(15, 26, 40, 0.22)' : 'rgba(125, 211, 252, 0.35)'}
                strokeWidth="2"
              />
            </svg>
          </div>

          <div className="space-y-2 pt-3 border-t border-[var(--line-subtle)]">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="irisRange"
                className="font-label uppercase tracking-wider text-[var(--ink-muted)]"
              >
                Calibrate Optical Iris
              </label>
              <span className="font-mono-tech text-emerald-700 dark:text-emerald-300">Nominal</span>
            </div>
            <input
              id="irisRange"
              type="range"
              min={15}
              max={95}
              value={irisPct}
              onChange={(e) => setIrisPct(Number(e.target.value))}
              onPointerUp={() => playCue('ui-click')}
              className="w-full accent-sky-600 dark:accent-sky-400 cursor-pointer"
            />
          </div>
        </div>

        <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-5 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-label text-xs tracking-[0.16em] uppercase text-[var(--ink-muted)] flex items-center gap-2">
                <Gauge className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>
                  Profile Target: {selectedLaunch ? getMissionTitle(selectedLaunch) : 'Standard Orbital'}{' '}
                  ({selectedLaunch ? getRocketShortName(selectedLaunch) : 'Two-Stage'} · {orbitAbbrev})
                </span>
              </span>
            </div>

            <div className="inline-flex rounded border border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-950/90 p-0.5">
              {(
                [
                  ['altitudeKm', 'Altitude'],
                  ['velocityKmS', 'Velocity'],
                  ['dynamicPressureKpa', 'Max-Q'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    playCue('ui-click');
                    setActiveMetric(key);
                  }}
                  className={`px-3 py-1 rounded text-xs font-label uppercase tracking-wider transition-colors ${
                    activeMetric === key
                      ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-950/70 p-3">
              <span className="block font-label text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                Mission Stage (Demo)
              </span>
              <span className="font-display font-semibold text-lg uppercase text-emerald-700 dark:text-emerald-300">
                {currentPoint.stage}
              </span>
            </div>
            <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-950/70 p-3">
              <span className="block font-label text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                Altitude (Demo)
              </span>
              <span className="font-mono-tech text-lg text-slate-900 dark:text-white">
                {currentPoint.altitudeKm.toFixed(1)} km
              </span>
            </div>
            <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-950/70 p-3">
              <span className="block font-label text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                Velocity (Demo)
              </span>
              <span className="font-mono-tech text-lg text-sky-600 dark:text-sky-300">
                {currentPoint.velocityKmS.toFixed(2)} km/s
              </span>
            </div>
            <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-950/70 p-3">
              <span className="block font-label text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                Flight Progress
              </span>
              <span className="font-mono-tech text-lg text-slate-800 dark:text-slate-200">
                {currentPoint.label} ({progressPct}%)
              </span>
            </div>
          </div>

          <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#050911] p-3">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-label uppercase tracking-wider text-[var(--ink-secondary)]">
                {metricLabel}
              </span>
              <span className="font-mono-tech text-[11px] text-amber-700 dark:text-amber-300">
                Simulated Ascent Curve · Downrange {currentPoint.downrangeKm} km
              </span>
            </div>

            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-[200px] cursor-crosshair select-none"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = (e.clientX - rect.left) / rect.width;
                const clamped = Math.max(0, Math.min(1, relX));
                setScrubberIndex(Math.round(clamped * (profile.length - 1)));
              }}
            >
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = H - PAD_Y - frac * (H - PAD_Y * 2);
                return (
                  <g key={frac}>
                    <line
                      x1={PAD_X}
                      y1={y}
                      x2={W - PAD_X}
                      y2={y}
                      stroke={isLight ? 'rgba(15, 26, 40, 0.1)' : 'rgba(125, 211, 252, 0.1)'}
                      strokeDasharray="3 4"
                    />
                    <text
                      x={6}
                      y={y + 4}
                      fill={isLight ? '#42546a' : '#667b94'}
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {(maxVal * frac).toFixed(activeMetric === 'velocityKmS' ? 1 : 0)}
                    </text>
                  </g>
                );
              })}

              <polygon
                points={`${PAD_X},${H - PAD_Y} ${pointsAttr} ${W - PAD_X},${H - PAD_Y}`}
                fill={isLight ? 'rgba(2, 132, 199, 0.14)' : 'rgba(56, 189, 248, 0.12)'}
              />

              <polyline
                fill="none"
                stroke={isLight ? '#0284c7' : '#38bdf8'}
                strokeWidth="2.5"
                strokeLinejoin="round"
                points={pointsAttr}
              />

              <line
                x1={activeX}
                y1={PAD_Y}
                x2={activeX}
                y2={H - PAD_Y}
                stroke={isLight ? 'rgba(5, 150, 105, 0.65)' : 'rgba(16, 185, 129, 0.55)'}
                strokeDasharray="3 3"
              />
              <circle
                cx={activeX}
                cy={activeY}
                r="5.5"
                fill={isLight ? '#059669' : '#10b981'}
                stroke={isLight ? '#ffffff' : '#050911'}
                strokeWidth="2"
              />
            </svg>

            <div className="flex items-center gap-3 pt-2 border-t border-[var(--line-subtle)]">
              <Sliders className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <input
                type="range"
                aria-label="Scrub simulated ascent timeline"
                min={0}
                max={profile.length - 1}
                value={scrubberIndex}
                onChange={(e) => setScrubberIndex(Number(e.target.value))}
                onPointerUp={() => playCue('ui-click')}
                className="w-full accent-emerald-600 dark:accent-emerald-400 cursor-pointer"
              />
              <span className="font-mono-tech text-xs text-[var(--ink-secondary)] shrink-0">
                {currentPoint.label}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
