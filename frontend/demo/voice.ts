import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

// Turns one scene's words into a sound file and returns how long it is.
// Uses the Kokoro voice if it is set up (see demo/kokoro/speak.py),
// otherwise the Mac's built-in voice.
export function narrate(
  text: string,
  fileWithoutExtension: string,
): { file: string; seconds: number } {
  let file: string;
  if (existsSync("demo/kokoro/.venv/bin/python")) {
    file = `${fileWithoutExtension}.wav`;
    execFileSync("demo/kokoro/.venv/bin/python", ["demo/kokoro/speak.py", file], { input: text });
  } else {
    file = `${fileWithoutExtension}.aiff`;
    execFileSync("say", ["-v", "Samantha", "-r", "175", "-o", file, text]);
  }
  const probe = execFileSync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "csv=p=0",
    file,
  ]);
  return { file, seconds: parseFloat(probe.toString()) };
}
