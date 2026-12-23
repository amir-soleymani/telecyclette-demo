// Adds the narration to the silent screen recording and saves the finished
// video as ../docs/demo.mp4. Each scene's voice starts when its scene starts
// (timeline.json, written by demo.spec.ts). The seconds before the first scene,
// while the page was still loading, are cut off. The file stays under 10 MB,
// because GitHub doesn't show larger files on its page. Needs ffmpeg.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const OUT = "test-results/demo";
const { video, timeline } = JSON.parse(readFileSync(`${OUT}/timeline.json`, "utf8"));

const start = timeline[0].at;
const inputs = ["-ss", String(start), "-i", video];
const delays = [];
timeline.forEach(({ file, at }, index) => {
  inputs.push("-i", file);
  const ms = Math.round((at - start) * 1000);
  delays.push(`[${index + 1}:a]adelay=${ms}|${ms}[a${index}]`);
});
const mix = `${timeline.map((_, i) => `[a${i}]`).join("")}amix=inputs=${timeline.length}:normalize=0[voice]`;

execFileSync(
  "ffmpeg",
  [
    "-y",
    "-loglevel",
    "error",
    ...inputs,
    "-filter_complex",
    `${delays.join(";")};${mix}`,
    "-map",
    "0:v",
    "-map",
    "[voice]",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-tune",
    "animation",
    "-crf",
    "35",
    "-pix_fmt",
    "yuv420p",
    "-r",
    "25",
    "-c:a",
    "aac",
    "-b:a",
    "72k",
    "-shortest",
    "-movflags",
    "+faststart",
    "../docs/demo.mp4",
  ],
  { stdio: "inherit" },
);
console.log("Saved ../docs/demo.mp4");
