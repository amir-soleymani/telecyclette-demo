import { Suspense } from "react";
import CallScreen from "@/components/CallScreen";

// The companion's page, e.g. /companion/K7M2QX. The folder name [code] makes
// that part of the address a variable called "code" (a "dynamic segment").
export default function CompanionPage({ params }: PageProps<"/companion/[code]">) {
  // The code is only known when someone opens the page, so Next.js asks us to
  // wrap the part that reads it in <Suspense>, with something to show meanwhile.
  return (
    <Suspense fallback={<p className="p-6 text-xl">Loading…</p>}>
      {params.then(({ code }) => (
        <CallScreen role="companion" code={code.toUpperCase()} />
      ))}
    </Suspense>
  );
}
