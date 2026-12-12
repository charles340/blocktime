import { RULESET_LABELS, RULESETS, useRules } from '../rules';

export function RulesSwitch() {
  const { rules, setRules } = useRules();

  return (
    <div
      role="group"
      aria-label="Logbook rules"
      className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-sm"
    >
      {RULESETS.map((ruleset) => (
        <button
          key={ruleset}
          type="button"
          aria-pressed={ruleset === rules}
          onClick={() => setRules(ruleset)}
          className={
            ruleset === rules
              ? 'rounded bg-slate-900 px-3 py-1 font-medium text-white'
              : 'rounded px-3 py-1 text-slate-600 hover:text-slate-900'
          }
        >
          {RULESET_LABELS[ruleset]}
        </button>
      ))}
    </div>
  );
}
