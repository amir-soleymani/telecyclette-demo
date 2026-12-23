"use client";

import { outlineButton } from "@/lib/ui";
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
      <h3 className="text-xl font-extrabold">How hard it feels (exertion)</h3>
      <p>
        Latest:{" "}
        {latest ? (
          <>
            <strong className="block text-6xl leading-tight font-extrabold">
              {EXERTION_LABELS[latest.level!]}
            </strong>{" "}
            at {formatTime(secondsIntoRide(ride, latest.at))}
          </>
        ) : (
          "no answer yet"
        )}
      </p>
      <p className="text-base text-muted">
        The rider is asked every 3 minutes. The question goes away after 30 seconds.
      </p>

      {ride.exertion.length > 0 && (
        // An ordered list: screen readers say "list, 3 items", which helps.
        <ol aria-label="All check-ins" className="flex flex-wrap gap-2 text-base">
          {ride.exertion.map((answer) => (
            <li key={answer.at} className="rounded-full bg-canvas px-3 py-1">
              {checkInText(ride, answer)}
            </li>
          ))}
        </ol>
      )}

      <p role="status">
        {ride.asking_exertion ? "The rider is being asked how hard it feels." : ""}
      </p>
      {!ride.asking_exertion && !ride.asking_mood && !ride.ended_at && (
        <button type="button" onClick={askNow} className={outlineButton}>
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
