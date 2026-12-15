// Why a ride ends: the normal end, or one of the red flags (PLAN.md 4.3).
// The same keys as the backend (StopReason in backend/app/main.py).

export type StopReason =
  | "finished"
  | "chest-pain"
  | "dizziness"
  | "breathlessness"
  | "pallor-sweating"
  | "confusion"
  | "rider-asked";

export const STOP_LABELS: Record<StopReason, string> = {
  finished: "Finished normally",
  "chest-pain": "Chest pain",
  dizziness: "Dizziness",
  breathlessness: "Unusual breathlessness",
  "pallor-sweating": "Pale or sweating",
  confusion: "Sudden confusion",
  "rider-asked": "Rider asks to stop",
};

// The red flags, in the order staff see them. Any one of them stops the ride at once.
export const RED_FLAGS: StopReason[] = [
  "chest-pain",
  "dizziness",
  "breathlessness",
  "pallor-sweating",
  "confusion",
  "rider-asked",
];
