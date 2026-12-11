import Link from "next/link";
import BackendStatus from "@/components/BackendStatus";
import JoinForm from "@/components/JoinForm";

// Home page: a simple starting point to reach the three roles.
export default function Home() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-16">
      <h1 className="text-4xl font-bold">RideAlong</h1>
      <p className="text-xl">
        A learning prototype of a remote cycling companion for older adults. Not a medical
        device. No real patient data.
      </p>
      <BackendStatus />

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">Care staff</h2>
        <Link href="/staff" className="text-xl text-blue-800 underline">
          Start a ride session
        </Link>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">Companion</h2>
        <JoinForm />
      </section>
    </main>
  );
}
