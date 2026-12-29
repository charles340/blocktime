import { useEffect, useState } from 'react';

/** The value once it has stopped changing for a moment, as while typing. */
export function useSettled<T>(value: T, delayMs = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
