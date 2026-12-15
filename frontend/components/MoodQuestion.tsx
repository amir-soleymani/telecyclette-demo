"use client";

import MoodFace from "@/components/MoodFace";
import ScaleQuestion, { questionText, type ScaleChoice } from "@/components/ScaleQuestion";
import {
  MOOD_LABELS,
  MOOD_LEVELS,
  MOOD_QUESTIONS,
  type MoodLevel,
  type MoodMoment,
} from "@/lib/mood";

// The mood question on the rider's screen: five faces, from very sad to very
// happy. There is no time limit; staff can take the question away if the
// rider doesn't want to answer.
const CHOICES: ScaleChoice[] = MOOD_LEVELS.map((level) => ({
  value: level,
  label: MOOD_LABELS[level],
  picture: <MoodFace level={level} size={72} />,
}));

export default function MoodQuestion({
  moment,
  onAnswer,
}: {
  moment: MoodMoment;
  onAnswer: (mood: MoodLevel) => void;
}) {
  return (
    <ScaleQuestion
      question={MOOD_QUESTIONS[moment]}
      choices={CHOICES}
      onAnswer={(value) => onAnswer(value as MoodLevel)}
    />
  );
}

export function moodQuestionText(moment: MoodMoment): string {
  return questionText(MOOD_QUESTIONS[moment], CHOICES);
}
