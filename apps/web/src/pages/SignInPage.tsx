import type { SignInProvider } from '../api/client';
import { Notice } from '../components/Notice';
import { buttonSecondary, card } from '../components/ui';
import { usePageTitle } from '../pageTitle';

const PROVIDER_NAMES: Record<SignInProvider, string> = {
  github: 'GitHub',
  google: 'Google',
};

export function SignInPage({ providers }: { providers: SignInProvider[] }) {
  // Also when a session runs out on another page, which left its own title.
  usePageTitle('Sign in');

  // The API sends the browser back here with this flag when a sign-in was
  // cancelled or refused.
  const failed =
    new URLSearchParams(window.location.search).get('signin') === 'failed';

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <div className={`${card} space-y-4 p-6`}>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Blocktime</h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in to open your logbook.
          </p>
        </div>
        {failed && (
          <Notice tone="error">The sign-in did not complete. Try again.</Notice>
        )}
        <div className="space-y-2">
          {providers.map((provider) => (
            // A plain link: the API answers with a redirect to the provider.
            <a
              key={provider}
              href={`/api/auth/${provider}/login`}
              className={`${buttonSecondary} block text-center`}
            >
              Continue with {PROVIDER_NAMES[provider]}
            </a>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          Only your display name and picture are read from the account.
        </p>
      </div>
    </main>
  );
}
