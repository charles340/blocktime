import { RULESET_LABELS, RULESETS, useRules } from '../rules';

export function RulesSwitch() {
  const { rules, setRules } = useRules();

  return (
    <div
      role="group"
      aria-label="Logbook rules"
      className="inline-flex rounded-md border border-line-strong bg-surface p-0.5 text-sm"
    >
      {RULESETS.map((ruleset) => (
        <button
          key={ruleset}
          type="button"
          aria-pressed={ruleset === rules}
          onClick={() => setRules(ruleset)}
          className={
            ruleset === rules
              ? 'rounded bg-primary px-3 py-1 font-medium text-on-primary'
              : 'rounded px-3 py-1 text-ink-muted hover:text-ink'
          }
        >
          {RULESET_LABELS[ruleset]}
        </button>
      ))}
    </div>
  );
}
