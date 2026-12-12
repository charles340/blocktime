import { BrowserRouter, Route, Routes } from 'react-router';
import { Layout } from './Layout';
import { AircraftPage } from './pages/AircraftPage';
import { LogbookPage } from './pages/LogbookPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { TotalsPage } from './pages/TotalsPage';
import { WeatherPage } from './pages/WeatherPage';
import { RulesProvider } from './RulesProvider';

export function App() {
  return (
    <RulesProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<LogbookPage />} />
            <Route path="aircraft" element={<AircraftPage />} />
            <Route path="totals" element={<TotalsPage />} />
            <Route path="weather" element={<WeatherPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </RulesProvider>
  );
}
