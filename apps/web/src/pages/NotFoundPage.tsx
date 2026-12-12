import { Link } from 'react-router';
import { PageHeading } from '../components/PageHeading';

export function NotFoundPage() {
  return (
    <>
      <PageHeading title="Page not found" />
      <p className="text-slate-600">
        There is nothing at this address.{' '}
        <Link to="/" className="text-sky-700 underline">
          Back to the logbook
        </Link>
      </p>
    </>
  );
}
