// Downloads the two free stock clips used as cameras in the demo video and the
// screenshots (see demo/realCameras.ts), and trims them to one minute.
// Both are from Pexels (free to use, https://www.pexels.com/license/).
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";

const DIR = "demo/footage";
const CLIPS = {
  // A first-person ride on a path beside the water (Pexels video 41726243).
  river: "https://videos.pexels.com/video-files/41726243/17876656_1280_720_60fps.mp4",
  // An older man pedalling an exercise bike (Pexels video 6892538).
  rider: "https://videos.pexels.com/video-files/6892538/6892538-hd_720_1280_25fps.mp4",
};

mkdirSync(DIR, { recursive: true });
for (const [name, url] of Object.entries(CLIPS)) {
  execFileSync("curl", ["-sSfL", "-o", `${DIR}/${name}-original.mp4`, url], { stdio: "inherit" });
  // One minute, 30 frames a second, no sound: small and smooth to loop.
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-i",
    `${DIR}/${name}-original.mp4`,
    "-t",
    "60",
    "-an",
    "-r",
    "30",
    "-c:v",
    "libx264",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    `${DIR}/${name}.mp4`,
  ]);
  rmSync(`${DIR}/${name}-original.mp4`);
  console.log(`Saved ${DIR}/${name}.mp4`);
}
