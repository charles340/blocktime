import { api } from '../api/client';

/** The signed-in pilot and a way out, shown in the header. */
export function AccountMenu() {
  const session = api.useQuery('get', '/api/session');
  const logout = api.useMutation('post', '/api/auth/logout', {
    // A full reload drops everything cached for the account that left.
    onSuccess: () => window.location.assign('/'),
  });

  const user = session.data?.user;
  // With no sign-in options the server runs for one local user, and there
  // is no account to show or leave.
  if (!user || session.data?.providers.length === 0) return null;

  return (
    <div className="flex items-center gap-3 text-sm">
      {user.avatarUrl && (
        <img
          src={user.avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="size-7 rounded-full"
        />
      )}
      <span className="hidden text-slate-700 sm:inline">{user.name}</span>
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
