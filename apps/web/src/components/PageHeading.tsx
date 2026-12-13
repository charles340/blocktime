import type { ReactNode } from 'react';
import { usePageTitle } from '../pageTitle';

type Props = {
  title: string;
  /** Buttons or links shown on the right of the title. */
  children?: ReactNode;
};

export function PageHeading({ title, children }: Props) {
  usePageTitle(title);

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </div>
  );
}
