"use client";

import { useEffect, useRef } from "react";

type Props = {
  stream: MediaStream | null;
  label: string; // read by screen readers, since a video has no text
  muted?: boolean;
  mirrored?: boolean;
  // true: show the whole picture, with black bars if its shape differs from the
  // space. false: fill the space and cut off the edges that don't fit.
  showWhole?: boolean;
  className?: string;
};

// Shows a live camera stream in a <video> element.
export default function VideoView({
  stream,
  label,
  muted = false,
  mirrored = false,
  showWhole = false,
  className,
}: Props) {
  // A "ref" gives us the real <video> element in the page, so we can set its
  // srcObject. React has no attribute for live streams, so we do it by hand.
  const videoRef = useRef<HTMLVideoElement>(null);

  // Runs every time the stream changes.
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      aria-label={label}
      autoPlay // start playing as soon as video arrives
      playsInline // on iPhones, play inside the page instead of going full screen
      muted={muted} // our own preview is muted, or we'd hear ourselves (echo)
      className={`bg-black ${showWhole ? "object-contain" : "object-cover"} ${mirrored ? "-scale-x-100" : ""} ${className ?? ""}`}
    />
  );
}
