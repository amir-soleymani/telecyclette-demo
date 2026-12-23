// The script of the demo video: what is said (and shown as a caption) in each
// scene, in order. demo.spec.ts plays the matching steps in the app and lights
// up the part being explained; mux.mjs adds the voice. Change the words here
// and run `npm run demo-video` again to get a new video.

export const SCENES = {
  opening:
    "This is Carlo, on an exercise bike in his care home. And this is Marco, out by the river. They're about to ride together.",
  title:
    "This is RideAlong. It lets an older person in a care home go for a bike ride with someone they love, live, without leaving the building.",
  home: "Everything starts on the staff laptop. The home page has one card for each person in the ride: the staff, the companion, and the rider.",
  create:
    "Staff click Start a ride session, type both first names and where they'll ride, and press Create session.",
  links:
    "The staff page opens on step one, Set up. Here's the session code, and two links: one for the rider, and one for the companion.",
  rider:
    "The rider's link opens on a tablet next to the exercise bike. It joins by itself. The rider never has to type anything.",
  companion:
    "The companion, maybe a grandson, a daughter, or a volunteer, opens the other link on their phone, out on a real bike, and presses Join the ride.",
  call: "Back on the staff laptop, both connection lines turn green. The call is ready.",
  limits:
    "Staff choose the longest ride time, and when to suggest a rest. Then they press Start the ride.",
  mood: "The first thing the rider sees is a simple question. How are you feeling today? Five big faces. One tap.",
  pedal:
    "Now the rider pedals. Here we use a simulator. The app can also read a standard Bluetooth sensor, though I have not tried a physical one yet. On the rider's screen, a soft glow appears around the video. No numbers, no scores. It should never feel like a test.",
  companionSees:
    "The companion sees Carlo full screen, with his pedaling speed below, so they can cheer him on.",
  exertion:
    "Every three minutes, the rider is asked how hard it feels. This is the main safety signal. Many older adults take beta-blockers, which keep the heart rate low, so heart rate alone can't be trusted.",
  exertionStaff:
    "The answer shows up for staff straight away. If it goes above the limit they chose, RideAlong suggests a rest.",
  poor: "Now the connection gets poor. The video pauses, but the voice keeps going. The rider sees who's still with them, never a frozen picture or an error message.",
  redFlags:
    "And if anything looks wrong, like chest pain or dizziness, one tap on a red flag stops the ride on every screen.",
  finish:
    "This ride ends normally. Staff press Finish the ride. The page moves to step three, After, and the rider is asked how they feel now.",
  report:
    "Then there's the session report. This one is a made-up twenty-minute ride: pedaling, mood before and after, and every exertion answer, on one page. Researchers can download the data as CSV or JSON, with pseudonyms only. No video or audio is ever stored.",
  end: "RideAlong. Built with Next.js, FastAPI, PostgreSQL and WebRTC, with automated accessibility tests on every change. A learning prototype, not a medical device.",
} as const;

export type SceneName = keyof typeof SCENES;
