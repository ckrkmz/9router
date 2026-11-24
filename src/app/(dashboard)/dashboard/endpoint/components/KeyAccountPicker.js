import { Button } from "@/shared/components";
import { translate } from "@/i18n/runtime";
import { MAX_KEY_CONNECTIONS } from "@/shared/constants/keyConnections";
import { AI_PROVIDERS } from "@/shared/constants/providers";
import { accountLabel } from "@/shared/utils/keyConnections";

function providerName(account) {
  return AI_PROVIDERS[account.provider]?.name
    || account.providerSpecificData?.nodeName
    || account.provider;
}

function deletedLabel(id) {
  return translate("Deleted account") + ": " + id;
}

export function fullAccountLabel(account, id, loaded) {
  if (!account) return loaded ? deletedLabel(id) : id;
  return providerName(account) + " · " + accountLabel(account);
}

export function AccountSelectionHint() {
  return (
    <p className="text-xs text-text-muted">
      For each provider with a selection, only selected accounts can be used; other providers keep all accounts.
    </p>
  );
}

export default function KeyAccountPicker({
  connections,
  selected,
  onChange,
  original = [],
  disabled = false,
}) {
  if (connections === null) return <p role="status">Loading accounts</p>;
  if (!Array.isArray(connections)) return <p role="alert">Could not load accounts</p>;

  const groups = new Map();
  const available = new Set();
  for (const account of connections) {
    available.add(account.id);
    if (!groups.has(account.provider)) groups.set(account.provider, []);
    groups.get(account.provider).push(account);
  }
  const deleted = original.filter(id => !available.has(id));

  function option(id, label) {
    const pressed = selected.includes(id);
    return (
      <Button
        key={id}
        type="button"
        size="sm"
        variant={pressed ? "primary" : "outline"}
        icon={pressed ? "check" : undefined}
        aria-pressed={pressed}
        disabled={disabled || (!pressed && selected.length >= MAX_KEY_CONNECTIONS)}
        onClick={() => onChange(pressed ? selected.filter(value => value !== id) : [...selected, id])}
      >
        <span data-i18n-skip>{label}</span>
      </Button>
    );
  }

  return (
    <div className="space-y-4">
      {!connections.length && <p>No accounts available</p>}
      {Array.from(groups, ([provider, accounts]) => (
        <fieldset key={provider} className="space-y-2">
          <legend className="text-sm font-semibold text-text-main" data-i18n-skip>
            {providerName(accounts[0])}
          </legend>
          <div className="flex flex-wrap gap-2">
            {accounts.map(account => option(account.id, accountLabel(account)))}
          </div>
        </fieldset>
      ))}
      {deleted.length > 0 && (
        <fieldset className="space-y-2">
          <legend>Deleted account</legend>
          <div className="flex flex-wrap gap-2">
            {deleted.map(id => option(id, deletedLabel(id)))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
