// Shared by the code that calls other services.

/** Sent with every outgoing request. GitHub refuses requests without one. */
export const USER_AGENT = 'pilot-logbook/0.1';

/** The part of fetch the callers use, so tests can pass a stand-in. */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
