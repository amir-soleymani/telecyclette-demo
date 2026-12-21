import Link from "next/link";
import { Suspense } from "react";
import SessionReport from "@/components/SessionReport";

// The report of one finished ride, e.g. /reports/1. Works like the companion page.
export default function ReportPage({ params }: PageProps<"/reports/[id]">) {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-12 print:max-w-none print:p-0">
      <Link href="/reports" className="text-lg text-brand underline print:hidden">
        All reports
      </Link>
      <Suspense fallback={<p className="text-xl">Loading the report…</p>}>
        {params.then(({ id }) => (
          <SessionReport id={id} />
        ))}
      </Suspense>
    </main>
  );
}
