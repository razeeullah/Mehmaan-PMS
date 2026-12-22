import Link from "next/link";
import { INTEGRATION_DIRECTORY, OPENAPI_SPEC } from "@/lib/open-api";

export default function ApiDocsPage() {
  const paths = Object.entries(OPENAPI_SPEC.paths);

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "28px 20px" }} className="space-y-6">
      <div className="rounded-xl border bg-white p-6">
        <h1 className="text-2xl font-bold text-slate-900">{OPENAPI_SPEC.info.title} (v1)</h1>
        <p className="mt-1 text-sm text-slate-600">{OPENAPI_SPEC.info.description}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <a href="/api/v1/openapi.json" className="rounded bg-slate-900 px-3 py-2 font-bold text-white">
            Download OpenAPI 3.1 JSON
          </a>
          <Link href="/login" className="rounded border px-3 py-2 font-bold">
            Hotel Login
          </Link>
        </div>
      </div>

      <div className="rounded-xl border bg-white p-6 space-y-3 text-xs">
        <h2 className="text-base font-bold text-slate-900">Authentication &amp; Synthetic Example</h2>
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 text-slate-100">
{`curl -H "Authorization: Bearer mpms_live_synthetic_example_key" \\
  "https://your-domain/api/v1/availability?checkIn=2026-12-28&checkOut=2026-12-30"`}
        </pre>
      </div>

      <div className="rounded-xl border bg-white p-6 space-y-3 text-xs">
        <h2 className="text-base font-bold text-slate-900">Endpoints</h2>
        {paths.map(([path, methods]) => (
          <div key={path} className="border-b pb-3">
            <div className="font-mono text-sm font-bold text-slate-900">/api/v1{path}</div>
            {Object.entries(methods as Record<string, { summary: string }>).map(([m, info]) => (
              <div key={m} className="mt-1 text-slate-600">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold uppercase">{m}</span> {info.summary}
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-white p-6 space-y-3 text-xs">
        <h2 className="text-base font-bold text-slate-900">Integration Directory</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {INTEGRATION_DIRECTORY.map((i) => (
            <div key={i.name} className="rounded border p-3">
              <div className="flex justify-between font-bold">
                <span>{i.name}</span>
                <span>{i.status}</span>
              </div>
              <p className="mt-1 text-slate-600">{i.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
