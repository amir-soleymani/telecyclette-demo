"use client";

import { useSyncExternalStore } from "react";
import CadencePanel from "@/components/CadencePanel";
import RideSetup from "@/components/RideSetup";
import TestToolsPanel from "@/components/TestToolsPanel";

// The staff page for one session, e.g. /staff/K7M2QX: the code, the two links
// to open, the ride's limits and timer, and the cadence. It has its own address, so reloading the page
// keeps everything.
export default function StaffSession({ code }: { code: string }) {
  const origin = usePageOrigin();
  const companionLink = `${origin}/companion/${code}`;
  const riderLink = `${origin}/rider/${code}`;

  return (
    <div className="flex flex-col gap-10 text-lg">
      <div className="flex flex-col gap-6">
        <p>
          Session code: <strong className="font-mono text-4xl tracking-widest">{code}</strong>
        </p>
        <SessionLink title="Companion (open on the phone)" href={companionLink} />
        <SessionLink title="Rider (open on the screen next to the bike)" href={riderLink} />
      </div>
      <RideSetup code={code} />
      <CadencePanel code={code} />
      <TestToolsPanel code={code} />
    </div>
  );
}

// window.location.origin is the address this page was opened from, e.g.
// https://192.168.1.23:3000, so the links work from other devices too.
// The page is first prepared on the server, where `window` doesn't exist.
// useSyncExternalStore is React's way to read a browser value safely: it uses
// the third function ("") on the server and the second one in the browser.
function usePageOrigin(): string {
  return useSyncExternalStore(
    () => () => {}, // the origin never changes, so there is nothing to listen to
    () => window.location.origin,
    () => "",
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
