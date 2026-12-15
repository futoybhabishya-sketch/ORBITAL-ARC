import React, { useEffect, useState } from 'react';
import { ExternalLink, FolderGit2, GitFork, Mail, Rocket, Star } from 'lucide-react';

interface CreatorRepo {
  id: number;
  name: string;
  description: string | null;
  htmlUrl: string;
  language: string | null;
  stars: number;
  forks: number;
  updatedAt: string;
}

const GITHUB_PROFILE_URL = 'https://github.com/futoybhabishya-sketch';

export const CreatorProfile: React.FC = () => {
  const [repos, setRepos] = useState<CreatorRepo[]>([]);
  const [isLoadingRepos, setIsLoadingRepos] = useState(true);
  const [repoError, setRepoError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/github/repos', {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = (await res.json()) as { repos?: CreatorRepo[] };
        if (Array.isArray(json.repos)) {
          setRepos(json.repos);
          setRepoError(!res.ok && json.repos.length === 0);
        } else {
          setRepoError(true);
        }
      })
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          setRepoError(true);
        }
      })
      .finally(() => {
        setIsLoadingRepos(false);
      });

    return () => controller.abort();
  }, []);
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

            <div className="pt-4 border-t border-[var(--line-subtle)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-xs tracking-[0.18em] uppercase text-[var(--ink-muted)]">
                  GitHub Repositories
                </span>
                <a
                  href={GITHUB_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-sky-600 dark:text-sky-300 hover:underline whitespace-nowrap shrink-0"
                >
                  <span>@futoybhabishya-sketch</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {isLoadingRepos ? (
                <div className="space-y-2">
                  <div className="h-14 rounded border border-[var(--line-subtle)] bg-slate-200/60 dark:bg-slate-900/50 animate-pulse" />
                </div>
              ) : repoError || repos.length === 0 ? (
                <div className="rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-900/70 p-3 text-xs text-[var(--ink-secondary)]">
                  <p>
                    {repoError
                      ? 'Unable to load public repository list right now.'
                      : 'No public repositories returned.'}
                  </p>
                  <a
                    href={GITHUB_PROFILE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 mt-1.5 font-label text-[11px] uppercase tracking-wider text-sky-600 dark:text-sky-300 hover:underline"
                  >
                    <FolderGit2 className="w-3.5 h-3.5" />
                    <span>View Profile on GitHub</span>
                  </a>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[240px] overflow-y-auto mc-scroll pr-1">
                  {repos.map((repo) => (
                    <a
                      key={repo.id}
                      href={repo.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-900/70 hover:border-sky-500/45 p-3 transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-display font-semibold text-base tracking-wide text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-300 truncate">
                          <FolderGit2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                          <span className="truncate">{repo.name}</span>
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-[var(--ink-muted)] group-hover:text-sky-500 shrink-0" />
                      </div>
                      {repo.description && (
                        <p className="text-xs text-[var(--ink-secondary)] mt-1 line-clamp-2 leading-relaxed">
                          {repo.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-mono-tech text-[var(--ink-muted)]">
                        {repo.language && <span>{repo.language}</span>}
                        {repo.language && <span aria-hidden="true">·</span>}
                        <span className="inline-flex items-center gap-1">
                          <Star className="w-3 h-3" />
                          {repo.stars}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <GitFork className="w-3 h-3" />
                          {repo.forks}
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              )}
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
