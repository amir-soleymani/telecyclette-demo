# Real-device test: sound, video and connection resilience

A checklist for testing RideAlong on real devices, outside of the automated
tests. The automated tests run both browsers on one computer with a fake
camera, so they can't tell us how the call *sounds*, or how it behaves on a
real, imperfect network. This test can.

Fill in the **Result** column as you go. Keep the filled-in copy: it is
evidence for the README ("tested on…") and for tuning the limits.

## What you need

- The laptop (runs the backend, the frontend and the staff page, and plays the **rider** screen).
- The iPhone (plays the **companion**, and shares its internet: Personal Hotspot).
- Headphones for the phone.
- Two rooms, so the two devices can't hear each other through the air.
- About 30 minutes.

Why the hotspot: the office Wi-Fi loses many packets between devices, and
university Wi-Fi may block devices from seeing each other. On the hotspot,
the laptop and the phone are on a small network of their own.

## Setup

1. On the iPhone: Settings > Personal Hotspot > on. Connect the laptop's Wi-Fi to it.
2. On the laptop: `ipconfig getifaddr en0` prints its address on the hotspot
   (usually `172.20.10.x`). If the certificate doesn't cover that address yet,
   make a new one (README, "HTTPS for phones").
3. Start the backend and `npm run dev:https` as in the README, with that address.
4. Laptop: open `https://localhost:3000/staff`, create a session (companion "Marco").
5. Laptop: open the rider link. iPhone: open the companion link, press **Join the ride**.
   To see the technical numbers, add `?stats` to the end of the companion address first.
6. Put the headphones on the phone, and take it to the other room.

## The checks

| # | What to do | What should happen | Result |
|---|---|---|---|
| **A. Sound and video (moved here from Phase 1)** ||||
| A1 | Talk for 30 seconds from the phone. Listen on the laptop. | Clear voice, no robotic or crackling sounds, no echo. | |
| A2 | Talk for 30 seconds from the laptop. Listen in the headphones. | Clear voice, no strange noises. (Strange noises were heard once in Phase 1; note exactly when and what if they come back.) | |
| A3 | Look at the rider screen. | The whole road picture is visible, nothing cut off at the edges. | |
| A4 | Look at the companion screen. | The rider's video is smaller, but clear enough to see their face. | |
| **B. Quality dot** ||||
| B1 | Look at the companion screen and the staff page's "Call connection" panel. | Green, "Good connection", on both lines. Note the delay in ms. | |
| B2 | Walk away from the laptop with the phone (other end of the building, or outside), keep talking. | The dot may turn amber or red. It must not flicker every second. | |
| **C. Audio-first fallback (real network)** ||||
| C1 | Keep walking until the dot turns red, and stay there for 10 seconds. | Rider screen: Marco's letter and "Marco is still with you. The picture will be back soon." **The voice keeps coming through.** | |
| C2 | Walk back towards the laptop. | After about 10 good seconds a smaller picture returns, after 10 more the full picture. | |
| **D. Automatic reconnect** ||||
| D1 | On the laptop, turn Wi-Fi off for 10 seconds, then on again. Touch nothing else. | Rider screen: "The picture has paused. Please wait a moment.", then the call comes back by itself. Staff page: "reconnected 1 time". | |
| D2 | On the phone, switch the companion page to another app for 30 seconds, then come back. | The call comes back by itself (or within a few seconds of coming back). | |
| **E. Test tools (staff page, "Test tools", inside "Settings" during the ride)** ||||
| E1 | Press **Pretend poor**. | Same as C1, and the companion sees "(simulated by staff)". | |
| E2 | Press **Real connection**. | Same as C2. | |
| E3 | Press **Drop the link once**. | Same as D1. | |

## Optional: a real bad network on demand

Apple's free **Network Link Conditioner** makes the Mac's network slow or lossy
on purpose, with real numbers instead of pretend ones. Download "Additional
Tools for Xcode" from developer.apple.com (free Apple account), open the
Hardware folder, and install Network Link Conditioner. It appears in System
Settings. Try the profiles "3G", "Very Bad Network" and "100% Loss" while the
call runs, and write down which colour and video level each one gives.

## Afterwards

- If the dot turned amber or red when the call still felt fine (or the other way
  round), note the delay and loss the readout showed: we can tune the limits in
  `frontend/lib/connectionQuality.ts`.
- Anything unexpected: write down the time, what you did, and what you saw or heard.
