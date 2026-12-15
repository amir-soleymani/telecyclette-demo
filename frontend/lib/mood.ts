// The 5-face mood scale, asked before and after the ride (PLAN.md 4.3). The
// difference between the two answers is the "did it help?" signal for the report.

export type MoodLevel = 1 | 2 | 3 | 4 | 5;
export type MoodMoment = "before" | "after";

export const MOOD_LEVELS: MoodLevel[] = [1, 2, 3, 4, 5];

export const MOOD_LABELS: Record<MoodLevel, string> = {
  1: "Very sad",
  2: "Sad",
  3: "Okay",
  4: "Happy",
  5: "Very happy",
};

export const MOOD_QUESTIONS: Record<MoodMoment, string> = {
  before: "How are you feeling today?",
  after: "How are you feeling now?",
};
