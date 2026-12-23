"use client";

import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";
import { EXERTION_LABELS, type ExertionLevel } from "@/lib/exertion";
import AlertPanel from "@/components/AlertPanel";
import CadencePanel from "@/components/CadencePanel";
import ConnectionPanel, { type RoomConnection } from "@/components/ConnectionPanel";
import ExertionPanel from "@/components/ExertionPanel";
import HeartRatePanel from "@/components/HeartRatePanel";
import StopPanel from "@/components/StopPanel";
import { card, outlineButton } from "@/lib/ui";
import { MOOD_LABELS, type MoodLevel } from "@/lib/mood";
import { formatTime, postToRoom, type Ride } from "@/lib/ride";

// The staff panel for one ride, in three steps. Before the ride: staff check
// the call and choose the soft limits, then press "Start the ride". The ride is saved in the database and a timer starts.
// The limits only lead to suggestions on this panel (AlertPanel); they never
// stop the ride by themselves.

type Status = "loading" | "ready" | "starting" | "failed";

const DURATION_CHOICES = [10, 15, 20, 30, 45, 60];
const CEILING_CHOICES: ExertionLevel[] = [3, 4, 5];

type RideSetupProps = {
  code: string;
  links: (large: boolean) => React.ReactNode; // the session code and links, large while setting up
  testTools: React.ReactNode;
};

export default function RideSetup({ code, links, testTools }: RideSetupProps) {
  const [ride, setRide] = useState<Ride | null>(null);
  const [connection, setConnection] = useState<RoomConnection | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [maxDuration, setMaxDuration] = useState(20);
  const [ceiling, setCeiling] = useState<ExertionLevel>(4);
  const [age, setAge] = useStoredAge(code);
  // The place inside "Settings" where the pedaling and heart-rate panels put
  // their controls during the ride. React hands us the real element (setSensorSettings).
  const [sensorSettings, setSensorSettings] = useState<HTMLElement | null>(null);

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

  // The page follows the ride in three steps: set up, ride, after. Which step
  // it is comes from the saved ride itself (not started, running, ended), so a
  // reload always opens the right one.
  const step: Step = !ride ? "setup" : ride.ended_at ? "after" : "ride";

  return (
    <section aria-labelledby="ride-heading" className="flex flex-col gap-6">
      <h2 id="ride-heading" className="sr-only">
        Ride
      </h2>
      <StepIndicator step={step} />
      {status === "loading" && <p className="text-lg">Loading…</p>}
      {status === "failed" && (
        <p role="alert" className="text-lg text-danger">
          Could not reach the backend. Please reload the page.
        </p>
      )}
      {step === "after" && links(false)}

      {/* One layout for all three steps. Left: what is happening. Right: what
          staff can do; on a laptop it stays in view while the left side
          scrolls ("sticky"), so the red flags are always one tap away.
          The pedaling panel keeps the same place from "Set up" to "Ride", so
          React keeps it (and a connected Bluetooth sensor) when the ride starts. */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="flex flex-col gap-6">
          {step === "setup"
            ? (status === "ready" || status === "starting") && (
                <form
                  onSubmit={startRide}
                  className={`flex flex-col items-start gap-5 text-lg ${card}`}
                >
                  <h3 className="text-xl font-extrabold">Check the call</h3>
                  {connection && <ConnectionPanel connection={connection} />}
                  <p className="text-base text-muted">
                    Both lines should be green before you start. You can start without the
                    companion, for example to test the pedaling.
                  </p>
                  <h3 className="mt-2 text-xl font-extrabold">Safety limits</h3>
                  <div className="flex flex-wrap gap-5">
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
                        level === 5
                          ? "Very hard (only after two in a row)"
                          : EXERTION_LABELS[level],
                      ])}
                    />
                  </div>
                  <label className="flex flex-col gap-2">
                    Rider&rsquo;s age (optional, for the heart-rate estimate)
                    <input
                      type="number"
                      inputMode="numeric"
                      min={40}
                      max={110}
                      value={age}
                      onChange={(event) => setAge(event.target.value)}
                      className="w-32 rounded-xl border-2 border-ink bg-card px-4 py-2.5 text-xl"
                    />
                  </label>
                  <p className="text-base text-muted">
                    The age stays on this computer only. It is not saved in the database.
                  </p>
                  <button
                    type="submit"
                    disabled={status === "starting"}
                    className="rounded-2xl bg-go px-8 py-4 text-xl font-bold text-white hover:bg-go-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-go"
                  >
                    Start the ride
                  </button>
                </form>
              )
            : ride && (
                <div
                  className={`flex flex-wrap items-start justify-between gap-x-10 gap-y-5 ${card}`}
                >
                  <RideTimer ride={ride} age={age} />
                  {connection && step === "ride" && (
                    <div className="min-w-60 flex-1">
                      <ConnectionPanel connection={connection} />
                    </div>
                  )}
                </div>
              )}
          {/* Pedaling and exertion side by side, like two dials. After the
              ride the pedaling panel closes and its sensor hangs up. */}
          <div className={`grid items-start gap-6 ${step === "ride" ? "md:grid-cols-2" : ""}`}>
            {step !== "after" && (
              <CadencePanel code={code} settings={step === "ride" ? sensorSettings : undefined} />
            )}
            {ride && (
              <div className={card}>
                <ExertionPanel code={code} ride={ride} onChange={setRide} />
              </div>
            )}
          </div>
          {step === "ride" && (
            <>
              <HeartRatePanel code={code} age={age} settings={sensorSettings} />
              {/* Everything staff rarely need during the ride, closed until they open it. */}
              <details className={card}>
                <summary className="cursor-pointer text-xl font-extrabold">
                  Settings{" "}
                  <span className="text-base font-normal text-muted">
                    links, sensors and test tools
                  </span>
                </summary>
                <div className="mt-5 flex flex-col gap-6">
                  <div ref={setSensorSettings} className="flex flex-col gap-6" />
                  {links(false)}
                  {testTools}
                </div>
              </details>
            </>
          )}
        </div>

        <div className={`flex flex-col gap-6 ${step === "ride" ? "lg:sticky lg:top-6" : ""}`}>
          {step === "setup" && links(true)}
          {ride && step === "ride" && <AlertPanel code={code} ride={ride} onChange={setRide} />}
          {ride && (
            <div className={card}>
              <StopPanel code={code} ride={ride} onChange={setRide} />
            </div>
          )}
          {ride && (
            <div className={card}>
              <MoodPanel code={code} ride={ride} onChange={setRide} />
            </div>
          )}
        </div>
      </div>
      {step !== "ride" && testTools}
    </section>
  );
}

