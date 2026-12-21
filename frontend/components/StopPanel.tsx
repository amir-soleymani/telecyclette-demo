"use client";

import Link from "next/link";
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
      <div className="flex flex-col gap-4">
        <p className="text-xl font-semibold">
          The ride has ended. Reason: {STOP_LABELS[ride.stop_reason!]}.
        </p>
        <Link
          href={`/reports/${ride.session_id}`}
          className="self-start rounded-2xl bg-brand px-8 py-4 text-xl font-bold text-white hover:bg-brand-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand"
        >
          Open the session report
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={() => stop("finished")}
        className="w-full rounded-2xl bg-go px-8 py-4 text-xl font-bold text-white hover:bg-go-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-go"
      >
        Finish the ride
      </button>

      {/* A fieldset groups the buttons; screen readers read the legend first. */}
      <fieldset className="flex flex-col gap-3 rounded-2xl border-2 border-danger p-4">
        <legend className="px-2 text-lg font-extrabold text-danger">
          Red flags: one tap stops the ride
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {RED_FLAGS.map((reason) => (
            <button
              key={reason}
              type="button"
              onClick={() => stop(reason)}
              className="min-h-12 rounded-xl bg-danger px-3 py-2 text-base leading-tight font-bold text-white hover:bg-danger-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-danger"
            >
              {STOP_LABELS[reason]}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
