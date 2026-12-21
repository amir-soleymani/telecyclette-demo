import { Suspense } from "react";
import StaffSession from "@/components/StaffSession";

// The staff page for one session, e.g. /staff/K7M2QX. Works like the companion page.
export default function StaffSessionPage({ params }: PageProps<"/staff/[code]">) {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10">
      <h1 className="text-4xl font-extrabold">Ride session</h1>
      <Suspense fallback={<p className="text-lg">Loading…</p>}>
        {params.then(({ code }) => (
          <StaffSession code={code.toUpperCase()} />
        ))}
      </Suspense>
    </main>
  );
}
