"use client";

import { useCallback, useEffect, useState } from "react";
import ExertionQuestion, { EXERTION_QUESTION_TEXT } from "@/components/ExertionQuestion";
import MoodQuestion, { moodQuestionText } from "@/components/MoodQuestion";
import VideoView from "@/components/VideoView";
import { apiUrl } from "@/lib/api";
import type { ExertionLevel } from "@/lib/exertion";
import type { MoodLevel, MoodMoment } from "@/lib/mood";
import { readAloud } from "@/lib/readAloud";
import { useVideoCall, type CallStatus } from "@/lib/useVideoCall";

// The calm message for each situation, or null when the ride is going well.
// Rules: short sentences, no technical words, and always say what to do, even
// if that is "nothing".
function calmMessage(status: CallStatus, name: string): string | null {
  switch (status) {
    case "checking-room":
    case "starting-camera":
      return "Getting your ride ready.";
    case "waiting":
      return `Waiting for ${name}. You don't need to do anything.`;
    case "connecting":
      return `${name} is joining you now.`;
    case "connected":
      return null;
    case "interrupted":
      return "The picture has paused. Please wait a moment.";
    case "room-not-found":
      return "This ride is not open. Please ask a helper.";
    case "camera-error":
      return "The camera is not on yet. Please ask a helper.";
    case "disconnected":
      return "The ride has paused. Press the button to go back to it.";
    case "finished":
      return "The ride has finished. Well done!";
    case "stopped":
      // Calm, and says what happens next. The reason is never shown here.
      return "The ride has stopped. A helper is with you.";
  }
}

// Above this cadence (in rpm) we count it as pedaling. A little above 0, so a
// pedal nudged by a foot doesn't light the glow.
const PEDALING_RPM = 10;

// Situations that don't solve themselves, so we offer one clear button.
const CAN_TRY_AGAIN: CallStatus[] = ["camera-error", "disconnected"];

const focusRing =
  "focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-ink";

