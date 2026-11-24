"use client";

import { useState } from "react";
import { Badge, Button, Modal } from "@/shared/components";
import { translate } from "@/i18n/runtime";
import KeyAccountPicker, { AccountSelectionHint, fullAccountLabel } from "./KeyAccountPicker";

export default function KeyConnectionControls({ apiKey, connections, reload, onSaved }) {
  const ids = apiKey.allowedConnections || [];
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const accounts = new Map((connections || []).map(account => [account.id, account]));
  const fullLabel = id => fullAccountLabel(accounts.get(id), id, Array.isArray(connections));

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

  return (
    <section className="mt-3 space-y-2">
      <h4 className="text-sm font-medium text-text-main">Allowed accounts</h4>
      <AccountSelectionHint />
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
            <KeyAccountPicker
              connections={connections}
              selected={draft}
              original={ids}
              disabled={saving}
              onChange={setDraft}
            />
            {error && <p role="alert">{translate(error)}</p>}
          </div>
        </Modal>
      )}
    </section>
  );
}
