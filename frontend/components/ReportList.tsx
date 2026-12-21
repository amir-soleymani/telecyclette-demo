"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";
import { formatDateTime, type SessionSummary } from "@/lib/report";
import { STOP_LABELS } from "@/lib/stop";

// The finished rides, newest first, each linking to its report.
export default function ReportList() {
  const [rides, setRides] = useState<SessionSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(`${apiUrl()}/sessions`)
      .then((response) => response.json())
      .then(setRides)
      .catch(() => setFailed(true));
  }, []);

  if (failed)
    return (
      <p role="alert" className="text-xl">
        Could not reach the backend.
      </p>
    );
  if (!rides) return <p className="text-xl">Loading…</p>;
  if (rides.length === 0) return <p className="text-xl">No finished rides yet.</p>;

  return (
    <ul className="flex flex-col gap-4">
      {rides.map((ride) => (
        <li key={ride.session_id}>
          <Link
            href={`/reports/${ride.session_id}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-3xl bg-card p-5 text-lg shadow-[0_2px_0_var(--color-line)] ring-1 ring-line hover:ring-brand focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand"
          >
            <span className="text-xl font-extrabold text-brand underline">
              {ride.rider ?? "No rider chosen"} · {formatDateTime(ride.started_at)}
            </span>
            <span>
              {ride.duration_min} min · {ride.stop_reason ? STOP_LABELS[ride.stop_reason] : ""}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