// The older person's screen (design rules in PLAN.md 4.4). It joins by itself
// and has the same layout all the time: who they ride with at the top, the
// video or one message in the middle, buttons at the bottom.
export default function RiderScreen({ code }: { code: string }) {
  const { status, remoteStream, ride, incomingVideo, cadence, question, setQuestion } =
    useVideoCall("rider", code);
  // True for a few seconds after the rider answered a question.
  const [thanking, setThanking] = useState(false);
  const pedaling = cadence !== null && cadence > PEDALING_RPM;

  // Some browsers refuse to play sound until the person has touched the page.
  // Then this holds the function that starts the video, and we show a button.
  const [startVideo, setStartVideo] = useState<(() => void) | null>(null);
  // React treats a plain function given to setState as "calculate the new value
  // with this", so we wrap it in another function to store it.
  const onPlayBlocked = useCallback((play: () => void) => setStartVideo(() => play), []);

  const name = ride?.companionName || "your companion";
  const title = `Riding with ${name}${ride?.place ? ` ${ride.place}` : ""}`;
  const soundBlocked = status === "connected" && startVideo !== null;
  // The connection is poor, so only the companion's voice comes through. The
  // rider sees who is with them instead of a frozen picture. No technical words.
  const pictureOff = status === "connected" && incomingVideo === "off";

  // At the start of a sentence, "your companion" needs a capital letter.
  const rawMessage = thanking
    ? "Thank you."
    : soundBlocked
      ? `${name} is here. Press the button to begin.`
      : pictureOff
        ? `${name} is still with you. The picture will be back soon.`
        : calmMessage(status, name);
  const message = rawMessage && rawMessage[0].toUpperCase() + rawMessage.slice(1);

  // "Thank you." stays for 3 seconds, then the ride comes back.
  useEffect(() => {
    if (!thanking) return;
    const timer = setTimeout(() => setThanking(false), 3000);
    return () => clearTimeout(timer);
  }, [thanking]);

  // The rider answered: close the question, say thank you, and save the answer.
  function answer(path: string, body: object) {
    setQuestion(null);
    setThanking(true);
    // If saving fails, the rider is not told: errors are for staff, never for
    // the rider's screen (PLAN.md 4.1).
    fetch(`${apiUrl()}/rooms/${code}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch((error) => console.warn("Could not save the answer:", error));
  }
  const answerMood = (moment: MoodMoment, mood: MoodLevel) => answer("mood", { moment, mood });
  const answerExertion = (level: ExertionLevel) => answer("exertion", { level });

  // What screen readers announce, and what "Read aloud" says.
  const spokenMessage =
    question?.type === "ask-mood"
      ? moodQuestionText(question.moment)
      : question?.type === "ask-exertion"
        ? EXERTION_QUESTION_TEXT
        : message;

  return (
    <main className="flex h-dvh flex-col gap-4 bg-canvas p-4 text-ink sm:gap-5 sm:p-6">
      <header className="flex items-center gap-5">
        {/* The first letter of the name, until we have photos (a later phase). */}
        {ride?.companionName && (
          <span
            aria-hidden="true"
            className="flex size-18 shrink-0 items-center justify-center rounded-full bg-brand text-4xl font-extrabold text-white ring-6 ring-peach"
          >
            {ride.companionName[0].toUpperCase()}
          </span>
        )}
        <h1 className="text-3xl font-extrabold wrap-anywhere sm:text-4xl">{title}</h1>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[2rem] bg-ink">
        <VideoView
          stream={remoteStream}
          label={`Live video from ${name}`}
          showWhole
          onPlayBlocked={onPlayBlocked}
          className="absolute inset-0 h-full w-full"
        />
        {question?.type === "ask-mood" ? (
          <MoodQuestion
            moment={question.moment}
            onAnswer={(mood) => answerMood(question.moment, mood)}
          />
        ) : question?.type === "ask-exertion" ? (
          <ExertionQuestion onAnswer={answerExertion} />
        ) : (
          message && (
            // The video stays on the page underneath this box, hidden but
            // still playing, so the companion's voice keeps coming through.
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 overflow-auto bg-card p-6">
              {/* Instead of a frozen picture: who is with them (the first
                  letter of the name, until we have photos). */}
              {pictureOff && ride?.companionName && (
                <span
                  aria-hidden="true"
                  data-testid="companion-picture"
                  className="flex size-40 shrink-0 items-center justify-center rounded-full bg-brand text-8xl font-extrabold text-white ring-8 ring-peach"
                >
                  {ride.companionName[0].toUpperCase()}
                </span>
              )}
              <p className="max-w-3xl text-center text-4xl leading-snug font-semibold sm:text-5xl">
                {message}
              </p>
            </div>
          )
        )}
        {/* Gentle feedback while the rider pedals: a soft peach glow around the
            video. No numbers or scores, so it never feels like a race. It fades in
            and out over 2 seconds ("transition"), or at once for people who asked
            their device for less motion ("motion-reduce"). aria-hidden: it is only
            decoration, so screen readers say nothing about it. */}
        <div
          aria-hidden="true"
          data-testid="pedaling-glow"
          className={`pointer-events-none absolute inset-0 rounded-[2rem] shadow-[inset_0_0_0_10px_var(--color-peach),inset_0_0_64px_16px_rgb(243_201_166/0.7)] transition-opacity duration-2000 motion-reduce:transition-none ${pedaling ? "opacity-100" : "opacity-0"}`}
        />
      </div>

      {/* Screen readers announce this text each time it changes. It is always on
          the page, because a region that appears later may not be announced. */}
      <p role="status" className="sr-only">
        {spokenMessage ?? `${name} is here with you.`}
      </p>

      <footer className="flex flex-wrap items-center justify-center gap-6">
        {soundBlocked && (
          <MainButton
            onClick={() => {
              startVideo();
              setStartVideo(null);
            }}
          >
            Begin
          </MainButton>
        )}
        {CAN_TRY_AGAIN.includes(status) && (
          <MainButton onClick={() => window.location.reload()}>Try again</MainButton>
        )}
        <button
          type="button"
          onClick={() => readAloud(spokenMessage ? `${title}. ${spokenMessage}` : title)}
          className={`min-h-18 rounded-3xl border-4 border-brand bg-card px-10 text-2xl font-bold text-brand ${focusRing}`}
        >
          Read aloud
        </button>
      </footer>
    </main>
  );
}

// The one important button. min-h-18 is 72 pixels: easier to hit with a tremor.
function MainButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-18 rounded-3xl bg-brand px-12 text-3xl font-extrabold text-white ${focusRing}`}
    >
      {children}
    </button>
  );
}
