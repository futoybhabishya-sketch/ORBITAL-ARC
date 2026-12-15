import React from 'react';

export interface ToastMessage {
  id: string;
  tag: string;
  text: string;
}

interface ToastStackProps {
  toasts: ToastMessage[];
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[90] flex flex-col gap-2.5 max-w-sm pointer-events-none"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto rounded border border-sky-500/35 border-b-2 border-b-sky-500 bg-white dark:bg-[#09101d]/95 px-4 py-3 shadow-2xl flex items-center gap-3 text-sm text-slate-900 dark:text-slate-100"
        >
          <span className="font-label font-semibold text-xs tracking-[0.14em] uppercase text-sky-600 dark:text-sky-300 shrink-0">
            {t.tag}
          </span>
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
};
