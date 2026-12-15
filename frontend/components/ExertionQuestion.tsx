"use client";

import ExertionFace from "@/components/ExertionFace";
import ScaleQuestion, { questionText, type ScaleChoice } from "@/components/ScaleQuestion";
import {
  EXERTION_LABELS,
  EXERTION_LEVELS,
  EXERTION_QUESTION,
  type ExertionLevel,
} from "@/lib/exertion";

// "How hard does this feel?" with five pictures, from very easy to very hard.
// If the rider doesn't answer, the backend takes it away after 30 seconds.
const CHOICES: ScaleChoice[] = EXERTION_LEVELS.map((level) => ({
  value: level,
  label: EXERTION_LABELS[level],
  picture: <ExertionFace level={level} size={64} />,
}));

export default function ExertionQuestion({
  onAnswer,
}: {
  onAnswer: (level: ExertionLevel) => void;
}) {
  return (
    <ScaleQuestion
      question={EXERTION_QUESTION}
      choices={CHOICES}
      onAnswer={(value) => onAnswer(value as ExertionLevel)}
    />
  );
}

export const EXERTION_QUESTION_TEXT = questionText(EXERTION_QUESTION, CHOICES);
