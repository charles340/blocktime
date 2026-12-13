import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, type ApiError } from '../api/client';
import { errorMessage } from '../api/errors';
import { invalidateLogbook } from '../api/invalidate';
import { Field } from './Field';
import { Notice } from './Notice';
import { buttonSecondary, card, input } from './ui';

function count(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** Reads a file from Download CSV back into the logbook. */
export function ImportFlights() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const upload = api.useMutation('post', '/api/import/flights.csv', {
    onSuccess: () => invalidateLogbook(queryClient),
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    upload.mutate({
      body: await file.text(),
      headers: { 'content-type': 'text/csv' },
      // The body is the file as it is, not JSON.
      bodySerializer: (body) => body,
    });
  }

  const result = upload.data;
  const issues = (upload.error as ApiError | null)?.issues ?? [];

  return (
    <section className={`${card} p-4`}>
      <h2 className="mb-1 font-semibold">Import flights</h2>
      <p className="mb-3 text-sm text-slate-600">
        Reads a file made with Download CSV, from this logbook or another
        Blocktime installation, in either format. Flights already in the logbook
        are skipped, and registrations it does not know are added as aircraft.
        If any row has a problem, nothing is imported.
      </p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <div className="w-72">
          <Field label="CSV file">
            {(control) => (
              <input
                {...control}
                type="file"
                accept=".csv,text/csv"
                className={`${input} file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-medium`}
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  upload.reset();
                }}
              />
            )}
          </Field>
        </div>
        <button
          type="submit"
          className={buttonSecondary}
          disabled={!file || upload.isPending}
        >
          {upload.isPending ? 'Importing...' : 'Import'}
        </button>
      </form>

      {result && (
        <div className="mt-3">
          <Notice>
            Imported {count(result.imported, 'flight', 'flights')}.
            {result.skipped > 0 &&
              ` Skipped ${count(result.skipped, 'flight', 'flights')} already in the logbook.`}
            {result.aircraftAdded > 0 &&
              ` Added ${count(result.aircraftAdded, 'aircraft', 'aircraft')}.`}
          </Notice>
        </div>
      )}
      {upload.isError && (
        <div className="mt-3 space-y-2">
          <Notice tone="error">{errorMessage(upload.error)}</Notice>
          {issues.length > 0 && (
            <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-sm text-slate-700">
              {issues.map((issue) => (
                <li key={`${issue.path} ${issue.message}`}>
                  {issue.path}: {issue.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
