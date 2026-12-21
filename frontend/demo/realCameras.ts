import { existsSync } from "node:fs";
import type { BrowserContext } from "@playwright/test";

// Real footage as the two cameras, for the demo video and the README screenshots.
// Chrome's fake camera shows the same picture on every page, but here each
// side needs its own: the companion's phone films the riverside path, and the
// rider's tablet films the rider on the exercise bike. So on those pages we
// replace the camera with a clip played in a hidden <video> element
// (captureStream turns it into a camera-like stream). The microphone stays
// Chrome's fake one.
//
// The clips are free stock footage from Pexels (see the README credits). They
// are not in git: run `npm run demo-footage` once to download them.
export const FOOTAGE_DIR = "demo/footage";
const FRONTEND = "http://localhost:3100";

export function hasFootage() {
  return existsSync(`${FOOTAGE_DIR}/river.mp4`) && existsSync(`${FOOTAGE_DIR}/rider.mp4`);
}

export async function useRealCameras(context: BrowserContext) {
  if (!hasFootage()) return false;
  await context.route(`${FRONTEND}/demo-footage/*`, (route) =>
    route.fulfill({
      path: `${FOOTAGE_DIR}/${new URL(route.request().url()).pathname.split("/").pop()}`,
      contentType: "video/mp4",
    }),
  );
  await context.addInitScript(() => {
    // On one laptop the call starts at a low bitrate and climbs slowly, so the
    // moving footage would look blurry for the whole recording. Ask Chrome to
    // start (and stay) at a bitrate a good home connection would reach.
    // Recording only: the app itself does not do this.
    const sharper = (description?: RTCSessionDescriptionInit | null) => {
      if (description?.sdp) {
        description.sdp = description.sdp.replace(
          /^(a=fmtp:\d+ .*)$/gm,
          "$1;x-google-start-bitrate=2000;x-google-min-bitrate=1500",
        );
      }
      return description;
    };
    type Setter = (this: RTCPeerConnection, d?: RTCSessionDescriptionInit) => Promise<void>;
    const proto = RTCPeerConnection.prototype as unknown as Record<string, Setter>;
    for (const name of ["setLocalDescription", "setRemoteDescription"]) {
      const original = proto[name];
      proto[name] = function (description) {
        return original.call(this, sharper(description) ?? undefined);
      };
    }

    const role = location.pathname.split("/")[1];
    const clip = { companion: "river.mp4", rider: "rider.mp4" }[role];
    if (!clip || !navigator.mediaDevices) return;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await original({ audio: constraints?.audio ?? false });
      if (!constraints?.video) return stream;
      const video = document.createElement("video");
      video.src = `/demo-footage/${clip}`;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      await video.play();
      const camera = (video as HTMLVideoElement & { captureStream(): MediaStream }).captureStream();
      for (const track of camera.getVideoTracks()) stream.addTrack(track);
      return stream;
    };
  });
  return true;
}
