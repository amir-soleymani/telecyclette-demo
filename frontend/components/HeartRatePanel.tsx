"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  bluetoothIsAvailable,
  connectHeartRateSensor,
  type SensorConnection,
} from "@/lib/bluetooth";
import {
  estimatedMaxHeartRate,
  nextSimulatedBpm,
  percentOfMax,
  readHeartRate,
} from "@/lib/heartRate";
import { postToRoom } from "@/lib/ride";
import { card } from "@/lib/ui";

// The optional heart-rate sensor on the staff panel. Off by default: the
// rider's own exertion answers are the main signal (beta-blockers keep heart
// rate low), so heart rate is only shown as supporting information. The choice
// of sensor sits in the page's "Settings" section (`settings`, see CadencePanel
// for how that works); the number only appears once a sensor is chosen.

type Source = "none" | "simulator" | "bluetooth";
type SensorStatus = "not-connected" | "connecting" | "connected" | "lost" | "failed";

const SAVE_EVERY_MS = 10_000; // a sample in the database every 10 seconds is plenty
const NO_SIGNAL_AFTER_MS = 5_000; // no new value for 5 s: don't show an old number

export default function HeartRatePanel({
  code,
  age,
  settings,
}: {
  code: string;
  age: string;
  settings: HTMLElement | null; // null: the place isn't on the page yet
}) {
  const [source, setSource] = useState<Source>("none");
  const [bpm, setBpm] = useState<number | null>(null);
  const [target, setTarget] = useState(70); // the simulator's slider
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>("not-connected");
  const [sensorName, setSensorName] = useState("");
  const sensor = useRef<SensorConnection | null>(null);
  const lastValueAt = useRef(0);

  // The simulator: once per second, move towards the slider's value.
  useEffect(() => {
    if (source !== "simulator") return;
    const timer = setInterval(() => {
      setBpm((current) => nextSimulatedBpm(current ?? target, target));
    }, 1000);
    return () => clearInterval(timer);
  }, [source, target]);

  // A real sensor: hide the number if no new value arrives for a few seconds.
  useEffect(() => {
    if (source !== "bluetooth") return;
    const timer = setInterval(() => {
      if (Date.now() - lastValueAt.current > NO_SIGNAL_AFTER_MS) setBpm(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [source]);

  // Save the latest value every 10 seconds, and say whether it is simulated.
  // A ref lets the timer read it.
  const latest = useRef({ bpm, simulated: false });
  useEffect(() => {
    latest.current = { bpm, simulated: source === "simulator" };
  }, [bpm, source]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (latest.current.bpm !== null) postToRoom(code, "hr", latest.current);
    }, SAVE_EVERY_MS);
    return () => clearInterval(timer);
  }, [code]);

  // Hang up on the sensor when the panel closes (for example when the ride ends).
  useEffect(() => () => sensor.current?.disconnect(), []);

  function disconnectSensor() {
    sensor.current?.disconnect();
    sensor.current = null;
    setSensorStatus("not-connected");
  }

  function chooseSource(newSource: Source) {
    disconnectSensor();
    setBpm(null);
    setSource(newSource);
  }

  async function connectSensor() {
    disconnectSensor();
    setSensorStatus("connecting");
    try {
      sensor.current = await connectHeartRateSensor(
        (data) => {
          lastValueAt.current = Date.now();
          setBpm(readHeartRate(data));
        },
        () => {
          sensor.current = null;
          setSensorStatus("lost");
        },
      );
      setSensorName(sensor.current.name);
      setSensorStatus("connected");
    } catch (error) {
      console.warn("Could not connect the heart-rate sensor:", error);
      setSensorStatus("failed");
    }
  }

  const ageNumber = Number(age);
  const hasAge = age !== "" && ageNumber > 0;

  const controls = (
    <div className="flex flex-col gap-3 text-base">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-semibold">Heart-rate sensor (optional)</legend>
        <SourceChoice value="none" chosen={source} onChoose={chooseSource}>
          No heart-rate sensor
        </SourceChoice>
        <SourceChoice value="simulator" chosen={source} onChoose={chooseSource}>
          Heart-rate simulator (for testing)
        </SourceChoice>
        <SourceChoice value="bluetooth" chosen={source} onChoose={chooseSource}>
          Bluetooth heart-rate strap
        </SourceChoice>
      </fieldset>

      {source === "simulator" && (
        <label className="flex flex-col gap-2">
          Simulated heart rate: {target} bpm
          <input
            type="range"
            min={50}
            max={180}
            step={5}
            value={target}
            onChange={(event) => setTarget(Number(event.target.value))}
            className="w-full max-w-md accent-brand"
          />
        </label>
      )}

      {source === "bluetooth" && (
        <BluetoothControls
          status={sensorStatus}
          sensorName={sensorName}
          onConnect={connectSensor}
          onDisconnect={disconnectSensor}
        />
      )}
    </div>
  );

  return (
    <>
      {settings && createPortal(controls, settings)}

      {source !== "none" && (
        <div className={`flex flex-col gap-3 text-lg ${card}`}>
          <h3 className="text-xl font-extrabold">Heart rate (supporting information)</h3>
          {/* Always next to the number, on purpose. */}
          <p className="rounded-2xl bg-brand-soft px-4 py-3 text-base font-semibold">
            Unreliable if on beta-blockers or similar medications. The rider&rsquo;s own answers
            come first.
          </p>
          <p>
            Now: <strong className="text-5xl font-bold tabular-nums">{bpm ?? "–"}</strong> bpm
          </p>
          {source === "simulator" && (
            <p className="text-base text-muted">From the simulator, not a sensor.</p>
          )}
          {source === "bluetooth" && sensorStatus !== "connected" && (
            <p role="alert" className="font-bold text-danger">
              No heart-rate sensor connected. Open Settings below to connect it.
            </p>
          )}
          {hasAge ? (
            <p>
              Estimated maximum (208 − 0.7 × age {ageNumber}):{" "}
              <strong>{estimatedMaxHeartRate(ageNumber)} bpm</strong>
              {bpm !== null && <> · now {percentOfMax(bpm, ageNumber)}% of it</>}
            </p>
          ) : (
            <p>No age was entered before the ride, so there is no estimated maximum.</p>
          )}
        </div>
      )}
    </>
  );
}

type SourceChoiceProps = {
  value: Source;
  chosen: Source;
  onChoose: (source: Source) => void;
  children: string;
};

function SourceChoice({ value, chosen, onChoose, children }: SourceChoiceProps) {
  return (
    <label className="flex items-center gap-3">
      <input
        type="radio"
        name="heart-rate-source"
        value={value}
        checked={chosen === value}
        onChange={() => onChoose(value)}
        className="size-5 accent-brand"
      />
      {children}
    </label>
  );
}

const SENSOR_TEXT: Record<SensorStatus, string> = {
  "not-connected": "No sensor connected. Put the strap on the rider, then connect it.",
  connecting: "Connecting to the sensor…",
  connected: "", // filled in with the sensor's name below
  lost: "The sensor was disconnected. Check the strap, then connect it again.",
  failed: "Could not connect the sensor. Check the strap is on and try again.",
};

function BluetoothControls({
  status,
  sensorName,
  onConnect,
  onDisconnect,
}: {
  status: SensorStatus;
  sensorName: string;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  if (!bluetoothIsAvailable()) {
    return (
      <p>
        Bluetooth sensors work in Chrome or Edge on a computer. Please open this page there, or use
        the simulator.
      </p>
    );
  }

  const buttonClass =
    "self-start rounded-2xl bg-brand px-8 py-4 text-xl font-bold text-white hover:bg-brand-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand";

  return (
    <div className="flex flex-col gap-4">
      <p role="status">
        {status === "connected" ? `Connected to ${sensorName}.` : SENSOR_TEXT[status]}
      </p>
      {status === "connected" ? (
        <button type="button" onClick={onDisconnect} className={buttonClass}>
          Disconnect heart-rate sensor
        </button>
      ) : (
        <button
          type="button"
          onClick={onConnect}
          disabled={status === "connecting"}
          className={buttonClass}
        >
          Connect heart-rate sensor
        </button>
      )}
    </div>
  );
}
