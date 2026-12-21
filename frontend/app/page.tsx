import Link from "next/link";
import BackendStatus from "@/components/BackendStatus";
import JoinForm from "@/components/JoinForm";

const card =
  "flex flex-col gap-4 rounded-3xl bg-card p-6 shadow-[0_2px_0_var(--color-line)] ring-1 ring-line";
const button =
  "self-start rounded-2xl bg-brand px-8 py-4 text-xl font-bold text-white hover:bg-brand-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand";

// Home page: what RideAlong is, and a way in for each of the three roles.
export default function Home() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-12 sm:py-16">
      <header className="flex flex-col gap-4">
        <h1 className="text-5xl font-extrabold">RideAlong</h1>
        <p className="max-w-3xl text-2xl leading-snug">
          An older person pedals an exercise bike in their care home, while a family member or
          volunteer rides a real bike outdoors and streams the route live. They see the river, hear
          a familiar voice, and ride together. Care staff watch a simple safety panel.
        </p>
        <p className="max-w-3xl text-lg text-muted">
          A learning prototype. Not a medical device. No real patient data.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        <section aria-labelledby="staff-heading" className={card}>
          <h2 id="staff-heading" className="text-2xl font-extrabold">
            Care staff
          </h2>
          <p className="text-lg">
            Create a session, set the safety limits, and watch pedaling, exertion and the
            connection. Start here.
          </p>
          <Link href="/staff" className={`${button} mt-auto`}>
            Start a ride session
          </Link>
        </section>

        <section aria-labelledby="companion-heading" className={card}>
          <h2 id="companion-heading" className="text-2xl font-extrabold">
            Companion
          </h2>
          <p className="text-lg">On the phone mounted on the bike. Type the code from staff.</p>
          <JoinForm />
        </section>

        <section aria-labelledby="rider-heading" className={card}>
          <h2 id="rider-heading" className="text-2xl font-extrabold">
            Rider
          </h2>
          <p className="text-lg">
            The rider never types anything: staff open the rider&rsquo;s link on the screen next to
            the bike, and it joins by itself.
          </p>
        </section>
      </div>

      <section aria-labelledby="reports-heading" className={card}>
        <h2 id="reports-heading" className="text-2xl font-extrabold">
          After the ride
        </h2>
        <p className="text-lg">
          A one-page report for staff and family, and a CSV/JSON export for researchers. A demo ride
          is already there to look at.
        </p>
        <Link href="/reports" className="text-xl font-bold text-brand underline">
          See the session reports
        </Link>
      </section>

      <BackendStatus />
    </main>
  );
}
