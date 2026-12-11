import { Suspense } from "react";
import CallScreen from "@/components/CallScreen";

// The rider's page, e.g. /rider/K7M2QX. Works like the companion page.
export default function RiderPage({ params }: PageProps<"/rider/[code]">) {
  return (
    <Suspense fallback={<p className="p-6 text-xl">Loading…</p>}>
      {params.then(({ code }) => (
        <CallScreen role="rider" code={code.toUpperCase()} />
      ))}
    </Suspense>
  );
}
