// What the backend tells the staff page about a ride (GET /rooms/CODE, "ride").
import { apiUrl } from "@/lib/api";
import type { ExertionLevel } from "@/lib/exertion";
import type { MoodLevel, MoodMoment } from "@/lib/mood";
import type { StopReason } from "@/lib/stop";

export type ExertionAnswer = {
  at: string; // when it was asked, in UTC
  level: ExertionLevel | null; // null: no answer within 30 seconds
};

// A soft-limit alert: a suggestion for staff, never an automatic decision.
export type Alert = {
  key: string; // which alert, so staff can mark it "Noted"
  kind: "check" | "rest" | "time-up";
  message: string;
};

export type Ride = {
  session_id: number; // the ride's number, for the link to its report
  started_at: string; // when the ride started, in UTC, e.g. "2026-12-14T11:20:00+00:00"
  ended_at: string | null; // null while the ride goes on
  stop_reason: StopReason | null;
  max_duration_min: number;
  exertion_ceiling: ExertionLevel;
  mood_before: MoodLevel | null; // null until the rider answers
  mood_after: MoodLevel | null;
  asking_mood: MoodMoment | null; // the mood question on the rider's screen right now
  asking_exertion: boolean; // true while "How hard does this feel?" is showing
  exertion: ExertionAnswer[]; // oldest first
  alerts: Alert[]; // the ones staff haven't marked "Noted" yet
};

// Staff buttons send a POST to /rooms/CODE/<path>. The backend answers with
// the updated ride, so the panel can show the change at once. null if it failed.
export async function postToRoom(code: string, path: string, body?: object): Promise<Ride | null> {
  try {
    const response = await fetch(`${apiUrl()}/rooms/${code}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null; // the backend can't be reached
  }
}

// How long after the start something happened, in seconds.
export function secondsIntoRide(ride: Ride, moment: string): number {
  const seconds = (new Date(moment).getTime() - new Date(ride.started_at).getTime()) / 1000;
  return Math.max(0, Math.floor(seconds));
}

// 75 seconds -> "01:15".
export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
