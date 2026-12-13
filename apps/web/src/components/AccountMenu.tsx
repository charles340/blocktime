import { Link } from 'react-router';
import { api } from '../api/client';

/** The signed-in pilot and a way out, shown in the header. */
export function AccountMenu() {
  const session = api.useQuery('get', '/api/session');
  const logout = api.useMutation('post', '/api/auth/logout', {
    // A full reload drops everything cached for the account that left.
    onSuccess: () => window.location.assign('/'),
  });

  const user = session.data?.user;
  if (!user) return null;

  // With no sign-in options the server runs for one local user, and there
  // is no account to show or leave, only the data.
  if (session.data?.providers.length === 0) {
    return (
      <Link
        to="/account"
        className="text-sm text-slate-600 hover:text-slate-900 hover:underline"
      >
        Your data
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      {/* On a narrow screen the picture alone is the link, when there is one. */}
      <Link
        to="/account"
        aria-label={`Account of ${user.name}`}
        className="flex items-center gap-2 text-slate-700 hover:text-slate-900 hover:underline"
      >
        {user.avatarUrl && (
          <img
            src={user.avatarUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="size-7 rounded-full"
          />
        )}
        <span className={user.avatarUrl ? 'hidden sm:inline' : undefined}>
          {user.name}
        </span>
      </Link>
      <button
        type="button"
        className="text-slate-600 hover:text-slate-900 hover:underline"
        disabled={logout.isPending}
        onClick={() => logout.mutate({})}
      >
        Sign out
      </button>
    </div>
  );
}
