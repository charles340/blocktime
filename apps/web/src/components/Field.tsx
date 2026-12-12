import { useId, type ReactNode } from 'react';

type Props = {
  label: string;
  error?: string;
  hint?: string;
  /** Gets the id and the error wiring for the control it renders. */
  children: (control: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
};

export function Field({ label, error, hint, children }: Props) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error !== undefined,
        'aria-describedby': note ? noteId : undefined,
      })}
      {note && (
        <p
          id={noteId}
          className={
            error ? 'mt-1 text-xs text-red-700' : 'mt-1 text-xs text-slate-500'
          }
        >
          {note}
        </p>
      )}
    </div>
  );
}
