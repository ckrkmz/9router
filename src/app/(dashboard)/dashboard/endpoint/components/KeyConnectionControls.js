"use client";

import { useState } from "react";
import { Badge, Button, Modal } from "@/shared/components";
import { translate } from "@/i18n/runtime";
import { accountLabel } from "@/shared/utils/keyConnections";
import { MAX_KEY_CONNECTIONS } from "@/shared/constants/keyConnections";
import { AI_PROVIDERS } from "@/shared/constants/providers";

// Compatible nodes carry their display name on each connection.
function providerName(account) {
  return AI_PROVIDERS[account.provider]?.name || account.providerSpecificData?.nodeName || account.provider;
}

export default function KeyConnectionControls({ apiKey, connections, reload, onSaved }) {
  const ids = apiKey.allowedConnections || [];
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const accounts = new Map((connections || []).map(account => [account.id, account]));
  const groups = Map.groupBy(connections || [], account => account.provider);
  const label = id => accounts.has(id) ? accountLabel(accounts.get(id))
    : connections ? translate("Deleted account") + ": " + id : id;
  const fullLabel = id => accounts.has(id) ? providerName(accounts.get(id)) + " · " + label(id) : label(id);

  async function save(next) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/keys/${encodeURIComponent(apiKey.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allowedConnections: next }),
      });
      if (!response.ok) {
        setError(response.status === 401 || response.status === 403
          ? "Sign in as administrator to change allowed accounts"
          : "Could not save allowed accounts");
        return;
      }
      const { key } = await response.json();
      onSaved(key.allowedConnections);
      setDraft(null);
    } catch {
      setError("Could not save allowed accounts");
    } finally {
      setSaving(false);
    }
  }

  function option(id) {
    const selected = draft.includes(id);
    return (
      <Button
        key={id}
        type="button"
        size="sm"
        variant={selected ? "primary" : "outline"}
        aria-pressed={selected}
        disabled={saving || (!selected && draft.length >= MAX_KEY_CONNECTIONS)}
        onClick={() => setDraft(selected ? draft.filter(value => value !== id) : [...draft, id])}
      >
        <span data-i18n-skip>{label(id)}</span>
      </Button>
    );
  }

  return (
    <section className="mt-3 space-y-2">
      <h4 className="text-sm font-medium text-text-main">Allowed accounts</h4>
      <p className="text-xs text-text-muted">
        For each provider with a selection, only selected accounts can be used; other providers keep all accounts.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {!ids.length && <Badge size="sm">All accounts</Badge>}
        {ids.map(id => (
          <Badge key={id} variant="primary">
            <span data-i18n-skip>{fullLabel(id)}</span>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              icon="close"
              aria-label={translate("Remove") + ": " + fullLabel(id)}
              disabled={saving}
              onClick={() => save(ids.filter(value => value !== id))}
            />
          </Badge>
        ))}
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={saving}
          onClick={() => {
            setError("");
            setDraft([...ids]);
            reload();
          }}
        >
          Choose accounts
        </Button>
      </div>
      {error && draft === null && <p role="alert">{translate(error)}</p>}
      {draft !== null && (
        <Modal
          isOpen
          title="Allowed accounts"
          onClose={() => { if (!saving) setDraft(null); }}
          footer={(
            <Button size="sm" loading={saving} disabled={!connections} onClick={() => save(draft)}>
              Save
            </Button>
          )}
        >
          <div className="space-y-4">
            {connections === null && <p role="status">Loading accounts</p>}
            {connections === false && <p role="alert">Could not load accounts</p>}
            {Array.isArray(connections) && !connections.length && <p>No accounts available</p>}
            {Array.from(groups, ([provider, rows]) => (
              <fieldset key={provider} className="space-y-2">
                <legend className="text-sm font-semibold text-text-main" data-i18n-skip>{providerName(rows[0])}</legend>
                <div className="flex flex-wrap gap-2">
                  {rows.map(account => option(account.id))}
                </div>
              </fieldset>
            ))}
            {connections && ids.some(id => !accounts.has(id)) && (
              <fieldset className="space-y-2">
                <legend>Deleted account</legend>
                <div className="flex flex-wrap gap-2">
                  {ids.filter(id => !accounts.has(id)).map(option)}
                </div>
              </fieldset>
            )}
            {error && <p role="alert">{translate(error)}</p>}
          </div>
        </Modal>
      )}
    </section>
  );
}
