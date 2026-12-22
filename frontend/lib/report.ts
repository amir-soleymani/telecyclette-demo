// The session report, as the backend sends it (GET /sessions/{id}/report,
// built in backend/app/report.py). "minute" is minutes from the start of the ride.

import type { StopReason } from "@/lib/stop";

export type SessionReport = {
  session_id: number;
  room_code: string;
  rider: { pseudonym: string | null; first_name: string | null };
  started_at: string;
  ended_at: string | null;
  duration_min: number | null;
  max_duration_min: number | null;
  exertion_ceiling: number | null;
  stop_reason: StopReason | null;
  mood: {
    before: number | null;
    after: number | null;
    before_label: string | null;
    after_label: string | null;
    change: number | null; // positive: the rider felt better after the ride
  };
  cadence: { minute: number; rpm: number }[];
  cadence_average: number | null;
  cadence_max: number | null;
  exertion: { minute: number; level: number | null; label: string }[];
  heart_rate: { minute: number; bpm: number }[];
  heart_rate_average: number | null;
  simulated: { cadence: boolean; heart_rate: boolean }; // true: from a simulator, not a sensor
  alerts: { minute: number; message: string }[];
  connection: {
    reports: number;
    good: number | null; // percent of the reports
    weak: number | null;
    poor: number | null;
    rejoins: number;
  };
};

// One line of the list of finished rides (GET /sessions).
export type SessionSummary = {
  session_id: number;
  rider: string | null;
  started_at: string;
  duration_min: number;
  stop_reason: StopReason | null;
};

// "20 Dec 2026, 10:00" in the viewer's own time zone.
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}
