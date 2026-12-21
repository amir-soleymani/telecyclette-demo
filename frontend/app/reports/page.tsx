import Link from "next/link";
import ReportList from "@/components/ReportList";

// All the finished rides, e.g. /reports.
export default function ReportsPage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-16">
      <Link href="/" className="text-lg text-brand underline">
        Home
      </Link>
      <h1 className="text-4xl font-extrabold">Session reports</h1>
      <ReportList />
    </main>
  );
}
