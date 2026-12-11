import createFetchClient from 'openapi-fetch';
import createQueryClient from 'openapi-react-query';
import type { components, paths } from './schema';

// Same origin in production; in development Vite proxies /api to the API.
const fetchClient = createFetchClient<paths>({ baseUrl: '/' });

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
