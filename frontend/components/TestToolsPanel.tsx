"use client";

import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";
import type { Simulation } from "@/lib/connectionQuality";

type Condition = "off" | Simulation | "drop";

const CHOICES: { condition: Condition; label: string }[] = [
  { condition: "off", label: "Real connection" },
  { condition: "weak", label: "Pretend weak" },
  { condition: "poor", label: "Pretend poor" },
  { condition: "drop", label: "Drop the link once" },
];

// Test tools for staff: pretend the connection is bad, to try the quality
// dot, the audio-first fallback and the automatic reconnect without a bad
// network. Folded away by default (<details>), so it isn't pressed by mistake
// during a real ride. Reports made while pretending are marked "simulated".
export default function TestToolsPanel({ code }: { code: string }) {
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [failed, setFailed] = useState(false);

  // What is set right now (it stays set if the staff page is reloaded).
  useEffect(() => {
    fetch(`${apiUrl()}/rooms/${code}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((room) => room && setSimulation(room.simulation))
      .catch(() => {});
  }, [code]);

  async function choose(condition: Condition) {
    try {
      const response = await fetch(`${apiUrl()}/rooms/${code}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ condition }),
      });
      if (!response.ok) throw new Error(`The backend answered ${response.status}`);
      setSimulation((await response.json()).simulation);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <details className="rounded-3xl bg-card p-6 shadow-[0_2px_0_var(--color-line)] ring-1 ring-line">
      <summary className="cursor-pointer text-lg font-bold">
        Test tools: simulate a bad connection
      </summary>
      <div className="mt-4 flex flex-col gap-4">
        <p>
          For testing only. The phones pretend their connection is bad, so you can see what the
          rider and companion would see.
        </p>
        <p role="status">
          Simulation:{" "}
          {simulation ? `pretending the connection is ${simulation}` : "off (real connection)"}
        </p>
        <div className="flex flex-wrap gap-3">
          {CHOICES.map(({ condition, label }) => (
            <button
              key={condition}
              type="button"
              onClick={() => choose(condition)}
              aria-pressed={condition === "drop" ? undefined : (simulation ?? "off") === condition}
              className="rounded-lg border-2 border-ink px-4 py-2 font-semibold aria-pressed:bg-brand aria-pressed:text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {label}
            </button>
          ))}
        </div>
        {failed && (
          <p role="alert" className="text-danger">
            Could not reach the backend. Please try again.
          </p>
        )}
      </div>
    </details>
  );
}
