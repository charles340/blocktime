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
          ? 'rounded-md border border-danger-line bg-danger-surface px-3 py-2 text-sm text-danger-ink'
          : 'rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink-muted'
      }
    >
      {children}
    </p>
  );
}
