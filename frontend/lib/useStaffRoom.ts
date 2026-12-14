"use client";
// A hook for the staff page: it joins the session's room as "staff" and sends
// the rider's cadence to the companion and the rider about once per second.
// Staff take no part in the video call, so there is no camera and no WebRTC
// here, only the WebSocket (see useVideoCall.ts for how the room works).

import { useEffect, useRef, useState } from "react";
import { apiUrl, websocketUrl } from "@/lib/api";

export type StaffRoomStatus = "connecting" | "connected" | "room-not-found" | "disconnected";

const SEND_EVERY_MS = 1000;

export function useStaffRoom(code: string, rpm: number) {
  const [status, setStatus] = useState<StaffRoomStatus>("connecting");

  // A "ref" is a box that keeps a value between renders without causing a new
  // render when it changes. The timer below reads the newest rpm from it.
  const latestRpm = useRef(rpm);
  useEffect(() => {
    latestRpm.current = rpm;
  }, [rpm]);

  useEffect(() => {
    let stopped = false; // true once the page has closed: ignore late events
    let socket: WebSocket | null = null;

    // Send even when the value hasn't changed, so a companion or rider who
    // joins later gets it within a second.
    const sendTimer = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "cadence", rpm: latestRpm.current }));
      }
    }, SEND_EVERY_MS);

    async function start() {
      // Check the room exists, so we can say so clearly if it doesn't.
      try {
        const response = await fetch(`${apiUrl()}/rooms/${code}`);
        if (stopped) return;
        if (!response.ok) {
          setStatus("room-not-found");
          return;
        }
      } catch {
        if (!stopped) setStatus("disconnected");
        return;
      }

      socket = new WebSocket(`${websocketUrl()}/rooms/${code}/ws?role=staff`);
      socket.onopen = () => {
        if (!stopped) setStatus("connected");
      };
      // We don't need any messages from the room, so there is no onmessage.
      socket.onclose = () => {
        if (!stopped) setStatus("disconnected");
      };
    }

    start();

    return () => {
      stopped = true;
      clearInterval(sendTimer);
      socket?.close();
    };
  }, [code]);

  return status;
}
