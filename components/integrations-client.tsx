"use client";

import { useState } from "react";
import Link from "next/link";

type KeyItem = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  ipAllowlist: string[];
  rateLimitPerMin: number;
  revoked: boolean;
  lastUsedAt: string | null;
};

type WebhookItem = {
  id: string;
  url: string;
  events: string[];
  active: boolean;
};

type DeliveryItem = {
  id: string;
  event: string;
  status: string;
  attempts: number;
  responseStatus?: number | null;
  errorMessage?: string | null;
  createdAt: string;
};

type DirectoryItem = {
  name: string;
  category: string;
  status: string;
  detail: string;
};

export function IntegrationsClient({
  initialKeys,
  initialWebhooks,
  initialDeliveries,
  directory,
}: {
  initialKeys: KeyItem[];
  initialWebhooks: WebhookItem[];
  initialDeliveries: DeliveryItem[];
  directory: DirectoryItem[];
}) {
  const [keys, setKeys] = useState(initialKeys);
  const [webhooks, setWebhooks] = useState(initialWebhooks);
  const [deliveries, setDeliveries] = useState(initialDeliveries);

  const [keyName, setKeyName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["read"]);
  const [createdKey, setCreatedKey] = useState<string | null>(null);

  const [whUrl, setWhUrl] = useState("");
  const [createdWhSecret, setCreatedWhSecret] = useState<string | null>(null);

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function refresh() {
    const res = await fetch("/api/integrations");
    const data = await res.json();
    if (res.ok) {
      setKeys(data.keys);
      setWebhooks(data.webhooks);
      setDeliveries(data.deliveries);
    }
  }

  async function createKey(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setCreatedKey(null);
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_key", name: keyName, scopes }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Failed.");
    else {
      setCreatedKey(data.rawKey);
      setKeyName("");
      await refresh();
    }
  }

  async function createWebhook(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setCreatedWhSecret(null);
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_webhook", url: whUrl, events: ["*"] }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Failed.");
    else {
      setCreatedWhSecret(data.secret);
      setWhUrl("");
      await refresh();
    }
  }

  function toggleScope(s: string) {
    setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Open API, Webhooks &amp; Integrations</h1>
          <p className="text-xs text-slate-600">
            Zero lock-in: combine full CSV/ZIP export with our versioned REST API (<code>/api/v1</code>).
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/api-docs" className="rounded bg-slate-900 px-3 py-2 text-xs font-bold text-white">
            Public API Docs
          </Link>
          <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className="rounded border px-3 py-2 text-xs font-bold">
            OpenAPI JSON
          </a>
        </div>
      </div>

      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">{msg}</div>}

      {/* API Keys */}
      <div className="rounded-xl border bg-white p-5 space-y-4 text-xs">
        <h2 className="text-sm font-bold text-slate-900">Per-Hotel API Keys (Shown Once, Hashed at Rest)</h2>
        <form onSubmit={createKey} className="flex flex-wrap items-center gap-3">
          <input required value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder="Key name (e.g. Website / Accountant)" className="rounded border px-2.5 py-1.5" />
          {["read", "reservations:write", "payments:write"].map((s) => (
            <label key={s} className="flex items-center gap-1 font-semibold">
              <input type="checkbox" checked={scopes.includes(s)} onChange={() => toggleScope(s)} />
              {s}
            </label>
          ))}
          <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 font-bold text-white">Create Key</button>
        </form>

        {createdKey && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
            <strong>Copy this key now — it will never be shown again:</strong>
            <div className="mt-1 font-mono text-xs break-all">{createdKey}</div>
          </div>
        )}

        <div className="space-y-1.5">
          {keys.map((k) => (
            <div key={k.id} className="flex items-center justify-between border-b py-2">
              <div>
                <strong>{k.name}</strong> (<code>{k.keyPrefix}…</code>) · Scopes: {k.scopes.join(", ")}{" "}
                {k.revoked && <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-800 font-bold">REVOKED</span>}
              </div>
              {!k.revoked && (
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/integrations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke_key", id: k.id }) });
                    await refresh();
                  }}
                  className="rounded border border-rose-300 px-2 py-1 font-bold text-rose-700"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Webhooks */}
      <div className="rounded-xl border bg-white p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Webhook Subscriptions (HMAC-SHA256 Signed)</h2>
          <button
            type="button"
            onClick={async () => {
              await fetch("/api/integrations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test_webhook" }) });
              setMsg("Test webhook dispatched.");
              await refresh();
            }}
            className="rounded border px-3 py-1.5 font-bold"
          >
            Send Test Event
          </button>
        </div>

        <form onSubmit={createWebhook} className="flex flex-wrap gap-2">
          <input required type="url" value={whUrl} onChange={(e) => setWhUrl(e.target.value)} placeholder="https://example.com/webhooks/mehmaan" className="flex-1 min-w-[240px] rounded border px-2.5 py-1.5" />
          <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 font-bold text-white">Add Webhook</button>
        </form>

        {createdWhSecret && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3">
            <strong>Webhook Signing Secret (copy now):</strong> <code>{createdWhSecret}</code>
          </div>
        )}

        <div className="space-y-1.5">
          {webhooks.filter((w) => w.active).map((w) => (
            <div key={w.id} className="flex items-center justify-between border-b py-1.5">
              <span><strong>{w.url}</strong> ({w.events.join(", ")})</span>
              <button
                type="button"
                onClick={async () => {
                  await fetch("/api/integrations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete_webhook", id: w.id }) });
                  await refresh();
                }}
                className="rounded border px-2 py-1 text-rose-700"
              >
                Disable
              </button>
            </div>
          ))}
        </div>

        <div>
          <h3 className="mb-1 font-bold text-slate-700">Recent Webhook Deliveries ({deliveries.length})</h3>
          {deliveries.slice(0, 10).map((d) => (
            <div key={d.id} className="flex justify-between border-b py-1 text-[11px]">
              <span>{d.event} → <strong>{d.status}</strong> (attempts: {d.attempts}, HTTP {d.responseStatus ?? "—"})</span>
              <span className="text-slate-500">{d.createdAt.slice(0, 16)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Integration Directory */}
      <div className="rounded-xl border bg-white p-5 space-y-3 text-xs">
        <h2 className="text-sm font-bold text-slate-900">Integration Directory (Honest Status)</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {directory.map((item) => (
            <div key={item.name} className="rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <strong className="text-slate-900">{item.name}</strong>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  item.status === "Live"
                    ? "bg-emerald-100 text-emerald-800"
                    : item.status === "In progress"
                    ? "bg-amber-100 text-amber-900"
                    : "bg-slate-100 text-slate-700"
                }`}>
                  {item.status}
                </span>
              </div>
              <div className="mt-1 text-slate-600">{item.detail}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
