export default function Loading() {
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="skeleton" style={{ height: 42, width: "38%", borderRadius: 12 }} />
      <div className="grid kpis">
        <div className="card skeleton" style={{ height: 112 }} />
        <div className="card skeleton" style={{ height: 112 }} />
        <div className="card skeleton" style={{ height: 112 }} />
        <div className="card skeleton" style={{ height: 112 }} />
      </div>
      <div className="card skeleton" style={{ height: 280 }} />
    </div>
  );
}
