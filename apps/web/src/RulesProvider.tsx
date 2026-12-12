import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  readStoredRules,
  RulesContext,
  storeRules,
  type Ruleset,
} from './rules';

export function RulesProvider({ children }: { children: ReactNode }) {
  const [rules, setCurrent] = useState(readStoredRules);

  const setRules = useCallback((next: Ruleset) => {
    setCurrent(next);
    storeRules(next);
  }, []);

  const value = useMemo(() => ({ rules, setRules }), [rules, setRules]);

  return <RulesContext value={value}>{children}</RulesContext>;
}
