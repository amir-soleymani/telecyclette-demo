"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Lets a companion type a session code instead of opening a link.
export default function JoinForm() {
  const [code, setCode] = useState("");
  const router = useRouter();

  function join(event: React.FormEvent) {
    event.preventDefault(); // stop the browser from reloading the page
    const cleanCode = code.trim().toUpperCase();
    if (cleanCode) router.push(`/companion/${cleanCode}`);
  }

  return (
    <form onSubmit={join} className="flex flex-wrap items-end gap-4">
      <label className="flex flex-col gap-2 text-lg">
        Session code
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          className="rounded-lg border-2 border-gray-900 px-4 py-3 font-mono text-2xl tracking-widest uppercase"
        />
      </label>
      <button
        type="submit"
        className="rounded-xl bg-blue-800 px-8 py-4 text-xl font-semibold text-white hover:bg-blue-900 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-blue-800"
      >
        Join as companion
      </button>
    </form>
  );
}
