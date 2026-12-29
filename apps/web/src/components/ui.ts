// Class names shared by the forms and tables.

export const input =
  'w-full rounded-md border border-line-strong bg-surface px-3 py-1.5 text-sm ' +
  'focus:border-focus focus:ring-1 focus:ring-focus focus:outline-none ' +
  'aria-invalid:border-danger';

export const buttonPrimary =
  'rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-on-primary ' +
  'hover:bg-primary-hover disabled:opacity-50';

export const buttonSecondary =
  'rounded-md border border-line-strong bg-surface px-3 py-1.5 text-sm ' +
  'font-medium text-ink-soft hover:bg-canvas disabled:opacity-50';

export const buttonDanger =
  'rounded-md bg-red-700 px-3 py-1.5 text-sm font-medium text-white ' +
  'hover:bg-red-600 disabled:opacity-50';

export const linkButton = 'text-sm text-link hover:underline';

export const card = 'rounded-lg border border-line bg-surface';

export const tableHead =
  'border-b border-line px-2.5 py-2 text-left text-xs font-medium ' +
  'tracking-wide text-ink-faint uppercase';

export const tableCell = 'border-b border-line-soft px-2.5 py-2 text-sm';

export const numericCell = `${tableCell} text-right tabular-nums`;

export const numericHead = `${tableHead} text-right`;
