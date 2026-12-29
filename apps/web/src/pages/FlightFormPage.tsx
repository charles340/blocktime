import { Link, useParams, useSearchParams } from 'react-router';
import { api } from '../api/client';
import { errorMessage } from '../api/errors';
import { FlightForm } from '../components/FlightForm';
import { Notice } from '../components/Notice';
import { PageHeading } from '../components/PageHeading';

export function FlightFormPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const editing = id !== undefined;
  // Log again: a new flight that starts from the one with this id.
  const from = editing ? null : search.get('from');
  const sourceId = editing ? id : from;

  const aircraft = api.useQuery('get', '/api/aircraft');
  const flight = api.useQuery(
    'get',
    '/api/flights/{id}',
    { params: { path: { id: Number(sourceId) } } },
    // Read once: a refetch must not replace what is being typed.
    { enabled: sourceId !== null, staleTime: Infinity, gcTime: 0 },
  );

  function body() {
    if (aircraft.isError || (sourceId !== null && flight.isError)) {
      return (
        <Notice tone="error">
          {errorMessage(aircraft.error ?? flight.error)}
        </Notice>
      );
    }
    if (aircraft.isPending || (sourceId !== null && flight.isPending)) {
      return <Notice>Loading...</Notice>;
    }
    if (aircraft.data.length === 0) {
      return (
        <Notice>
          A flight needs an aircraft.{' '}
          <Link to="/aircraft" className="text-link underline">
            Add one first
          </Link>
          .
        </Notice>
      );
    }
    return (
      <FlightForm
        key={`${editing ? 'edit' : 'new'}-${flight.data?.id ?? ''}`}
        flight={editing ? flight.data : undefined}
        template={editing ? undefined : flight.data}
        aircraft={aircraft.data}
      />
    );
  }

  return (
    <>
      <PageHeading title={editing ? 'Edit flight' : 'Log a flight'} />
      {body()}
    </>
  );
}
