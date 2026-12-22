"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ImportBatch } from "@/lib/db";
import { IMPORT_FIELDS, type DuplicateMode, type ImportKind, type PreviewRowResult } from "@/lib/importer";

function parseCsvClient(input: string): { headers: string[]; rows: string[][] } {
  const text = input.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(field.trim()); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((c) => c !== "")) records.push(row);
      row = []; field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c !== "")) records.push(row);
  }
  if (!records.length) return { headers: [], rows: [] };
  return { headers: records[0], rows: records.slice(1) };
}

function autoMap(headers: string[], kind: ImportKind): Record<string, string> {
  const map: Record<string, string> = {};
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const f of IMPORT_FIELDS[kind]) {
    const match = headers.find((h) => {
      const nh = norm(h);
      const nf = norm(f.key);
      return nh === nf || nh.includes(nf) || (f.key === "baseRatePkr" && nh.includes("rate")) || (f.key === "idNumber" && (nh.includes("cnic") || nh.includes("passport")));
    });
    if (match) map[f.key] = match;
  }
  return map;
}

export function DataManager({
  batches,
  isOwner,
}: {
  batches: ImportBatch[];
  isOwner: boolean;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<ImportKind>("rooms");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [colMap, setColMap] = useState<Record<string, string>>({});
  const [dupMode, setDupMode] = useState<DuplicateMode>("skip");
  const [preview, setPreview] = useState<{
    results: PreviewRowResult[];
    summary: { total: number; valid: number; duplicate: number; skip: number; error: number };
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(""); setErr(""); setPreview(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCsvClient(String(reader.result || ""));
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setColMap(autoMap(parsed.headers, kind));
    };
    reader.readAsText(file);
  }

  function buildMappedRows(): Record<string, string>[] {
    const idxByHeader = new Map(headers.map((h, i) => [h, i]));
    return rawRows.map((row) => {
      const obj: Record<string, string> = {};
      for (const f of IMPORT_FIELDS[kind]) {
        const hName = colMap[f.key];
        const idx = hName ? idxByHeader.get(hName) : undefined;
        obj[f.key] = idx !== undefined ? (row[idx] || "") : "";
      }
      return obj;
    });
  }

  async function runPreview() {
    setBusy(true); setErr(""); setMsg("");
    try {
      const res = await fetch("/api/import/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, rows: buildMappedRows(), duplicateMode: dupMode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Preview failed.");
      setPreview(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Preview failed.");
    }
    setBusy(false);
  }

  async function commitImport() {
    setBusy(true); setErr(""); setMsg("");
    try {
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, fileName, rows: buildMappedRows(), duplicateMode: dupMode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Import failed.");
      setMsg(data.message);
      setPreview(null);
      setRawRows([]);
      setHeaders([]);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Import failed.");
    }
    setBusy(false);
  }

  async function undoBatch(batchId: string) {
    setBusy(true); setErr(""); setMsg("");
    try {
      const res = await fetch("/api/import/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Undo failed.");
      setMsg(data.message);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Undo failed.");
    }
    setBusy(false);
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {msg && <div className="success">{msg}</div>}
      {err && <div className="error">{err}</div>}

      {/* Templates + Full Export */}
      <div className="grid two">
        <div className="card">
          <h2>1. Download Import Templates (Excel / CSV)</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Each template opens cleanly in Excel &amp; Google Sheets and includes 1 synthetic example row.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a className="mini" href="/api/import/template?kind=rooms">Rooms &amp; Types</a>
            <a className="mini" href="/api/import/template?kind=rates">Rate Plans</a>
            <a className="mini" href="/api/import/template?kind=guests">Guests</a>
            <a className="mini" href="/api/import/template?kind=reservations">Future Reservations</a>
          </div>
        </div>

        <div className="card">
          <h2>Export All My Data (Anti-Lock-In)</h2>
          {isOwner ? (
            <>
              <div className="warn-box" style={{ marginBottom: 12 }}>
                <strong>Privacy notice:</strong> This ZIP contains unmasked guest personal data (CNIC/Passport numbers and phone numbers). Store it securely.
              </div>
              <a className="primary" href="/api/export/full" style={{ display: "inline-block" }}>
                Export All My Data (ZIP)
              </a>
            </>
          ) : (
            <p className="hint">Full hotel data export (ZIP) is restricted to the Hotel Owner role.</p>
          )}
        </div>
      </div>

      {/* Import Wizard */}
      <div className="card" style={{ display: "grid", gap: 14 }}>
        <h2>2. Upload &amp; Dry-Run Preview (Max 5,000 rows)</h2>
        <div className="row">
          <label>Data type
            <select
              value={kind}
              onChange={(e) => {
                const k = e.target.value as ImportKind;
                setKind(k);
                setPreview(null);
                if (headers.length) setColMap(autoMap(headers, k));
              }}
            >
              <option value="rooms">Rooms &amp; Room Types</option>
              <option value="rates">Rate Plans</option>
              <option value="guests">Guests</option>
              <option value="reservations">Future Reservations</option>
            </select>
          </label>
          <label>Upload CSV file (save Excel as .csv)
            <input type="file" accept=".csv,text/csv" onChange={handleFile} />
          </label>
        </div>

        {headers.length > 0 && (
          <div style={{ background: "#f6f8f6", padding: 14, borderRadius: 12, border: "1px solid var(--line)", display: "grid", gap: 12 }}>
            <h3>Column Mapping ({rawRows.length} rows detected)</h3>
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
              {IMPORT_FIELDS[kind].map((f) => (
                <label key={f.key} style={{ fontSize: 12.5 }}>
                  {f.label}{f.required ? " *" : ""}
                  <select
                    value={colMap[f.key] || ""}
                    onChange={(e) => { setColMap({ ...colMap, [f.key]: e.target.value }); setPreview(null); }}
                  >
                    <option value="">— Not mapped —</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            {kind === "guests" && (
              <label style={{ maxWidth: 320 }}>Duplicate guest handling (matched by phone/ID)
                <select value={dupMode} onChange={(e) => { setDupMode(e.target.value as DuplicateMode); setPreview(null); }}>
                  <option value="skip">Skip duplicates</option>
                  <option value="merge">Merge missing fields into existing guest</option>
                  <option value="create_new">Create new guest profile anyway</option>
                </select>
              </label>
            )}

            <div className="actions">
              <button type="button" className="primary" disabled={busy} onClick={runPreview}>
                {busy ? "Validating…" : "Run Dry-Run Preview"}
              </button>
            </div>
          </div>
        )}

        {preview && (
          <div style={{ display: "grid", gap: 12 }}>
            <div className="summary-strip" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
              <div><small>Valid (will import)</small><strong style={{ color: "var(--green)" }}>{preview.summary.valid + preview.summary.duplicate}</strong></div>
              <div><small>Skipped / Already imported</small><strong>{preview.summary.skip}</strong></div>
              <div><small>Errors (will not import)</small><strong style={{ color: "var(--red)" }}>{preview.summary.error}</strong></div>
              <div><small>Total rows</small><strong>{preview.summary.total}</strong></div>
            </div>

            <div style={{ overflowX: "auto", maxHeight: 360 }}>
              <table>
                <thead>
                  <tr><th>Row</th><th>Status</th><th>Details / Errors / Warnings</th></tr>
                </thead>
                <tbody>
                  {preview.results.slice(0, 200).map((r) => (
                    <tr key={r.rowIndex}>
                      <td>#{r.rowIndex}</td>
                      <td>
                        <span className={`badge ${r.status === "valid" ? "" : r.status === "error" ? "bad" : r.status === "duplicate" ? "warn" : "grey"}`}>
                          {r.status}
                        </span>
                      </td>
                      <td>
                        {r.reason && <span>{r.reason} </span>}
                        {r.warnings.length > 0 && <small className="hint">Warning: {r.warnings.join(" ")}</small>}
                        {!r.reason && r.warnings.length === 0 && <small className="hint">Ready to import</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="actions">
              <button type="button" className="ghost" onClick={() => setPreview(null)}>Cancel (Zero Changes)</button>
              <button
                type="button"
                className="primary"
                disabled={busy || preview.summary.valid + preview.summary.duplicate === 0}
                onClick={commitImport}
              >
                {busy ? "Importing…" : `Confirm Import (${preview.summary.valid + preview.summary.duplicate} valid rows)`}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Import History + Undo */}
      <div className="card">
        <h2>3. Import History &amp; Batch Undo</h2>
        {batches.length === 0 ? (
          <p className="hint">No import batches recorded yet.</p>
        ) : (
          <table>
            <thead>
              <tr><th>When</th><th>By</th><th>Type</th><th>File</th><th>Imported / Skip / Fail</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td>{b.createdAt.slice(0, 16).replace("T", " ")}</td>
                  <td>{b.actorName}</td>
                  <td>{b.kind}</td>
                  <td>{b.fileName}</td>
                  <td>{b.importedCount} / {b.skippedCount} / {b.failedCount}</td>
                  <td><span className={`badge ${b.status === "completed" ? "" : "grey"}`}>{b.status}</span></td>
                  <td>
                    {b.status === "completed" && (
                      <button type="button" className="mini danger" disabled={busy} onClick={() => undoBatch(b.id)}>
                        Undo batch
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
