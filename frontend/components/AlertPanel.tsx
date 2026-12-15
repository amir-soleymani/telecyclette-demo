"use client";

import { postToRoom, type Ride } from "@/lib/ride";

// Soft-limit alerts at the top of the staff panel. They suggest, they don't
// decide: nothing changes for the rider. Staff press "Noted" once they've
// seen it; that is saved, so the report can show the alert was seen.
export default function AlertPanel({
  code,
  ride,
  onChange,
}: {
  code: string;
  ride: Ride;
  onChange: (ride: Ride) => void;
}) {
  async function noted(key: string) {
    const updated = await postToRoom(code, "alerts/noted", { key });
    if (updated) onChange(updated);
  }

  return (
    // role="alert": screen readers read a new alert out straight away. The box
    // is always on the page (empty when there is nothing), because a region
    // that appears later may not be announced. "sticky top-0" keeps it at the
    // top of the window even when staff have scrolled down to the cadence.
    <div
      role="alert"
      aria-label="Suggestions for staff"
      className="sticky top-0 z-10 flex flex-col gap-3"
    >
      {ride.alerts.map((alert) => (
        <div
          key={alert.key}
          className="flex flex-col gap-3 rounded-xl border-4 border-amber-600 bg-amber-50 p-4 text-lg text-gray-900"
        >
          <p>
            <strong>{alert.kind === "rest" ? "Suggestion: rest" : "Suggestion: finish"}.</strong>{" "}
            {alert.message}
          </p>
          <button
            type="button"
            onClick={() => noted(alert.key)}
            className="self-start rounded-xl bg-gray-900 px-6 py-3 text-lg font-semibold text-white hover:bg-black focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-gray-900"
          >
            Noted
          </button>
        </div>
      ))}
    </div>
  );
}
