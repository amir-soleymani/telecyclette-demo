import { Suspense } from "react";
import RiderScreen from "@/components/RiderScreen";

// The rider's page, e.g. /rider/K7M2QX. Works like the companion page.
export default function RiderPage({ params }: PageProps<"/rider/[code]">) {
  return (
    <Suspense fallback={<p className="p-6 text-3xl">Getting your ride ready.</p>}>
      {params.then(({ code }) => (
        <RiderScreen code={code.toUpperCase()} />
      ))}
    </Suspense>
  );
}
