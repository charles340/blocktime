import createFetchClient from 'openapi-fetch';
import createQueryClient from 'openapi-react-query';
import type { components, paths } from './schema';

// Same origin in production; in development Vite proxies /api to the API.
const fetchClient = createFetchClient<paths>({ baseUrl: '/' });

let signedOutListener: (() => void) | undefined;

/** Called when the API answers 401, which means the session has ended. */
export function onSignedOut(listener: () => void) {
  signedOutListener = listener;
}

fetchClient.use({
  onResponse({ response }) {
    if (response.status === 401) signedOutListener?.();
  },
});

/** Typed TanStack Query hooks, e.g. `api.useQuery('get', '/api/flights')`. */
export const api = createQueryClient(fetchClient);

type Schemas = components['schemas'];

export type Aircraft = Schemas['Aircraft'];
export type AircraftInput = Schemas['AircraftInput'];
export type Flight = Schemas['Flight'];
export type FlightInput = Schemas['FlightInput'];
export type Totals = Schemas['Totals'];
export type PeriodTotals = Schemas['PeriodTotals'];
export type Currency = Schemas['Currency'];
export type WeatherReport = Schemas['WeatherReport'];
export type Metar = Schemas['Metar'];
export type Taf = Schemas['Taf'];
export type TafPeriod = Schemas['TafPeriod'];
export type FlightCategory = Schemas['FlightCategory'];
export type ApiError = Schemas['Error'];
export type Session = Schemas['Session'];
export type User = Schemas['User'];
export type SignInProvider = Session['providers'][number];
