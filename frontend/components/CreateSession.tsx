"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiUrl } from "@/lib/api";

// Staff press the button, the backend creates a room, and we go to the
// session's own staff page (/staff/CODE, in StaffSession.tsx). It shows the
// code, the two links to open (one on the companion's phone, one on the
// rider's screen) and the cadence. (A QR code comes in a later phase.)
export default function CreateSession() {
  const router = useRouter(); // lets us move to another page of the app
  const [error, setError] = useState(false);
  const [riderName, setRiderName] = useState("");
  const [companionName, setCompanionName] = useState("");
  const [place, setPlace] = useState("");

  async function createSession(event: React.FormEvent) {
    event.preventDefault(); // stop the browser from reloading the page
    setError(false);
    try {
      const response = await fetch(`${apiUrl()}/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companion_name: companionName, place, rider_name: riderName }),
      });
      // fetch only fails by itself when the server can't be reached.
      if (!response.ok) throw new Error(`The backend answered ${response.status}`);
      const body = await response.json();
      router.push(`/staff/${body.code}`);
    } catch {
      setError(true);
    }
  }

  return (
    <form onSubmit={createSession} className="flex flex-col items-start gap-6">
      <p className="text-lg">
        The rider and the companion see these words at the top of their screens, for example
        &ldquo;Riding with Marco along the river&rdquo;. You can leave them empty.
      </p>
      <TextField
        label="Rider's first name"
        value={riderName}
        onChange={setRiderName}
        maxLength={30}
      />
      <TextField
        label="Companion's first name"
        value={companionName}
        onChange={setCompanionName}
        maxLength={30}
      />
      <TextField
        label="Where they ride (for example: along the river)"
        value={place}
        onChange={setPlace}
        maxLength={40}
      />
      <button
        type="submit"
        className="rounded-2xl bg-brand px-8 py-4 text-xl font-bold text-white hover:bg-brand-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand"
      >
        Create session
      </button>
      {error && (
        <p role="alert" className="text-lg text-danger">
          Could not create the session. Is the backend running?
        </p>
      )}
    </form>
  );
}

type TextFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number; // the backend refuses longer text
};

function TextField({ label, value, onChange, maxLength }: TextFieldProps) {
  return (
    <label className="flex w-full max-w-md flex-col gap-2 text-lg">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={maxLength}
        autoComplete="off"
        className="rounded-xl border-2 border-ink bg-card px-4 py-3 text-xl"
      />
    </label>
  );
}
