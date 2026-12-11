import BackendStatus from "@/components/BackendStatus";

// Temporary home page for Phase 0: proves the frontend, Tailwind and the
// backend health check work together. The real screens come in later phases.
export default function Home() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
      <h1 className="text-4xl font-bold">RideAlong</h1>
      <p className="text-xl">
        A learning prototype of a remote cycling companion for older adults. Not a medical
        device. No real patient data.
      </p>
      <BackendStatus />
    </main>
  );
}
