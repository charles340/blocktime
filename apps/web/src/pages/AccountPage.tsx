import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { errorMessage } from '../api/errors';
import { Field } from '../components/Field';
import { ImportFlights } from '../components/ImportFlights';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import { buttonDanger, buttonSecondary, card, input } from '../components/ui';
import { useRules } from '../rules';

const CONFIRM_WORD = 'delete';

export function AccountPage() {
  const { rules } = useRules();
  const session = api.useQuery('get', '/api/session');
  const [typed, setTyped] = useState('');
  const remove = api.useMutation('delete', '/api/account', {
    // A full reload drops everything cached for the account that is gone.
    onSuccess: () => window.location.assign('/'),
  });

  const user = session.data?.user;
  // With no sign-in options there is one local logbook and no account.
  const local = session.data?.providers.length === 0;
  const confirmed = typed.trim().toLowerCase() === CONFIRM_WORD;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (confirmed) remove.mutate({});
  }

  return (
    <>
      <PageHeading title={local ? 'Data' : 'Account'} />
      <div className="grid max-w-2xl gap-6">
        {user && !local && (
          <section className={`${card} flex items-center gap-3 p-4`}>
            {user.avatarUrl && (
              <img
                src={user.avatarUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="size-10 rounded-full"
              />
            )}
            <p className="font-medium">{user.name}</p>
          </section>
        )}

        <section className={`${card} p-4`}>
          <h2 className="mb-1 font-semibold">Download your flights</h2>
          <p className="mb-3 text-sm text-ink-muted">
            Every flight in one CSV file, with times in the{' '}
            {rules === 'easa' ? 'EASA' : 'FAA'} format.
          </p>
          <a
            href={`/api/export/flights.csv?rules=${rules}`}
            download
            className={buttonSecondary}
          >
            Download CSV
          </a>
        </section>

        <ImportFlights />

        <section className={`${card} border-danger-line p-4`}>
          <h2 className="mb-1 font-semibold">
            {local ? 'Delete all data' : 'Delete account'}
          </h2>
          <p className="mb-3 text-sm text-ink-muted">
            {local
              ? 'Removes every aircraft and flight from this logbook. '
              : 'Removes your account with every aircraft and flight in it. Signing in again later starts an empty logbook. '}
            This cannot be undone, so download the CSV first if you want a copy.
          </p>
          <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
            <div className="w-56">
              <Field label={`Type ${CONFIRM_WORD} to confirm`}>
                {(control) => (
                  <input
                    {...control}
                    className={input}
                    autoComplete="off"
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                  />
                )}
              </Field>
            </div>
            <button
              type="submit"
              className={buttonDanger}
              disabled={!confirmed || remove.isPending}
            >
              {local ? 'Delete all data' : 'Delete account'}
            </button>
          </form>
          {remove.isError && (
            <div className="mt-3">
              <Notice tone="error">{errorMessage(remove.error)}</Notice>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
