"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { GuestTask } from "@/lib/db";

export function TasksBoard({ tasks }: { tasks: GuestTask[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState("");

  async function setStatus(id: string, status: string) {
    setBusyId(id);
    await fetch(`/api/tasks/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    router.refresh();
    setBusyId("");
  }

  if (!tasks.length) {
    return (
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Guest Service Requests</h2>
        <p className="hint">No room-service or housekeeping requests from guests yet.</p>
      </div>
    );
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h2>Guest Service Requests ({tasks.filter((t) => t.status !== "done").length} open)</h2>
      <table>
        <thead>
          <tr><th>Room</th><th>Guest</th><th>Request</th><th>Dept</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {tasks.map((t) => (
            <tr key={t.id}>
              <td><strong>{t.roomNumber}</strong></td>
              <td>{t.guestName}</td>
              <td>
                <strong>{t.category}</strong>
                {t.details && <><br /><small className="hint">{t.details}</small></>}
              </td>
              <td><span className="badge grey">{t.assignedRole}</span></td>
              <td>
                <span className={`badge ${t.status === "done" ? "" : t.status === "in_progress" ? "warn" : "bad"}`}>
                  {t.status}
                </span>
              </td>
              <td>
                {t.status === "pending" && (
                  <button className="mini" disabled={busyId === t.id} onClick={() => setStatus(t.id, "in_progress")}>
                    Start
                  </button>
                )}
                {t.status !== "done" && (
                  <button className="mini primary-mini" disabled={busyId === t.id} onClick={() => setStatus(t.id, "done")}>
                    Mark Done
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
