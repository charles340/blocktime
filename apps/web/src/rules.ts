import { createContext, useContext } from 'react';
import type { Currency } from './api/client';

/** Whose conventions the logbook follows: EASA Part-FCL or FAA Part 61. */
export type Ruleset = Currency['rules'];

export const RULESETS: readonly Ruleset[] = ['easa', 'faa'];

export const RULESET_LABELS: Record<Ruleset, string> = {
  easa: 'EASA',
  faa: 'FAA',
};

const STORAGE_KEY = 'blocktime.rules';

export function readStoredRules(): Ruleset {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return RULESETS.find((ruleset) => ruleset === stored) ?? 'easa';
  } catch {
    // Storage can be blocked, for example in a private window.
    return 'easa';
  }
}

export function storeRules(rules: Ruleset) {
  try {
    localStorage.setItem(STORAGE_KEY, rules);
  } catch {
    // The choice then lasts until the page is closed.
  }
}

type RulesContextValue = {
  rules: Ruleset;
  setRules: (rules: Ruleset) => void;
};

export const RulesContext = createContext<RulesContextValue | null>(null);

export function useRules() {
  const value = useContext(RulesContext);
  if (!value) throw new Error('useRules needs a RulesProvider above it');
  return value;
}
