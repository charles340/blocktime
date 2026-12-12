import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, type Aircraft, type AircraftInput } from '../api/client';
import { errorMessage, fieldErrors } from '../api/errors';
import { invalidateLogbook } from '../api/invalidate';
import { Field } from '../components/Field';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';
import {
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  card,
  input,
  linkButton,
  tableCell,
  tableHead,
} from '../components/ui';
import { CLASS_LABELS, CLASS_NAMES } from '../format';

const CLASSES = Object.keys(CLASS_LABELS) as Aircraft['class'][];

const EMPTY: AircraftInput = { registration: '', type: '', class: 'sep' };

type FormProps = {
  /** The aircraft being changed, or null to add one. */
  editing: Aircraft | null;
  onDone: () => void;
};

function AircraftForm({ editing, onDone }: FormProps) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<AircraftInput>(editing ?? EMPTY);

  const options = {
    onSuccess: async () => {
      await invalidateLogbook(queryClient);
      setValues(EMPTY);
      onDone();
    },
  };
  const create = api.useMutation('post', '/api/aircraft', options);
  const update = api.useMutation('put', '/api/aircraft/{id}', options);
  const active = editing ? update : create;
  const errors = fieldErrors(active.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (editing) {
      update.mutate({ params: { path: { id: editing.id } }, body: values });
    } else {
      create.mutate({ body: values });
    }
  }

  return (
    <form onSubmit={submit} className={`${card} space-y-4 p-4`} noValidate>
      <h2 className="font-medium">
        {editing ? `Edit ${editing.registration}` : 'Add an aircraft'}
      </h2>
      <Field label="Registration" error={errors.registration}>
        {(control) => (
          <input
            {...control}
            className={`${input} uppercase placeholder:normal-case`}
            value={values.registration}
            onChange={(e) =>
              setValues({ ...values, registration: e.target.value })
            }
            placeholder="9A-DAB or N123AB"
            autoComplete="off"
            required
          />
        )}
      </Field>
      <Field label="Type" error={errors.type} hint="ICAO designator or model">
        {(control) => (
          <input
            {...control}
            className={input}
            value={values.type}
            onChange={(e) => setValues({ ...values, type: e.target.value })}
            placeholder="C172"
            autoComplete="off"
            required
          />
        )}
      </Field>
      <Field label="Class" error={errors.class}>
        {(control) => (
          <select
            {...control}
            className={input}
            value={values.class}
            onChange={(e) =>
              setValues({
                ...values,
                class: e.target.value as Aircraft['class'],
              })
            }
          >
            {CLASSES.map((value) => (
              <option key={value} value={value}>
                {CLASS_LABELS[value]} ({CLASS_NAMES[value]})
              </option>
            ))}
          </select>
        )}
      </Field>
      {active.error && Object.keys(errors).length === 0 && (
        <Notice tone="error">{errorMessage(active.error)}</Notice>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          className={buttonPrimary}
          disabled={active.isPending}
        >
          {editing ? 'Save' : 'Add aircraft'}
        </button>
        {editing && (
          <button type="button" className={buttonSecondary} onClick={onDone}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export function AircraftPage() {
  const queryClient = useQueryClient();
  const list = api.useQuery('get', '/api/aircraft');
  const [editing, setEditing] = useState<Aircraft | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  const remove = api.useMutation('delete', '/api/aircraft/{id}', {
    onSuccess: () => invalidateLogbook(queryClient),
    onSettled: () => setConfirming(null),
  });

  return (
    <>
      <PageHeading title="Aircraft" />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-3">
          {remove.error && (
            <Notice tone="error">{errorMessage(remove.error)}</Notice>
          )}
          {list.isError ? (
            <Notice tone="error">{errorMessage(list.error)}</Notice>
          ) : list.isPending ? (
            <Notice>Loading aircraft...</Notice>
          ) : list.data.length === 0 ? (
            <Notice>
              No aircraft yet. Add the first one to start logging flights.
            </Notice>
          ) : (
            <div className={`${card} overflow-x-auto`}>
              <table className="w-full">
                <thead>
                  <tr>
                    <th className={tableHead}>Registration</th>
                    <th className={tableHead}>Type</th>
                    <th className={tableHead}>Class</th>
                    <th className={tableHead}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.map((aircraft) => (
                    <tr key={aircraft.id}>
                      <td className={`${tableCell} font-medium`}>
                        {aircraft.registration}
                      </td>
                      <td className={tableCell}>{aircraft.type}</td>
                      <td className={tableCell}>
                        <abbr
                          title={CLASS_NAMES[aircraft.class]}
                          className="no-underline"
                        >
                          {CLASS_LABELS[aircraft.class]}
                        </abbr>
                      </td>
                      <td className={`${tableCell} text-right`}>
                        {confirming === aircraft.id ? (
                          <span className="inline-flex items-center gap-2">
                            <span className="text-sm text-slate-600">
                              Delete {aircraft.registration}?
                            </span>
                            <button
                              type="button"
                              className={buttonDanger}
                              disabled={remove.isPending}
                              onClick={() =>
                                remove.mutate({
                                  params: { path: { id: aircraft.id } },
                                })
                              }
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              className={buttonSecondary}
                              onClick={() => setConfirming(null)}
                            >
                              Keep
                            </button>
                          </span>
                        ) : (
                          <span className="inline-flex gap-4">
                            <button
                              type="button"
                              className={linkButton}
                              onClick={() => setEditing(aircraft)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className={linkButton}
                              onClick={() => {
                                remove.reset();
                                setConfirming(aircraft.id);
                              }}
                            >
                              Delete
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {/* The key gives the form fresh state when another row is picked. */}
        <AircraftForm
          key={editing?.id ?? 'new'}
          editing={editing}
          onDone={() => setEditing(null)}
        />
      </div>
    </>
  );
}
