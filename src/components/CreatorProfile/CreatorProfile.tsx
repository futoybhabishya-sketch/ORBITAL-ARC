import React from 'react';
import { Mail, Rocket } from 'lucide-react';

const TECH_STACK = [
  'React 19',
  'TypeScript',
  'Tailwind CSS',
  'Three.js (WebGL)',
  'HTML5 Canvas',
  'Launch Library 2 API',
  'Spaceflight News API v4',
];

export const CreatorProfile: React.FC = () => {
  return (
    <>
      <section id="creator" className="space-y-6">
        <div>
          <span className="block font-label text-xs tracking-[0.22em] uppercase text-sky-600 dark:text-sky-400 mb-1.5">
            Developer &amp; Creator Identity
          </span>
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-slate-900 dark:text-white">
            About the Creator
          </h2>
        </div>

        <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-8 items-start">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-11 h-11 rounded border border-sky-500/35 bg-sky-500/10 grid place-items-center text-sky-600 dark:text-sky-300 shrink-0">
                <Rocket className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-wide text-slate-900 dark:text-white">
                  Bhabishya Champati
                </h3>
                <p className="font-label text-xs tracking-[0.16em] uppercase text-sky-600 dark:text-sky-300">
                  First-Year B.Tech Student · Aerospace Engineering
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              Bhabishya Champati is a first-year B.Tech student pursuing Aerospace Engineering, with
              a strong interest in space exploration, rocket technology, aerospace innovation, and
              the future of human spaceflight.
            </p>

            <div className="pt-2 border-t border-[var(--line-subtle)] space-y-2">
              <h4 className="font-label text-xs tracking-[0.18em] uppercase text-[var(--ink-muted)]">
                Project Vision
              </h4>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                ORBITAL ARC represents an effort to combine aerospace knowledge, modern web
                technologies, interactive data visualization, and space mission intelligence into
                one unified platform—making complex spaceflight information accessible through an
                interactive and visually engaging digital experience.
              </p>
            </div>

            <div className="pt-2">
              <a
                href="mailto:futoybhabishya@gmail.com"
                className="inline-flex items-center gap-2.5 min-h-[42px] px-5 py-2.5 rounded bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 font-label font-semibold text-xs tracking-[0.15em] uppercase transition-colors"
              >
                <Mail className="w-4 h-4" />
                <span>Contact: futoybhabishya@gmail.com</span>
              </a>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12]/80 p-5 space-y-5">
            <div>
              <span className="block font-label text-xs tracking-[0.18em] uppercase text-[var(--ink-muted)] mb-2">
                Core Aerospace Focus
              </span>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                Space exploration, aerospace technology, rocket science, satellite systems, and
                space mission development.
              </p>
            </div>

            <div className="pt-4 border-t border-[var(--line-subtle)]">
              <span className="block font-label text-xs tracking-[0.18em] uppercase text-[var(--ink-muted)] mb-2.5">
                Technologies Used in ORBITAL ARC
              </span>
              <div className="flex flex-wrap gap-2">
                {TECH_STACK.map((tech) => (
                  <span
                    key={tech}
                    className="px-2.5 py-1 rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-900/70 font-mono-tech text-[11px] text-slate-700 dark:text-slate-200"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--line-subtle)] bg-slate-100/80 dark:bg-[#050911] mt-16">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-7 py-10 pb-20 sm:pb-12 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Designed &amp; Developed by Bhabishya Champati
              </p>
              <p className="font-label text-xs tracking-[0.14em] uppercase text-sky-600 dark:text-sky-300">
                First-Year B.Tech | Aerospace Engineering
              </p>
              <p className="text-xs text-[var(--ink-muted)]">
                ORBITAL ARC — Exploring Beyond the Horizon
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-label uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
              <a href="#trajectory" className="hover:text-slate-900 dark:hover:text-white">
                Trajectory
              </a>
              <a href="#dashboard" className="hover:text-slate-900 dark:hover:text-white">
                Dashboard
              </a>
              <a href="#manifest" className="hover:text-slate-900 dark:hover:text-white">
                Manifest
              </a>
              <a href="#creator" className="hover:text-slate-900 dark:hover:text-white">
                Creator
              </a>
              <a
                href="mailto:futoybhabishya@gmail.com"
                className="text-sky-600 dark:text-sky-300 hover:underline"
              >
                Email
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
};
