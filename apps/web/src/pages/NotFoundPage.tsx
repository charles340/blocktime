import { Link } from 'react-router';
import { PageHeading } from '../components/PageHeading';

export function NotFoundPage() {
  return (
    <>
      <PageHeading title="Page not found" />
      <p className="text-ink-muted">
        There is nothing at this address.{' '}
        <Link to="/" className="text-link underline">
          Back to the logbook
        </Link>
      </p>
    </>
  );
}
