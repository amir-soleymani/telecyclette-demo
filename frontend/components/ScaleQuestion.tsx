"use client";

import type { ReactNode } from "react";

// One question on the rider's screen with five large picture buttons (used for
// the mood and the exertion questions). One tap answers. Same layout every
// time, so it becomes familiar.
export type ScaleChoice = { value: number; label: string; picture: ReactNode };

export default function ScaleQuestion({
  question,
  choices,
  onAnswer,
}: {
  question: string;
  choices: ScaleChoice[];
  onAnswer: (value: number) => void;
}) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 overflow-auto bg-canvas p-4">
      <h2 id="rider-question" className="text-center text-4xl font-semibold sm:text-5xl">
        {question}
      </h2>
      {/* role="group" + aria-labelledby: screen readers say the question before the choices. */}
      <div
        role="group"
        aria-labelledby="rider-question"
        className="flex flex-wrap justify-center gap-3"
      >
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            onClick={() => onAnswer(choice.value)}
            className="flex min-h-18 w-32 flex-col items-center gap-2 rounded-3xl border-4 border-ink bg-card p-3 text-2xl font-bold text-ink hover:bg-brand-soft focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ink"
          >
            {choice.picture}
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// What "Read aloud" says while a question is showing: the question, then the choices.
export function questionText(question: string, choices: { label: string }[]): string {
  return `${question} ${choices.map((choice) => choice.label).join(", ")}.`;
}
