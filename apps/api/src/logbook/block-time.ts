/** Longest block time accepted, to catch a mistyped date. */
export const MAX_BLOCK_MINUTES = 24 * 60;

/** Whole minutes between two instants. Negative when they are out of order. */
export function blockMinutes(offBlock: Date, onBlock: Date): number {
  return Math.round((onBlock.getTime() - offBlock.getTime()) / 60_000);
}
