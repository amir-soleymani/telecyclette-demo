"use client";

import { postToRoom, type Ride } from "@/lib/ride";
import { RED_FLAGS, STOP_LABELS, type StopReason } from "@/lib/stop";

// How staff end the ride. A normal "Finish", or a red flag: one tap on the
// reason stops the ride at once on all three screens and saves the reason.
// There is no "Are you sure?" on purpose: stopping is always the safe
// direction, and every second counts.
export default function StopPanel({
  code,
  ride,
  onChange,
}: {
  code: string;
  ride: Ride;
  onChange: (ride: Ride) => void;
}) {
  async function stop(reason: StopReason) {
    const updated = await postToRoom(code, "stop", { reason });
    if (updated) onChange(updated);
  }

  if (ride.ended_at) {
    return (
      <p className="rounded-xl border-4 border-gray-900 p-4 text-xl font-semibold">
        The ride has ended. Reason: {STOP_LABELS[ride.stop_reason!]}.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <button
        type="button"
        onClick={() => stop("finished")}
        className="self-start rounded-xl bg-green-800 px-8 py-4 text-xl font-semibold text-white hover:bg-green-900 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-green-800"
      >
        Finish the ride
      </button>

      {/* A fieldset groups the buttons; screen readers read the legend first. */}
      <fieldset className="flex flex-col gap-3 rounded-xl border-4 border-red-800 p-4">
        <legend className="px-2 text-xl font-bold text-red-800">
          Stop now: red flags (one tap stops the ride)
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {RED_FLAGS.map((reason) => (
            <button
              key={reason}
              type="button"
              onClick={() => stop(reason)}
              className="min-h-14 rounded-xl bg-red-800 px-4 py-3 text-lg font-semibold text-white hover:bg-red-900 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-red-800"
            >
              {STOP_LABELS[reason]}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
