"use client";

import { EXERTION_LABELS } from "@/lib/exertion";
import {
  formatTime,
  postToRoom,
  secondsIntoRide,
  type ExertionAnswer,
  type Ride,
} from "@/lib/ride";

// The staff view of the exertion check-ins: the latest answer in large text,
// then every answer so far with its time into the ride. The rider is asked by
// itself every 3 minutes; staff can also ask now.
export default function ExertionPanel({
  code,
  ride,
  onChange,
}: {
  code: string;
  ride: Ride;
  onChange: (ride: Ride) => void;
}) {
  const answered = ride.exertion.filter((answer) => answer.level !== null);
  const latest = answered.at(-1); // the last one, or undefined if there is none

  async function askNow() {
    const updated = await postToRoom(code, "ask-exertion");
    if (updated) onChange(updated);
  }

  return (
    <div className="flex flex-col gap-3 text-lg">
      <h3 className="text-xl font-bold">How hard it feels (exertion)</h3>
      <p>
        Latest:{" "}
        {latest ? (
          <>
            <strong className="text-3xl">{EXERTION_LABELS[latest.level!]}</strong> at{" "}
            {formatTime(secondsIntoRide(ride, latest.at))}
          </>
        ) : (
          "no answer yet"
        )}
      </p>
      <p>The rider is asked every 3 minutes. The question goes away after 30 seconds.</p>

      {ride.exertion.length > 0 && (
        // An ordered list: screen readers say "list, 3 items", which helps.
        <ol aria-label="All check-ins" className="flex flex-col gap-1">
          {ride.exertion.map((answer) => (
            <li key={answer.at}>{checkInText(ride, answer)}</li>
          ))}
        </ol>
      )}

      <p role="status">
        {ride.asking_exertion ? "The rider is being asked how hard it feels." : ""}
      </p>
      {!ride.asking_exertion && !ride.asking_mood && !ride.ended_at && (
        <button
          type="button"
          onClick={askNow}
          className="self-start rounded-xl border-2 border-blue-800 px-6 py-3 text-lg font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-blue-800"
        >
          Ask how hard it feels now
        </button>
      )}
    </div>
  );
}

// e.g. "06:00 Hard" or "09:00 no answer".
function checkInText(ride: Ride, answer: ExertionAnswer): string {
  const time = formatTime(secondsIntoRide(ride, answer.at));
  return `${time} ${answer.level ? EXERTION_LABELS[answer.level] : "no answer"}`;
}
