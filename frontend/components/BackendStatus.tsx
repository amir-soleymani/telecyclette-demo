"use client";
// "use client" means this component runs in the browser, so it can use
// React state and call the backend after the page has loaded.

import { useEffect, useState } from "react";

// The backend's address. NEXT_PUBLIC_ variables are copied into the browser
// code when the app is built; the fallback is for local development.
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type Status = "checking" | "ok" | "database-down" | "backend-down";

const messages: Record<Status, string> = {
  checking: "Checking the backend…",
  ok: "Backend and database are running.",
  "database-down": "Backend is running, but the database is not reachable.",
  "backend-down": "Backend is not reachable.",
};

export default function BackendStatus() {
  const [status, setStatus] = useState<Status>("checking");

  // useEffect runs once after the component first appears on screen.
  useEffect(() => {
    async function checkHealth() {
      try {
        const response = await fetch(`${API_URL}/health`);
        const body = await response.json();
        setStatus(body.database === "ok" ? "ok" : "database-down");
      } catch {
        // fetch throws when the server can't be reached at all.
        setStatus("backend-down");
      }
    }
    checkHealth();
  }, []);

  // role="status" makes screen readers announce the text when it changes.
  return (
    <p role="status" className="rounded-lg border-2 border-gray-900 px-4 py-3 text-lg">
      {messages[status]}
    </p>
  );
}
