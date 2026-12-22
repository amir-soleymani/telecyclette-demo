"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import MoodFace from "@/components/MoodFace";
import { apiUrl } from "@/lib/api";
import type { MoodLevel } from "@/lib/mood";
import { formatDateTime, type SessionReport as Report } from "@/lib/report";
import { STOP_LABELS } from "@/lib/stop";
import { card } from "@/lib/ui";

// The one-page report of a finished ride, for staff and family.
// "Print" uses the browser's own print dialog, which can also save a PDF. The
// print: classes hide the buttons and the cream background on paper.
export default function SessionReport({ id }: { id: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(`${apiUrl()}/sessions/${id}/report`)
      .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
      .then(setReport)
      .catch(() => setFailed(true));
  }, [id]);

  if (failed) {
    return (
      <p role="alert" className="text-xl">
        No finished ride with this number.{" "}
        <Link href="/reports" className="text-brand underline">
          See all reports
        </Link>
      </p>
    );
  }
  if (!report) return <p className="text-xl">Loading the report…</p>;

  const rider = report.rider.first_name
    ? `${report.rider.first_name} (${report.rider.pseudonym})`
    : "No rider chosen";
  const exportUrl = `${apiUrl()}/sessions/${report.session_id}/export`;

  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold">Ride report</h1>
          <p className="mt-1 text-xl">
            {rider} · {formatDateTime(report.started_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-2xl bg-brand px-6 py-3 text-lg font-bold text-white hover:bg-brand-dark focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand"
          >
            Print
          </button>
          <a
            href={`${exportUrl}.csv`}
            className="rounded-2xl border-2 border-brand px-6 py-3 text-lg font-bold text-brand hover:bg-brand-soft"
          >
            Download CSV
          </a>
          <a
            href={`${exportUrl}.json`}
            className="rounded-2xl border-2 border-brand px-6 py-3 text-lg font-bold text-brand hover:bg-brand-soft"
          >
            Download JSON
          </a>
        </div>
      </header>

      {/* The key numbers, side by side. A <dl> (description list) pairs each
          label with its value, so screen readers read them together. */}
      <dl className={`grid grid-cols-2 gap-4 sm:grid-cols-4 ${card}`}>
        <Fact
          label="Duration"
          value={`${report.duration_min} min`}
          note={`limit ${report.max_duration_min} min`}
        />
        <Fact
          label="Average pedaling"
          value={report.cadence_average ? `${report.cadence_average} rpm` : "–"}
          note={report.cadence_max ? `top ${report.cadence_max} rpm` : undefined}
        />
        <Fact
          label="How it ended"
          value={report.stop_reason ? STOP_LABELS[report.stop_reason] : "–"}
        />
        <Fact
          label="Connection"
          value={report.connection.good !== null ? `${report.connection.good}% good` : "No data"}
          note={
            report.connection.weak
              ? `${report.connection.weak}% weak, ${report.connection.poor}% poor`
              : undefined
          }
        />
      </dl>

      <section aria-labelledby="mood-heading" className={card}>
        <h2 id="mood-heading" className="text-2xl font-extrabold">
          Mood before and after
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-8">
          <Mood title="Before" level={report.mood.before} label={report.mood.before_label} />
          <span aria-hidden="true" className="text-4xl">
            →
          </span>
          <Mood title="After" level={report.mood.after} label={report.mood.after_label} />
          {report.mood.change !== null && (
            <p className="text-xl font-bold">
              {report.mood.change > 0
                ? `Felt better after the ride (+${report.mood.change}).`
                : report.mood.change < 0
                  ? `Felt worse after the ride (${report.mood.change}).`
                  : "Felt the same."}
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="ride-heading" className={card}>
        <h2 id="ride-heading" className="text-2xl font-extrabold">
          Pedaling and exertion over time
        </h2>
        <RideChart report={report} />
        {(report.simulated.cadence || report.simulated.heart_rate) && (
          <p className="mt-3 rounded-2xl bg-brand-soft px-4 py-3 text-base font-semibold">
            {simulatedText(report.simulated)} Not a real measurement.
          </p>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="exertion-heading" className={card}>
          <h2 id="exertion-heading" className="text-2xl font-extrabold">
            Exertion check-ins
          </h2>
          <ul className="mt-3 flex flex-col gap-1 text-lg">
            {report.exertion.map((answer) => (
              <li
                key={answer.minute}
                className="flex justify-between gap-4 border-b border-line py-1"
              >
                <span>Minute {Math.round(answer.minute)}</span>
                <strong>{answer.label}</strong>
              </li>
            ))}
            {report.exertion.length === 0 && <li>No check-ins.</li>}
          </ul>
        </section>

        <section aria-labelledby="notes-heading" className={card}>
          <h2 id="notes-heading" className="text-2xl font-extrabold">
            Heart rate and alerts
          </h2>
          <p className="mt-3 text-lg">
            Average heart rate:{" "}
            <strong>
              {report.heart_rate_average ? `${report.heart_rate_average} bpm` : "no sensor"}
            </strong>
          </p>
          <p className="text-base text-muted">
            Supporting information only: unreliable for riders on beta-blockers.
          </p>
          <p className="mt-3 text-lg">
            Alerts noted by staff: <strong>{report.alerts.length || "none"}</strong>
          </p>
          <ul className="text-base">
            {report.alerts.map((alert) => (
              <li key={alert.minute}>
                Minute {Math.round(alert.minute)}: {alert.message}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-lg">
            Times a phone lost the link and came back: <strong>{report.connection.rejoins}</strong>
          </p>
        </section>
      </div>

      <p className="text-base text-muted">
        No video or audio was recorded. The research export holds the pseudonym only, not the first
        name.
      </p>
    </article>
  );
}

// Says which numbers came from a simulator instead of a sensor.
function simulatedText({ cadence, heart_rate }: Report["simulated"]): string {
  if (cadence && heart_rate) return "The pedaling and heart rate on this page are simulated.";
  return `The ${cadence ? "pedaling" : "heart rate"} on this page is simulated.`;
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-base text-muted">{label}</dt>
      <dd className="text-2xl font-extrabold">{value}</dd>
      {note && <dd className="text-base text-muted">{note}</dd>}
    </div>
  );
}

function Mood({
  title,
  level,
  label,
}: {
  title: string;
  level: number | null;
  label: string | null;
}) {
  return (
    <div className="flex items-center gap-3">
      {level !== null && <MoodFace level={level as MoodLevel} size={64} />}
      <div>
        <p className="text-base text-muted">{title}</p>
        <p className="text-xl font-bold">{label ?? "No answer"}</p>
      </div>
    </div>
  );
}

// The chart is plain SVG (no chart library): cadence as a teal line, and each
// exertion answer as a dot on a 1–5 scale below it, on the same time axis.
// The numbers are also in the lists and the export, so the chart can be
// aria-hidden behind a one-sentence summary for screen readers.
function RideChart({ report }: { report: Report }) {
  const width = 800;
  const top = 160; // height of the cadence area
  const gap = 36;
  const bottom = 80; // height of the exertion area
  const left = 44;
  const minutes = Math.max(report.duration_min ?? 1, 1);
  const maxRpm = Math.max(60, report.cadence_max ?? 0);
  const x = (minute: number) => left + (minute / minutes) * (width - left - 8);
  const yRpm = (rpm: number) => top - (rpm / maxRpm) * (top - 8);
  const yLevel = (level: number) => top + gap + bottom - ((level - 1) / 4) * (bottom - 12) - 6;
  const line = report.cadence
    .map((s) => `${x(s.minute).toFixed(1)},${yRpm(s.rpm).toFixed(1)}`)
    .join(" ");
  const ticks = Array.from({ length: Math.floor(minutes / 5) + 1 }, (_, i) => i * 5);

  return (
    <figure className="mt-4">
      <svg
        viewBox={`0 0 ${width} ${top + gap + bottom + 24}`}
        className="w-full"
        aria-hidden="true"
      >
        {[0, 30, 60]
          .filter((rpm) => rpm <= maxRpm)
          .map((rpm) => (
            <g key={rpm}>
              <line x1={left} x2={width} y1={yRpm(rpm)} y2={yRpm(rpm)} className="stroke-line" />
              <text
                x={left - 8}
                y={yRpm(rpm) + 5}
                textAnchor="end"
                className="fill-muted text-[13px]"
              >
                {rpm}
              </text>
            </g>
          ))}
        <polyline
          points={line}
          fill="none"
          strokeWidth={2.5}
          strokeLinejoin="round"
          className="stroke-brand"
        />
        <text x={left} y={top + 24} className="fill-muted text-[13px]">
          Exertion (1 very easy – 5 very hard)
        </text>
        {[1, 3, 5].map((level) => (
          <text
            key={level}
            x={left - 8}
            y={yLevel(level) + 5}
            textAnchor="end"
            className="fill-muted text-[13px]"
          >
            {level}
          </text>
        ))}
        {report.exertion.map((answer) =>
          answer.level === null ? (
            <circle
              key={answer.minute}
              cx={x(answer.minute)}
              cy={yLevel(1)}
              r={6}
              fill="none"
              strokeWidth={2}
              className="stroke-muted"
            />
          ) : (
            <circle
              key={answer.minute}
              cx={x(answer.minute)}
              cy={yLevel(answer.level)}
              r={7}
              className={answer.level >= 4 ? "fill-danger" : "fill-brand"}
            />
          ),
        )}
        {ticks.map((minute) => (
          <text
            key={minute}
            x={x(minute)}
            y={top + gap + bottom + 20}
            textAnchor={minute === 0 ? "start" : minute >= minutes ? "end" : "middle"}
            className="fill-muted text-[13px]"
          >
            {minute} min
          </text>
        ))}
      </svg>
      <figcaption className="mt-2 text-base text-muted">
        Teal line: pedaling in rpm, every 10 seconds. Dots: exertion answers (red = hard or very
        hard, empty circle = no answer).
      </figcaption>
    </figure>
  );
}
