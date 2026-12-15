// The rider's exertion scale: 5 levels, from "very easy" to "very hard".
// It follows the idea of the Borg and OMNI perceived-exertion scales (PLAN.md
// 4.3), simplified to 5 pictures that an older rider can answer with one tap.
// The rider's check-in (a later step) and the staff panel both use this list,
// so the words are always the same.

export type ExertionLevel = 1 | 2 | 3 | 4 | 5;

export const EXERTION_LABELS: Record<ExertionLevel, string> = {
  1: "Very easy",
  2: "Easy",
  3: "Moderate",
  4: "Hard",
  5: "Very hard",
};

export const EXERTION_LEVELS: ExertionLevel[] = [1, 2, 3, 4, 5];

export const EXERTION_QUESTION = "How hard does this feel?";
