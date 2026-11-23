"use client";

import { useState, useEffect } from "react";
import { Card } from "@/shared/components";

export default function ViewerEndpoint() {
  const [keys, setKeys] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/keys?view=summary", { cache: "no-store", signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error();
        setKeys((await res.json()).keys);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  return (
    <Card>
      <h2 className="text-lg font-semibold">API Keys</h2>
      {failed ? <p role="alert">Could not load API keys</p> :
        keys === null ? <p>Loading...</p> : keys.length === 0 ? <p>No API keys yet</p> :
          <ul className="divide-y divide-border">{keys.map(key => (
            <li key={key.id} className="flex justify-between gap-4 py-3">
              <span>{key.name}</span><span>{key.isActive ? "Active" : "Paused"}</span>
            </li>
          ))}</ul>}
    </Card>
  );
}
