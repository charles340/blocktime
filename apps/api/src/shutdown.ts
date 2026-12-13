export type ShutdownDeps = {
  server: { stop: () => Promise<void> };
  /** Closes the database once no request can use it any more. */
  close: () => Promise<void>;
  /** How long open requests get to finish before the process exits anyway. */
  graceMs?: number;
  exit?: (code: number) => void;
  log?: (message: string) => void;
};

/**
 * Returns a signal handler that stops taking new requests, lets the open
 * ones finish, closes the database and exits. A second signal while this
 * runs changes nothing.
 */
export function gracefulShutdown({
  server,
  close,
  graceMs = 10_000,
  exit = (code) => process.exit(code),
  log = console.log,
}: ShutdownDeps) {
  let running: Promise<void> | undefined;

  async function shutdown(signal: string) {
    log(`${signal} received, finishing open requests`);
    const timer = setTimeout(() => {
      log(`Requests still open after ${graceMs} ms, exiting anyway`);
      exit(1);
    }, graceMs);
    try {
      await server.stop();
      await close();
      clearTimeout(timer);
      exit(0);
    } catch (err) {
      clearTimeout(timer);
      console.error(err);
      exit(1);
    }
  }

  return (signal: string) => (running ??= shutdown(signal));
}