type Step = "setup" | "ride" | "after";

const STEPS: [Step, string][] = [
  ["setup", "Set up"],
  ["ride", "Ride"],
  ["after", "After"],
];

// "1 Set up · 2 Ride · 3 After", with the current step filled in. aria-current
// tells screen readers which step is the current one.
function StepIndicator({ step }: { step: Step }) {
  const current = STEPS.findIndex(([key]) => key === step);
  return (
    <ol aria-label="Steps" className="flex flex-wrap items-center gap-3 text-lg">
      {STEPS.map(([key, label], index) => (
        <li
          key={key}
          aria-current={index === current ? "step" : undefined}
          className={`flex items-center gap-2 rounded-full px-4 py-1.5 font-bold ${
            index === current
              ? "bg-brand text-white"
              : index < current
                ? "bg-brand-soft text-brand"
                : "bg-card text-muted ring-1 ring-line"
          }`}
        >
          <span aria-hidden="true">{index < current ? "✓" : index + 1}</span>
          {label}
        </li>
      ))}
    </ol>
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
        <strong className="block text-8xl leading-none font-extrabold tabular-nums">
          {formatTime(elapsedSeconds)}
        </strong>{" "}
        of {ride.max_duration_min} minutes
      </p>
      <div className="text-base">
        <p>
          Suggest a rest above: <strong>{EXERTION_LABELS[ride.exertion_ceiling]}</strong>
        </p>
        {age && (
          <p>
            Rider&rsquo;s age: <strong>{age}</strong>
          </p>
        )}
      </div>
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

  const buttonClass = outlineButton;

  return (
    <div className="flex flex-col gap-2 text-lg">
      <h3 className="text-xl font-extrabold">Mood</h3>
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
        // Once both answers are in, there is nothing left to ask.
        !ride.mood_after && (
          <button
            type="button"
            onClick={() => post("ask-mood", { moment: ride.mood_before ? "after" : "before" })}
            className={buttonClass}
          >
            {ride.mood_before ? "Ask how they feel now (after)" : "Ask how they feel (before)"}
          </button>
        )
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
        className="rounded-xl border-2 border-ink bg-card px-4 py-2.5 text-xl"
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
