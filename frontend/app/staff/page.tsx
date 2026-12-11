import CreateSession from "@/components/CreateSession";

// Staff page: create a ride session and share its links.
export default function StaffPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
      <h1 className="text-4xl font-bold">Start a ride session</h1>
      <CreateSession />
    </main>
  );
}
