import type { ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { api } from './api/client';
import { errorMessage } from './api/errors';
import { Notice } from './components/Notice';
import { Layout } from './Layout';
import { AccountPage } from './pages/AccountPage';
import { AircraftPage } from './pages/AircraftPage';
import { FlightFormPage } from './pages/FlightFormPage';
import { LogbookPage } from './pages/LogbookPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SignInPage } from './pages/SignInPage';
import { TotalsPage } from './pages/TotalsPage';
import { WeatherPage } from './pages/WeatherPage';
import { RulesProvider } from './RulesProvider';

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      {children}
    </main>
  );
}

export function App() {
  const session = api.useQuery('get', '/api/session');

  if (session.isPending) return null;
  if (session.isError) {
    return (
      <Centered>
        <Notice tone="error">{errorMessage(session.error)}</Notice>
      </Centered>
    );
  }
  if (!session.data.user) {
    return <SignInPage providers={session.data.providers} />;
  }

  return (
    <RulesProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<LogbookPage />} />
            <Route path="flights/new" element={<FlightFormPage />} />
            <Route path="flights/:id/edit" element={<FlightFormPage />} />
            <Route path="aircraft" element={<AircraftPage />} />
            <Route path="totals" element={<TotalsPage />} />
            <Route path="weather" element={<WeatherPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </RulesProvider>
  );
}
