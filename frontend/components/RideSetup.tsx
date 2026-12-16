"use client";

import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";
import { EXERTION_LABELS, type ExertionLevel } from "@/lib/exertion";
import AlertPanel from "@/components/AlertPanel";
import ConnectionPanel, { type RoomConnection } from "@/components/ConnectionPanel";
import ExertionPanel from "@/components/ExertionPanel";
import HeartRatePanel from "@/components/HeartRatePanel";
import StopPanel from "@/components/StopPanel";
import { MOOD_LABELS, type MoodLevel } from "@/lib/mood";
import { formatTime, postToRoom, type Ride } from "@/lib/ride";

// Before the ride: staff choose the soft limits (PLAN.md 4.3), then press
// "Start the ride". The ride is saved in the database and a timer starts.
// The limits only lead to suggestions on this panel (AlertPanel); they never
// stop the ride by themselves.

type Status = "loading" | "ready" | "starting" | "failed";

const DURATION_CHOICES = [10, 15, 20, 30, 45, 60];
const CEILING_CHOICES: ExertionLevel[] = [3, 4, 5];

export default function RideSetup({ code }: { code: string }) {
  const [ride, setRide] = useState<Ride | null>(null);
  const [connection, setConnection] = useState<RoomConnection | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [maxDuration, setMaxDuration] = useState(20);
  const [ceiling, setCeiling] = useState<ExertionLevel>(4);
  const [age, setAge] = useStoredAge(code);

  // Ask the backend about the ride now, and again every 2 seconds, to see the
  // rider's answers. (This is called "polling". It is simpler than listening on
  // the WebSocket, and a few seconds' delay is fine here.) It also shows the
  // timer straight away if the ride already started and the page was reloaded.
  useEffect(() => {
    let stopped = false;
    function check() {
      fetch(`${apiUrl()}/rooms/${code}`)
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then((room) => {
          if (stopped) return;
          setRide(room.ride);
          setConnection(room.connection);
          setStatus((current) => (current === "starting" ? current : "ready"));
        })
        .catch(() => {
          if (!stopped) setStatus("failed");
        });
    }
    check();
    const timer = setInterval(check, 2000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [code]);

  async function startRide(event: React.FormEvent) {
    event.preventDefault(); // stop the browser from reloading the page
    setStatus("starting");
    try {
      const response = await fetch(`${apiUrl()}/rooms/${code}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ max_duration_min: maxDuration, exertion_ceiling: ceiling }),
      });
      if (!response.ok) throw new Error(`The backend answered ${response.status}`);
      setRide(await response.json());
      setStatus("ready");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <section aria-labelledby="ride-heading" className="flex flex-col gap-6">
      <h2 id="ride-heading" className="text-2xl font-bold">
        Ride
      </h2>
      {status === "loading" && <p className="text-lg">Loading…</p>}
      {status === "failed" && (
        <p role="alert" className="text-lg text-red-800">
          Could not reach the backend. Please reload the page.
        </p>
      )}
      {ride ? (
        <>
          <AlertPanel code={code} ride={ride} onChange={setRide} />
          <RideTimer ride={ride} age={age} />
          {connection && !ride.ended_at && <ConnectionPanel connection={connection} />}
          <StopPanel code={code} ride={ride} onChange={setRide} />
          <MoodPanel code={code} ride={ride} onChange={setRide} />
          <ExertionPanel code={code} ride={ride} onChange={setRide} />
          {/* Only during the ride: when it ends, the panel closes and the sensor hangs up. */}
          {!ride.ended_at && <HeartRatePanel code={code} age={age} />}
        </>
      ) : (
        (status === "ready" || status === "starting") && (
          <>
            {/* Before the start too, to check the call works before riding. */}
            {connection && <ConnectionPanel connection={connection} />}
            <form onSubmit={startRide} className="flex flex-col items-start gap-6 text-lg">
            <Choice
              label="Longest ride time"
              value={maxDuration}
              onChange={setMaxDuration}
              options={DURATION_CHOICES.map((minutes) => [minutes, `${minutes} minutes`])}
            />
            <Choice
              label="Suggest a rest if the rider answers above"
              value={ceiling}
              onChange={(level) => setCeiling(level as ExertionLevel)}
              options={CEILING_CHOICES.map((level) => [
                level,
                level === 5 ? "Very hard (only after two in a row)" : EXERTION_LABELS[level],
              ])}
            />
            <label className="flex flex-col gap-2">
              Rider&rsquo;s age (optional, for the heart-rate estimate)
              <input
                type="number"
                inputMode="numeric"
                min={40}
                max={110}
                value={age}
                onChange={(event) => setAge(event.target.value)}
                className="w-32 rounded-lg border-2 border-gray-900 px-4 py-3 text-xl"
              />
            </label>
            <p>The age stays on this computer only. It is not saved in the database.</p>
            <button
              type="submit"
              disabled={status === "starting"}
              className="rounded-xl bg-green-800 px-8 py-4 text-xl font-semibold text-white hover:bg-green-900 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-green-800"
            >
              Start the ride
            </button>
          </form>
          </>
        )
      )}
    </section>
  );
}

// Shows how long the ride has lasted, and the limits chosen before it.
function RideTimer({ ride, age }: { ride: Ride; age: string }) {
  const startedAt = new Date(ride.started_at).getTime();
  const [now, setNow] = useState(() => Date.now());

  // Update the clock once per second.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Once the ride has ended, the clock stops at the end time.
  const until = ride.ended_at ? new Date(ride.ended_at).getTime() : now;
  // Math.max: never show a negative time if this computer's clock is a little behind.
  const elapsedSeconds = Math.max(0, Math.floor((until - startedAt) / 1000));

  return (
    <div className="flex flex-col gap-3 text-lg">
      <p>
        Ride time:{" "}
        <strong className="text-5xl font-bold tabular-nums">{formatTime(elapsedSeconds)}</strong> of{" "}
        {ride.max_duration_min} minutes
      </p>
      <p>
        Suggest a rest above: <strong>{EXERTION_LABELS[ride.exertion_ceiling]}</strong>
      </p>
      {age && (
        <p>
          Rider&rsquo;s age: <strong>{age}</strong>
        </p>
      )}
    </div>
  );
}

// The mood answers, and buttons to ask the "after" question or take a question away.
function MoodPanel({
  code,
  ride,
  onChange,
}: {
  code: string;
  ride: Ride;
  onChange: (ride: Ride) => void;
}) {
  async function post(path: string, body?: object) {
    const updated = await postToRoom(code, path, body);
    if (updated) onChange(updated); // show the change at once, without waiting for the next check
  }

  const buttonClass =
    "self-start rounded-xl border-2 border-blue-800 px-6 py-3 text-lg font-semibold text-blue-800 hover:bg-blue-50 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-blue-800";

  return (
    <div className="flex flex-col gap-3 text-lg">
      <h3 className="text-xl font-bold">Mood</h3>
      <p>Before the ride: {moodText(ride.mood_before)}</p>
      <p>After the ride: {moodText(ride.mood_after)}</p>
      {/* role="status": screen readers announce it when the question changes. */}
      <p role="status">
        {ride.asking_mood
          ? `The rider is being asked how they feel (${ride.asking_mood} the ride).`
          : ""}
      </p>
      {ride.asking_mood ? (
        <button type="button" onClick={() => post("close-question")} className={buttonClass}>
          Take the question away
        </button>
      ) : (
        <button
          type="button"
          onClick={() => post("ask-mood", { moment: ride.mood_before ? "after" : "before" })}
          className={buttonClass}
        >
          {ride.mood_before ? "Ask how they feel now (after)" : "Ask how they feel (before)"}
        </button>
      )}
    </div>
  );
}

function moodText(mood: MoodLevel | null): string {
  return mood ? `${MOOD_LABELS[mood]} (${mood} of 5)` : "no answer yet";
}

type ChoiceProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  options: [number, string][]; // [value, text shown]
};

// A drop-down list. A fixed list of sensible values is quicker and safer than typing.
function Choice({ label, value, onChange, options }: ChoiceProps) {
  return (
    <label className="flex flex-col gap-2">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="rounded-lg border-2 border-gray-900 bg-white px-4 py-3 text-xl"
      >
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

// The age is personal data that the database doesn't need, so it stays in this
// browser tab only ("sessionStorage" is a small store that the browser clears
// when the tab is closed). Keeping it there means a page reload doesn't lose it.
function useStoredAge(code: string): [string, (age: string) => void] {
  const key = `ridealong-age-${code}`;
  const [age, setAgeState] = useState("");

  useEffect(() => {
    // Read once in the browser (sessionStorage doesn't exist on the server).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAgeState(sessionStorage.getItem(key) ?? "");
  }, [key]);

  function setAge(newAge: string) {
    setAgeState(newAge);
    sessionStorage.setItem(key, newAge);
  }

  return [age, setAge];
}
