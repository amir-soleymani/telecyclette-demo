"use client";

import { postToRoom, type Alert, type Ride } from "@/lib/ride";

const TITLES: Record<Alert["kind"], string> = {
  check: "Please check on the rider",
  rest: "Suggestion: rest",
  "time-up": "Suggestion: finish",
};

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
    // that appears later may not be announced. It sits at the top of
    // the right-hand column, which stays in view while staff scroll. The negative
    // margin takes back the column's gap while the box is empty.
    <div
      role="alert"
      aria-label="Suggestions for staff"
      className="flex flex-col gap-3 empty:-mb-6"
    >
      {ride.alerts.map((alert) => (
        <div
          key={alert.key}
          className="flex flex-col gap-3 rounded-3xl border-2 border-amber-600 bg-amber-50 p-5 text-lg text-ink"
        >
          <p>
            <strong>{TITLES[alert.kind]}.</strong> {alert.message}
          </p>
          <button
            type="button"
            onClick={() => noted(alert.key)}
            className="self-start rounded-2xl bg-ink px-6 py-3 text-lg font-semibold text-white hover:bg-black focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ink"
          >
            Noted
          </button>
        </div>
      ))}
    </div>
  );
}
