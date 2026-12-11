"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/api";

// Staff press the button, the backend creates a room, and we show its code
// and the two links to open: one on the companion's phone, one on the
// rider's screen. (A QR code for the companion comes in a later phase.)
export default function CreateSession() {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState(false);

  async function createSession() {
    setError(false);
    try {
      const response = await fetch(`${apiUrl()}/rooms`, { method: "POST" });
      const body = await response.json();
      setCode(body.code);
    } catch {
      setError(true);
    }
  }

  if (code === null) {
    return (
      <div className="flex flex-col items-start gap-4">
        <button
          type="button"
          onClick={createSession}
          className="rounded-xl bg-blue-800 px-8 py-4 text-xl font-semibold text-white hover:bg-blue-900 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-blue-800"
        >
          Create session
        </button>
        {error && (
          <p role="alert" className="text-lg text-red-800">
            Could not reach the backend. Is it running?
          </p>
        )}
      </div>
    );
  }

  // window.location.origin is the address this page was opened from, e.g.
  // https://192.168.1.23:3000, so the links work from other devices too.
  const origin = window.location.origin;
  const companionLink = `${origin}/companion/${code}`;
  const riderLink = `${origin}/rider/${code}`;

  return (
    <div className="flex flex-col gap-6 text-lg">
      <p>
        Session code: <strong className="font-mono text-4xl tracking-widest">{code}</strong>
      </p>
      <SessionLink title="Companion (open on the phone)" href={companionLink} />
      <SessionLink title="Rider (open on the screen next to the bike)" href={riderLink} />
    </div>
  );
}

function SessionLink({ title, href }: { title: string; href: string }) {
  return (
    <div>
      <h2 className="font-semibold">{title}</h2>
      {/* target="_blank" opens a new tab, handy for testing on one laptop. */}
      <a href={href} target="_blank" className="break-all text-blue-800 underline">
        {href}
      </a>
    </div>
  );
}
