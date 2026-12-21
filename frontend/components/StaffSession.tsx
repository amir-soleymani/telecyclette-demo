"use client";

import { useSyncExternalStore } from "react";
import CadencePanel from "@/components/CadencePanel";
import RideSetup from "@/components/RideSetup";
import TestToolsPanel from "@/components/TestToolsPanel";
import { card } from "@/lib/ui";

// The staff page for one session, e.g. /staff/K7M2QX: the ride panel in
// three steps (RideSetup), and the test tools. It has its own address, so reloading the page
// keeps everything.
export default function StaffSession({ code }: { code: string }) {
  const origin = usePageOrigin();
  const companionLink = `${origin}/companion/${code}`;
  const riderLink = `${origin}/rider/${code}`;

  // Large while setting up (staff need to open the links), then one quiet line.
  function links(large: boolean) {
    return (
      <div
        className={
          large
            ? `flex flex-wrap items-center gap-x-10 gap-y-4 ${card}`
            : "flex flex-wrap items-baseline gap-x-8 gap-y-1 text-base"
        }
      >
        {large && <h3 className="w-full text-xl font-extrabold">Share the links</h3>}
        <p>
          Session code:{" "}
          <strong className={`font-mono tracking-widest ${large ? "text-3xl" : "text-xl"}`}>
            {code}
          </strong>
        </p>
        <SessionLink title="Companion (open on the phone)" href={companionLink} />
        <SessionLink title="Rider (open on the screen next to the bike)" href={riderLink} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 text-lg">
      <RideSetup code={code} cadence={<CadencePanel code={code} />} links={links} />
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
    <div className="text-base">
      <h4 className="font-bold">{title}</h4>
      {/* target="_blank" opens a new tab, handy for testing on one laptop. */}
      <a href={href} target="_blank" className="break-all text-brand underline">
        {href}
      </a>
    </div>
  );
}
