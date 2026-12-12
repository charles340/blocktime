import type { ReactNode } from 'react';

type Props = {
  tone?: 'error' | 'info';
  children: ReactNode;
};

export function Notice({ tone = 'info', children }: Props) {
  return (
    <p
      role={tone === 'error' ? 'alert' : undefined}
      className={
        tone === 'error'
          ? 'rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800'
          : 'rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600'
      }
    >
      {children}
    </p>
  );
}
