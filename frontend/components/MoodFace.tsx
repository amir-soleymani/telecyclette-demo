import type { MoodLevel } from "@/lib/mood";

const MOUTH_BEND: Record<MoodLevel, number> = { 1: -18, 2: -6, 3: 0, 4: 6, 5: 18 };

// A simple face drawn with SVG (a way to draw shapes with code). Drawing it
// ourselves means no picture files or library, and it looks the same on every
// device (emoji look different on each one). The mouth goes from a deep frown
// (1) through a straight line (3) to a big smile (5). The face uses the text
// colour ("currentColor"), so it has the same high contrast as the words.
export default function MoodFace({ level, size = 96 }: { level: MoodLevel; size?: number }) {
  // How much the mouth bends: smiles (+) or frowns (-). The two ends of the
  // scale bend much more, so "very sad" and "sad" are easy to tell apart.
  const bend = MOUTH_BEND[level];
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true" // the word under the face says the same thing
      fill="none"
      stroke="currentColor"
      strokeWidth={6}
      strokeLinecap="round"
    >
      <circle cx={50} cy={50} r={44} />
      <circle cx={35} cy={40} r={5} fill="currentColor" stroke="none" />
      <circle cx={65} cy={40} r={5} fill="currentColor" stroke="none" />
      {/* A curve from the left corner to the right corner, pulled by a middle point. */}
      <path d={`M 30 ${68 - bend / 2} Q 50 ${68 + bend * 2} 70 ${68 - bend / 2}`} />
    </svg>
  );
}
