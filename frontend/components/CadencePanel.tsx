"use client";

import { card } from "@/lib/ui";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { bluetoothIsAvailable, connectCadenceSensor, type SensorConnection } from "@/lib/bluetooth";
import {
  nextSimulatedRpm,
  sensorRpm,
  START_STATE,
  updateSensorState,
  type SensorState,
} from "@/lib/cadence";
import { postToRoom } from "@/lib/ride";
import { useStaffRoom, type StaffRoomStatus } from "@/lib/useStaffRoom";

type Source = "simulator" | "bluetooth";
type SensorStatus = "not-connected" | "connecting" | "connected" | "lost" | "failed";

const MAX_RPM = 120;
// A sample in the database every 10 seconds is enough for the report's chart.
const SAVE_EVERY_MS = 10_000;
const RPM_STEP = 5;

const ROOM_TEXT: Record<StaffRoomStatus, string> = {
  connecting: "Connecting to the session…",
  connected: "Sending the pedaling speed to the companion and the rider.",
  "room-not-found": "This session code doesn't exist. Please create a new session.",
  disconnected: "The connection to the session was lost. Please reload the page.",
};

// Where the rider's pedaling speed comes from, and what it is right now. The
// staff laptop sits next to the bike, so the sensor connects to it (this keeps
// the rider's screen simple). The value is sent to the companion and the rider.
//
// During the ride only the number matters, so the controls move to the page's
// closed "Settings" section: `settings` is that place in the page. A React
// "portal" draws them there while they still belong to this panel, so the
// connected sensor and the chosen speed are kept. Without `settings` (while
// setting up) the controls are shown right here.
export default function CadencePanel({
  code,
  settings,
}: {
  code: string;
  settings?: HTMLElement | null; // null: the place isn't on the page yet
}) {
  const [source, setSource] = useState<Source>("simulator");
  const [rpm, setRpm] = useState(0); // what is shown and sent
  const [target, setTarget] = useState(0); // the simulator's slider
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>("not-connected");
  const [sensorName, setSensorName] = useState("");

  // Refs hold things the timers and Bluetooth events need, without re-rendering.
  const sensorState = useRef<SensorState>(START_STATE);
  const sensor = useRef<SensorConnection | null>(null);

  const roomStatus = useStaffRoom(code, rpm);

  // Once per second, work out the cadence to show.
  useEffect(() => {
    const timer = setInterval(() => {
      if (source === "simulator") {
        setRpm((current) => nextSimulatedRpm(current, target));
      } else {
        // Drops to 0 when the sensor has reported no pedal turn for a while.
        setRpm(sensorRpm(sensorState.current, Date.now()));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [source, target]);

  // Simulator: the Up and Down arrow keys change the speed from anywhere on
  // the page. Not while a form field has focus, because the slider and the
  // radio buttons use the arrow keys themselves.
  useEffect(() => {
    if (source !== "simulator") return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement) return;
      const change = { ArrowUp: RPM_STEP, ArrowDown: -RPM_STEP }[event.key];
      if (change === undefined) return;
      event.preventDefault(); // don't scroll the page
      setTarget((current) => Math.min(MAX_RPM, Math.max(0, current + change)));
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [source]);

  // Every 10 seconds, save the cadence for the session report. The backend only
  // accepts it while the ride is running (before "Start the ride" and after the
  // end it answers 409 "Conflict", and nothing is saved). A ref lets the timer
  // read the newest value.
  // Each sample says whether it is simulated, so pretend pedaling can never pass
  // for a real measurement. Without a connected sensor there is nothing to save:
  // a 0 would wrongly say that the rider stopped.
  const hasValue = source === "simulator" || sensorStatus === "connected";
  const latest = useRef({ rpm, simulated: true, hasValue });
  useEffect(() => {
    latest.current = { rpm, simulated: source === "simulator", hasValue };
  }, [rpm, source, hasValue]);
  useEffect(() => {
    const timer = setInterval(() => {
      const { rpm, simulated, hasValue } = latest.current;
      if (hasValue) postToRoom(code, "cadence", { rpm, simulated });
    }, SAVE_EVERY_MS);
    return () => clearInterval(timer);
  }, [code]);

  // Hang up on the sensor when the page closes.
  useEffect(() => () => sensor.current?.disconnect(), []);

  function disconnectSensor() {
    sensor.current?.disconnect();
    sensor.current = null;
    sensorState.current = START_STATE;
    setSensorStatus("not-connected");
  }

  function chooseSource(newSource: Source) {
    if (newSource === "simulator") disconnectSensor();
    setSource(newSource);
  }

  async function connectSensor() {
    disconnectSensor();
    setSensorStatus("connecting");
    try {
      sensor.current = await connectCadenceSensor(
        (data) => {
          const now = Date.now();
          sensorState.current = updateSensorState(sensorState.current, data, now);
          setRpm(sensorRpm(sensorState.current, now));
        },
        () => {
          sensor.current = null;
          setSensorStatus("lost");
        },
      );
      setSensorName(sensor.current.name);
      setSensorStatus("connected");
    } catch (error) {
      // Also happens when staff close the browser's device list without choosing.
      console.warn("Could not connect the cadence sensor:", error);
      setSensorStatus("failed");
    }
  }

  const riding = settings !== undefined;

  const controls = (
    <>
      <fieldset className="flex flex-col gap-1 text-base">
        <legend className="mb-1 font-semibold">Where the speed comes from</legend>
        <SourceChoice value="simulator" chosen={source} onChoose={chooseSource}>
          Simulator (no sensor needed)
        </SourceChoice>
        <SourceChoice value="bluetooth" chosen={source} onChoose={chooseSource}>
          Bluetooth sensor
        </SourceChoice>
      </fieldset>

      {source === "simulator" ? (
        <div className="flex flex-col gap-2 text-base">
          <label className="flex flex-col gap-2">
            Simulated speed: {target} rpm
            <input
              type="range"
              min={0}
              max={MAX_RPM}
              step={RPM_STEP}
              value={target}
              onChange={(event) => setTarget(Number(event.target.value))}
              className="w-full max-w-md accent-brand"
            />
          </label>
          <p className="text-base text-muted">Tip: the Up and Down arrow keys also change it.</p>
        </div>
      ) : (
        <BluetoothControls
          status={sensorStatus}
          sensorName={sensorName}
          onConnect={connectSensor}
          onDisconnect={disconnectSensor}
        />
      )}
    </>
  );

  return (
    <section aria-labelledby="cadence-heading" className={`flex flex-col gap-4 ${card}`}>
      <h2 id="cadence-heading" className="text-xl font-extrabold">
        Pedaling (cadence)
      </h2>

      <p className="text-lg">
        Now:{" "}
        <strong
          className={`font-extrabold tabular-nums ${riding ? "text-8xl leading-none" : "text-6xl"}`}
        >
          {rpm}
        </strong>{" "}
        rpm
      </p>

      {/* The settings may be closed, so say here where the number comes from, and
          say it clearly when the sensor has stopped sending. */}
      {riding && source === "simulator" && (
        <p className="text-base text-muted">From the simulator, not a sensor.</p>
      )}
      {riding && source === "bluetooth" && sensorStatus !== "connected" && (
        <p role="alert" className="text-lg font-bold text-danger">
          No sensor connected. Open Settings below to connect it.
        </p>
      )}

      <p role="status" className="text-base text-muted">
        {ROOM_TEXT[roomStatus]}
      </p>

      {riding ? settings && createPortal(controls, settings) : controls}
    </section>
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
        name="cadence-source"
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
  "not-connected": "No sensor connected. Wake the sensor by turning the pedals, then connect it.",
  connecting: "Connecting to the sensor…",
  connected: "", // filled in with the sensor's name below
  lost: "The sensor was disconnected. Turn the pedals to wake it, then connect it again.",
  failed: "Could not connect the sensor. Turn the pedals to wake it and try again.",
};

type BluetoothControlsProps = {
  status: SensorStatus;
  sensorName: string;
  onConnect: () => void;
  onDisconnect: () => void;
};

function BluetoothControls({
  status,
  sensorName,
  onConnect,
  onDisconnect,
}: BluetoothControlsProps) {
  // Only checked after staff chose "Bluetooth sensor", so always in the browser.
  if (!bluetoothIsAvailable()) {
    return (
      <p className="text-lg">
        Bluetooth sensors work in Chrome or Edge on a computer. Please open this page there, or use
        the simulator.
      </p>
    );
  }

  const buttonClass =
    "self-start rounded-2xl bg-brand px-8 py-4 text-xl font-bold text-white hover:bg-brand-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand";

  return (
    <div className="flex flex-col gap-4 text-lg">
      <p role="status">
        {status === "connected" ? `Connected to ${sensorName}.` : SENSOR_TEXT[status]}
      </p>
      {status === "connected" ? (
        <button type="button" onClick={onDisconnect} className={buttonClass}>
          Disconnect sensor
        </button>
      ) : (
        <button
          type="button"
          onClick={onConnect}
          disabled={status === "connecting"}
          className={buttonClass}
        >
          Connect cadence sensor
        </button>
      )}
    </div>
  );
}
