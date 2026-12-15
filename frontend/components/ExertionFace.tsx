import type { ExertionLevel } from "@/lib/exertion";

// A face showing effort, drawn with SVG like MoodFace. From 1 to 5 the face
// shows more effort: the smile goes, the mouth opens to breathe, the eyebrows
// pull together, and drops of sweat appear on the right. Each step adds one
// clear sign, so the pictures are easy to tell apart.
export default function ExertionFace({
  level,
  size = 96,
}: {
  level: ExertionLevel;
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 120 100"
      width={(size * 120) / 100}
      height={size}
      aria-hidden="true" // the word under the picture says the same thing
      fill="none"
      stroke="currentColor"
      strokeWidth={6}
      strokeLinecap="round"
    >
      <circle cx={50} cy={50} r={44} />
      <circle cx={35} cy={42} r={5} fill="currentColor" stroke="none" />
      <circle cx={65} cy={42} r={5} fill="currentColor" stroke="none" />
      {level >= 4 && <Eyebrows strong={level === 5} />}
      <Mouth level={level} />
      {/* Sweat: one drop at "moderate", two at "hard", three at "very hard". */}
      {[24, 48, 72].slice(0, Math.max(0, level - 2)).map((y) => (
        <Drop key={y} x={108} y={y} />
      ))}
    </svg>
  );
}

function Mouth({ level }: { level: ExertionLevel }) {
  switch (level) {
    case 1: // relaxed smile
      return <path d="M 32 64 Q 50 84 68 64" />;
    case 2: // small smile
      return <path d="M 34 68 Q 50 76 66 68" />;
    case 3: // straight
      return <path d="M 34 70 L 66 70" />;
    case 4: // open, breathing harder
      return <ellipse cx={50} cy={70} rx={9} ry={6} />;
    case 5: // wide open, out of breath
      return <ellipse cx={50} cy={70} rx={13} ry={10} />;
  }
}

function Eyebrows({ strong }: { strong: boolean }) {
  // The inner ends go up: a strained, tired look (pointing them down would
  // look angry). Stronger at "very hard".
  const lift = strong ? 8 : 5;
  return (
    <>
      <path d={`M 26 30 L 42 ${30 - lift}`} />
      <path d={`M 74 30 L 58 ${30 - lift}`} />
    </>
  );
}

// A drop of sweat: a teardrop shape, pointed at the top.
function Drop({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M ${x} ${y - 8} Q ${x + 7} ${y + 2} ${x} ${y + 6} Q ${x - 7} ${y + 2} ${x} ${y - 8} Z`}
      fill="currentColor"
      stroke="none"
    />
  );
}
