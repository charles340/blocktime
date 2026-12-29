/** A METAR or TAF as it was sent, for those who read them that way. */
export function RawReport({ text }: { text: string }) {
  return (
    <p className="mt-4 rounded bg-canvas px-3 py-2 font-mono text-xs break-words text-ink-soft">
      {text}
    </p>
  );
}
