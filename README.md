# RideAlong

[![CI](https://github.com/amir-soleymani/telecyclette-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/amir-soleymani/telecyclette-demo/actions/workflows/ci.yml)

A live cycling companion for older adults in care homes: the rider pedals indoors, a family member or volunteer rides outdoors, and they see and talk to each other.

- **[Watch the 3-minute demo](docs/demo.mp4)**
- **[View the screenshots](#2-screenshots)**
- **[136 automated tests](#checks-the-same-ones-ci-runs)**, including accessibility checks, run on every push
- **[Run it locally with Docker Compose](#option-a-everything-in-docker)**: one command, no sensors needed
- **Technology:** Next.js, React and TypeScript · FastAPI and PostgreSQL · WebRTC video · Web Bluetooth · Playwright and pytest

[![A frame of the demo video: the staff laptop, the rider's tablet and the companion's phone side by side, with a caption](docs/screenshots/demo-poster.jpg)](docs/demo.mp4)

> **Disclaimer:** RideAlong is an independent learning prototype inspired by the [Telecyclette](https://www.telecyclette.eu/) research project. It is **not** affiliated with Telecyclette or any other project, it is **not** a medical device, and it uses **no real patient data**.

## 1. Summary

RideAlong lets an older person in a care home go for a bike ride with someone they love, without leaving the building. The rider pedals an indoor exercise bike in front of a tablet. A family member or volunteer rides a real bike outdoors with a phone on the handlebars, and the rider sees the route live and talks with them. Care staff follow the ride on a simple safety panel: pedaling, how hard it feels to the rider, the connection, and a one-tap stop. After the ride, staff and family get a one-page report, and researchers get a clean CSV/JSON export.

**The idea is not mine.** [Telecyclette](https://www.telecyclette.eu/the-project/), led by Vita-Salute San Raffaele University in Milan, already pairs older adults with a "biking buddy" who rides a real bike outdoors, using a [360° camera, a VR headset and 5G streaming](https://www.telecyclette.eu/the-device/). Its team also [studied how very old people experience virtual biking](https://doi.org/10.3390/ijerph20031671). RideAlong is much simpler (a flat video on a tablet, no VR). I built it to learn how such a system works, and to explore three things around the ride itself:

- **Reliability:** what the rider sees and hears when the connection gets bad or drops.
- **Accessibility:** a rider screen for people with memory, sight, hearing or movement problems, checked by automated tests.
- **A staff view:** check-ins, soft limits and a one-tap stop for the care worker next to the bike.

**How it was built: AI-assisted development.** I planned the project in phases and directed Claude Code, an AI coding assistant, through each one. It wrote code and first drafts of the documentation from my plan; I decided what to build and approved each phase before it was committed. Automated tests, accessibility checks and CI run on every push, so the result doesn't rest on trusting the AI's output.

**What it shows I can do:** real-time video (WebRTC) with graceful fallback to audio, Bluetooth sensor parsing, a clinical safety design (perceived exertion instead of heart rate, red-flag stop criteria, mood check), interfaces for people with cognitive impairment, poor sight and hearing loss, automated accessibility tests in CI, and research-ready data with privacy by design.

**About the demo video:** nobody filmed it by hand. A script plays a whole ride in the real app, from the home page to the report (staff, rider and companion side by side, with the part being explained lit up) while Kokoro, an open-source voice that runs on the laptop, reads the narration (the Mac voice if Kokoro is not set up). To change the words, edit `frontend/demo/script.ts` and run `npm run demo-video` in `frontend/` (needs macOS for the voice and `ffmpeg`).

## 2. Screenshots

| Rider: riding with Marco | Rider: "How hard does this feel?" |
|---|---|
| ![The rider's tablet: "Riding with Marco along the river", the live video framed by a soft peach glow, and a Read aloud button](docs/screenshots/rider-riding.png) | ![Five large faces from Very easy to Very hard](docs/screenshots/rider-exertion.png) |
| **Rider: weak connection, voice only** | **Rider: mood before the ride** |
| ![The companion's initial and "Marco is still with you. The picture will be back soon."](docs/screenshots/rider-picture-off.png) | ![Five mood faces from Very sad to Very happy](docs/screenshots/rider-mood.png) |

The staff page follows the ride in three steps. During the ride everything stays on one screen, so staff see the whole picture at a glance and the red flags are always one tap away. Before and after, each step only shows what is needed then.

| Staff, step 1: set up | Staff, step 2: ride | Staff, step 3: after |
|---|---|---|
| ![Check the call, safety limits, the pedaling check and the links to share](docs/screenshots/staff-setup.png) | ![Large ride time, pedaling and exertion, the red flags in a column that stays in view, and a closed Settings section](docs/screenshots/staff.png) | ![How the ride ended, the mood before and after, and the button to the report](docs/screenshots/staff-after.png) |

| Session report | Companion (phone) |
|---|---|
| ![Key numbers, mood before and after, pedaling and exertion chart](docs/screenshots/report.png) | ![The rider's video full screen, with who they are riding with and the call quality at the top and the pedaling speed at the bottom](docs/screenshots/companion.png) |

The camera pictures in the screenshots and the demo video are free stock footage, not a real RideAlong ride: a first-person ride along a riverside path as the companion's camera, and an older man on an exercise bike as the rider's camera (credits below). A small recording-only script plays each clip as that screen's camera (`frontend/demo/realCameras.ts`). To retake everything, run in `frontend/`: `npm run demo-footage` once (downloads the clips, about 90 MB), then `npm run screenshots` and `npm run demo-video` (needs `ffmpeg`). Without the clips, the screenshots fall back to a drawn riverside path.

**Footage credits:** riverside ride, [Pexels video 41726243](https://www.pexels.com/video/41726243/); man on an exercise bike, [Pexels video 6892538](https://www.pexels.com/video/6892538/). Both are used under the [Pexels licence](https://www.pexels.com/license/).

The look ("warm companion": cream, deep teal, soft peach, rounded cards, the round Nunito font) was chosen to feel like a friendly visit rather than a hospital machine. It was picked from three mocked-up directions after looking at existing care-home cycling products, senior tablets and tele-rehab dashboards.

### Try it in 5 minutes on one laptop

1. Start everything: `docker compose up --build` (or Option B below), then open http://localhost:3000.
2. **See a finished ride first.** Click **See the session reports** and open the demo ride (Rose, R-0042). It shows the 20-minute ride, the short rest at minute 11, one exertion check-in without an answer, and the mood going from Okay to Happy. Try **Download CSV**.
3. **Start a live ride.** Click **Start a ride session**, type the first names (e.g. Carlo and Marco) and a place, and press **Create session**. The staff page opens on the **Set up** step.
4. Open the **rider** link in a new tab: it joins by itself. Open the **companion** link in another tab and press **Join the ride**. Allow the camera and microphone. Each tab shows the other's video (the same webcam twice).
5. On the staff tab, check both connection lines are green and press **Start the ride** (the page moves to the **Ride** step), answer the mood question on the rider tab, then press the **Up arrow** key a few times, to about 45 rpm: the rider's video gets a soft peach glow, and the companion sees the number.
6. Press **Ask how hard it feels now** and answer on the rider tab. Open **Settings**, then **Test tools**, and press **Pretend poor**: after a few seconds the rider sees "Marco is still with you", and the sound keeps going.
7. Press **Finish the ride**: the staff tab moves to the **After** step. Answer the "after" mood question on the rider tab, then click **Open the session report**.

## 3. Clinical design decisions

- **Perceived exertion over heart rate (beta-blockers)**: older people often take drugs that control their heart rate, such as beta-blockers. Their condition can be getting worse while the drug keeps the heart rate steady, so a normal-looking number can be falsely reassuring. A [review of exercise with beta-blockers](https://doi.org/10.2165/00007256-199621030-00003) found perceived exertion a reasonable way to monitor intensity, especially after some practice. Every 3 minutes the rider is asked "How hard does this feel?" with five pictures, from "Very easy" to "Very hard", based on the idea of the Borg and [OMNI](https://pubmed.ncbi.nlm.nih.gov/14707775/) scales. My five-picture version is a simplification and has not been validated; the OMNI cycling study itself tested adults aged 18 to 32. One tap answers; with no answer the question goes away after 30 seconds, without any penalty for the rider. Heart rate (optional Bluetooth strap) is shown to staff as supporting information only, always with the note "Unreliable if on beta-blockers or similar medications", and it never raises an alert.
- **Soft limits that suggest, not decide**: before the ride, staff choose a longest ride time and an exertion level above which a rest should be considered. If the rider's latest answer is above it, or they say "Very hard" twice in a row, or the time is up, the staff panel shows a suggestion. Nothing changes for the rider: the person next to the bike knows the rider and makes the decision.
- **Silence is a signal too**: a rider who stops answering may just be enjoying the view, or may be unwell. The app can't tell, so when a check-in goes unanswered, the staff panel asks staff to look at the rider. The rider sees nothing, and the message goes away once they answer a later check-in. A mood question left open never blocks the safety check-in.
- **Stop criteria (red-flag checklist)**: a one-tap list: chest pain, dizziness, unusual breathlessness, pallor or sweating, sudden confusion, or the rider asks to stop. Most of these are among the reasons to stop an exercise test in the [American Heart Association's exercise standards](https://doi.org/10.1161/CIR.0b013e31829b5b44); I added sweating and sudden confusion. One tap ends the ride on all three screens, with no "Are you sure?", because stopping is always the safe direction. The reason and time are saved for the report. The rider sees a calm "A helper is with you", and the companion only learns that the ride stopped early.
- **Mood check before and after**: five large faces, from "Very sad" to "Very happy", with the word under each and a read-aloud button. Asked when the ride starts and when it finishes normally (not after a red flag), it gives the "did it help?" signal for the report. There is no time limit, and staff can take the question away if the rider doesn't want to answer.
- **Cognitive-accessibility principles**: the rider's screen should be as simple as possible, with nothing confusing or stressful. These are the rules that follow from that, and why each one is there.
  - _One thing at a time, same layout every ride:_ fewer choices and no surprises make a screen easier to use with memory or attention problems.
  - _Joins by itself:_ the rider never has to type a code or find a button to start.
  - _Always says who and where ("Riding with Marco along the river"):_ a constant reminder helps someone who loses track of what is happening.
  - _Calm messages without technical words:_ an error text can worry or confuse; the rider only needs to know what to do, even if that is nothing.
  - _Text of at least 24 px and 7:1 contrast (WCAG AAA):_ readable with low vision and from the seat of a bike.
  - _Buttons of at least 72 px:_ easier to hit with a tremor or stiff hands.
  - _Read aloud button:_ helps people who find reading hard or don't have their glasses on.
  - _No animations:_ movement can distract, or cause dizziness. The one exception is the soft glow while pedaling, which fades in and out slowly over 2 seconds, and at once on devices set to "reduce motion".
  - _Gentle pedaling feedback, no numbers:_ a soft glow around the video while the rider pedals. No speed, score or target, so the ride never feels like a test or a race. The companion sees the number and can encourage them in person.
- **Privacy by design**: no video or audio is ever recorded. A ride started in the app is saved without any name: the database gets only the session code, the safety settings, the mood answers and timestamped events (cadence, heart rate and connection quality every 10 seconds, exertion answers, alerts, the stop). The rider's age, used only for the heart-rate estimate, stays in the staff browser tab and is never saved. The rider's and companion's first names that staff type for a session stay in the backend's memory and are gone when it restarts. The database also has a rider table (pseudonym, first name, notes for staff) for a future rider list; today it holds only the two made-up demo riders, which is why the demo report shows "Rose". The medical reason for a stop is shown only to staff.

## 4. Technical design decisions

- **WebRTC and signaling**: the video and audio go directly from browser to browser with WebRTC, so no paid video service is needed and the server never sees or stores the video. Before the call, the two browsers must swap connection details (an offer, an answer and network routes called ICE candidates). Our FastAPI backend passes these along through a WebSocket "room" identified by a short code; it delivers the messages without reading them.
- **Audio-first graceful degradation**: when the connection gets worse, the video is reduced first and the sound is never touched. Many older riders have little contact with their family and may already feel left alone. If the call went silent, the ride could bring that feeling back, so the companion's voice is the last thing to go. Good connection: full video. Weak: half the width and height and at most 250 kbit/s. Poor: no video, sound only, and the rider sees the companion's initial with "Marco is still with you. The picture will be back soon." instead of a frozen frame. Each browser judges the video it *receives* (only the receiver can see how well it arrives) and asks the other side for more or less with a small `video-level` message. The sender changes its WebRTC encoding (`active`, `scaleResolutionDownBy`, `maxBitrate`) without restarting the call. Stepping down happens at once; stepping back up needs 10 good seconds per level ("hysteresis"), so a connection on the edge doesn't switch the video on and off every few seconds. The rules are pure functions in `frontend/lib/videoFallback.ts`.
- **Connection stats monitoring**: every 2 seconds each browser reads `RTCPeerConnection.getStats()` and works out packet loss, jitter and round-trip time since the last reading (`frontend/lib/callStats.ts`). Loss above 3% or a round trip above 300 ms counts as weak (amber); above 10% or 800 ms as poor (red). These are common rules of thumb for video calls, to be tuned after real-device tests. The colour only changes after 3 readings in a row agree, so one bad second doesn't make it flicker (`frontend/lib/connectionQuality.ts`). The companion and staff see a dot with words next to it (colour alone isn't accessible); the rider never sees technical information. Each browser sends its latest reading to the backend, which shows both sides on the staff page and saves one reading per browser every 10 seconds as a `connection` event for the session report.
- **Automatic reconnect**: nobody, least of all the rider, should have to press anything after a dropout. If the WebSocket to the backend drops, the browser tries again after 1, 2, 4 and 8 seconds, then every 10 seconds ("exponential backoff", so a struggling network isn't flooded), checks the room still exists, and the call is set up again. If the call itself fails, the companion (who places the call) repairs it: first an ICE restart, which keeps the call and only looks for a new network route, then, if that hasn't worked within 10 seconds, a completely new call. When the same role opens the session in a second tab, the backend closes the old one with the WebSocket close code 4000 ("replaced"), so the two tabs don't keep pushing each other out.
- **Simulated data is always labelled**: the pedaling and heart-rate simulators make the demo work without sensors. Every saved sample must say whether it is `simulated`, the backend refuses it otherwise, and the report shows a note when its numbers are simulated. When a Bluetooth cadence sensor is chosen but not connected, nothing is saved, because a 0 would wrongly say the rider stopped.
- **Testing connection problems**: bad networks are hard to produce on demand, so the staff page has test tools that make both browsers pretend the connection is weak or poor, or drop their link once. Only the measured numbers are replaced; everything after that is the real code path. Readings taken while pretending are saved with `simulated: true` and left out of the report. The browser tests use the same idea, plus Playwright's `routeWebSocket` to cut a real WebSocket.
- **Bluetooth GATT parsing (cadence and heart rate)**: the cadence sensor speaks the standard Bluetooth "Cycling Speed and Cadence" profile (service `0x1816`). The staff laptop connects to it with Web Bluetooth (Chrome or Edge) and listens to the "CSC Measurement" value (`0x2A5B`). The sensor doesn't send rpm: it sends a running count of pedal turns and the time of the last turn (in 1/1024 s). We work out rpm from how much both grew since the previous message, allowing for the 16-bit counters starting again from 0, and show 0 when no new turn arrives for 3 seconds. The parsing is in small pure functions (`frontend/lib/cadence.ts`) with tests that feed them hand-made byte messages. The sensor connects to the staff laptop rather than the rider's screen, so the rider never has to deal with pairing. Staff then send the value through the session's room once per second. No physical sensor has been tested yet.
- **Database and migrations**: three small tables (`rider`, `session`, `event`), described as SQLAlchemy models in `backend/app/models.py`. Every event during a ride (cadence, exertion answer, heart rate, connection quality, alert, stop) is one row with a timestamp and a small JSON value, so new kinds of event don't need new columns. The tables are created by Alembic migrations (`backend/migrations/versions/`): numbered files that can be applied and undone, so every copy of the database has the same structure. A test checks that the migrations still match the models.
- **Safety layer**: the backend asks the rider's screen a question through the WebSocket and remembers it, so a rider who reloads still sees it. The 3-minute check-in is an asyncio background task per ride, cancelled when the ride ends. Alerts are not stored: a pure function (`backend/app/alerts.py`) works them out from the saved answers each time, so they can't disagree with the data, and only staff pressing "Noted" is saved. The staff panel asks the backend for news every 2 seconds ("polling"), which is simple and survives a page reload.
- **Session report and research export**: after the ride, `backend/app/report.py` works out the report from the saved events with pure functions (duration, average pedaling counting only the moments the rider pedaled, exertion answers, mood change, the share of good, weak and poor connection reports, leaving out simulated ones). The report page draws the cadence and exertion chart as plain SVG, with no chart library, and prints cleanly on one page (`print:` styles hide the buttons). The same events download as CSV or JSON, one row per event with minutes from the start, documented in [docs/data-dictionary.md](docs/data-dictionary.md). The export holds the pseudonym only, never the first name. A seed script (`python -m app.seed`) adds two made-up riders and one finished ride, so the report has something to show on a fresh install; Docker runs it on every start, and it does nothing if the data is already there.
- **Accessibility testing in CI**: Playwright opens each page in a real browser and axe-core checks it against the WCAG 2.2 AA rules that a program can test. The rider's screen also has to pass our stricter rules (7:1 contrast, 72 px buttons, 24 px text, no scrolling). A violation makes CI fail. Automatic checks find only part of the problems, so testing with real users would still be needed.

## 5. How to run it

### Project layout

```
backend/    Python + FastAPI API (port 8000)
frontend/   Next.js + TypeScript + Tailwind web app (port 3000)
docs/       Data dictionary, real-device test checklist, screenshots
docker-compose.yml   Runs database, backend and frontend together
.github/workflows/   CI checks that run on GitHub
```

### Option A: everything in Docker

Needs [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
docker compose up --build
```

Then open http://localhost:3000. The page should say "Backend and database are running."
The API health check is at http://localhost:8000/health. Stop everything with `Ctrl+C`, then `docker compose down`.

### Option B: run the code directly (faster while developing)

Start only the database in Docker:

```bash
docker compose up db
```

Backend (in a second terminal, needs Python 3.12+):

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
alembic upgrade head             # create or update the database tables
python -m app.seed               # add the demo riders and the demo ride (once)
uvicorn app.main:app --reload
```

`alembic upgrade head` only changes something when there is a new migration, so it's safe to run every time. (In Docker, the backend runs it by itself when it starts.)

Frontend (in a third terminal, needs Node.js 22+):

```bash
cd frontend
npm install
npm run dev
```

### Checks (the same ones CI runs)

```bash
# backend/
ruff check . && ruff format --check . && pytest

# frontend/
npm run lint && npm run typecheck && npm run build

# frontend/, browser tests (needs the backend's .venv from Option B).
# The first time, download the test browser: npx playwright install chromium
npm run e2e
```

### Try a video call on one laptop

1. Start the database, backend and frontend (Option B above).
2. Open http://localhost:3000/staff and press **Create session**.
3. Open the rider link in one tab: it joins by itself. Open the companion link in another tab and press **Join the ride**. Allow the camera and microphone in both.
4. Each tab should show the other tab's video. Both tabs use the same webcam, so you will see yourself twice.

### Try the cadence (no sensor needed)

1. Start a call as above, from **Create session** on http://localhost:3000/staff. The staff tab now shows the session and a **Pedaling (cadence)** panel.
2. Keep **Simulator** chosen and move the slider (or press the Up and Down arrow keys) to, say, 60 rpm. The number moves there smoothly, with a little wobble like real pedaling.
3. The companion tab shows "Rider's pedaling: 60 rpm". The rider tab shows a soft peach glow around the video while the speed is above 10 rpm, and no number.
4. With a real sensor: choose **Bluetooth sensor**, turn the pedals to wake the sensor, press **Connect cadence sensor** and pick it from the browser's list. This needs Chrome or Edge, on `localhost` or HTTPS.

### Try the safety layer (no sensor needed)

1. Start a call as above. On the staff tab, choose the **Longest ride time** and **Suggest a rest if the rider answers above**, type an age if you like, and press **Start the ride**. The timer starts.
2. The rider tab asks "How are you feeling today?". Tap a face: the staff tab shows it under **Mood**.
3. Press **Ask how hard it feels now** (or wait 3 minutes). Answer on the rider tab. An answer above your limit shows an amber suggestion at the top of the staff tab; press **Noted**. If nobody answers for 30 seconds, staff are asked to check on the rider.
4. Optional: open **Settings** and choose **Heart-rate simulator** and move the slider.
5. End the ride with **Finish the ride** (the rider is asked how they feel now) or with one of the red-flag buttons (the ride stops at once on all screens).

### Try the connection tools (no bad network needed)

1. Start a call as above. On the staff tab, the **Call connection** panel shows a green dot for each side.
2. Open **Test tools: simulate a bad connection** at the bottom of the staff tab (during the ride it is inside **Settings**) and press **Pretend poor**. After about 6 seconds the rider tab shows the companion's initial and "Marco is still with you. The picture will be back soon.", while the sound keeps playing. The companion tab says its video is paused.
3. Press **Real connection**: after about 10 seconds a smaller picture comes back, and after 10 more the full picture.
4. Press **Drop the link once**: both tabs lose their link to the backend and come back by themselves. The staff panel shows "reconnected 1 time".

For a test on real devices (phone and laptop, sound quality, a real weak network), follow [docs/real-device-test.md](docs/real-device-test.md).

### HTTPS for phones

Browsers only allow the camera, microphone and Bluetooth on secure pages: `https://` addresses, or `localhost`. A phone reaches the laptop through its Wi-Fi address (like `192.168.1.23`), which is not `localhost`, so we need HTTPS with a certificate. [mkcert](https://github.com/FiloSottile/mkcert) makes certificates that your own devices can trust. The laptop and the phone must be on the same Wi-Fi.

**One-time setup (macOS):**

```bash
brew install mkcert
mkcert -install                      # creates your own small "certificate authority" and trusts it on the laptop
ipconfig getifaddr en0               # prints the laptop's Wi-Fi address, e.g. 192.168.1.23
mkdir certs                          # in the project folder (it's in .gitignore, never commit it)
mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1 192.168.1.23
```

Replace `192.168.1.23` with your own address. If your Wi-Fi address changes, run the last command again.

**Each time you test with a phone:**

Backend (with HTTPS, reachable from other devices, and allowing the phone's page address):

```bash
cd backend
source .venv/bin/activate
FRONTEND_ORIGINS=https://localhost:3000,https://192.168.1.23:3000 \
  uvicorn app.main:app --reload --host 0.0.0.0 \
  --ssl-keyfile ../certs/key.pem --ssl-certfile ../certs/cert.pem
```

Frontend:

```bash
cd frontend
npm run dev:https
```

Then open `https://localhost:3000/staff` on the laptop, create a session, and open the companion link on the phone (`https://192.168.1.23:3000/companion/CODE`).

**Make the phone trust the certificate.** Run `mkcert -CAROOT` to find the folder with `rootCA.pem`, send that file to the phone (AirDrop or email), then:

- **iPhone:** open the file and install the profile (Settings > Profile Downloaded), then turn it on in Settings > General > About > Certificate Trust Settings.
- **Android:** Settings > Security > Encryption & credentials > Install a certificate > CA certificate.

Quick alternative for a short test: on the phone, open `https://192.168.1.23:8000/health` and `https://192.168.1.23:3000` and accept the browser warning on each. Do the backend one first, otherwise the call page can't reach the backend.

If the phone can't connect: check both devices are on the same Wi-Fi (guest networks often block devices from seeing each other), and that the macOS firewall allows incoming connections for Python and Node.

## 6. Limitations and next steps

**What has been tested, and what not yet.** Everything above is covered by automated tests: 74 backend tests (pytest) and 62 browser tests (Playwright, with axe-core accessibility checks), run on every push by GitHub Actions. The browser tests run both sides of the call in one Chrome with a fake camera. **Not tested yet:** a call between real devices on a real network (the checklist is ready in [docs/real-device-test.md](docs/real-device-test.md)), and real Bluetooth cadence and heart-rate sensors (the byte parsing is tested with hand-made sensor messages, but no physical sensor has been connected yet).

- **TURN server.** The app uses a free public STUN server, which helps browsers find a direct route to each other. That works on most home Wi-Fi, but many hospital, care-home and mobile networks block direct routes. Real-world use would need a TURN server (e.g. coturn), which relays the video when no direct route exists.
- **Rooms are kept in memory.** The rides and their events are saved in the database, but the open rooms (who is connected, the open question, the check-in timer) live in the backend's memory. Restarting the backend during a ride ends it (the rider's screen then calmly says the ride is not open).
- **The staff page doesn't reconnect by itself.** The rider's and companion's pages do; the staff page asks staff to reload if its link drops.
- **The connection limits are rules of thumb.** 3%/300 ms (weak) and 10%/800 ms (poor) still need tuning with real devices and networks.
- **No login.** Anyone who knows a session code can open its pages, use the staff actions, or open a report. Real use would need staff accounts and access control.
- **The demo ride is invented.** Rose's ride in the reports is made-up data, marked as simulated.
- **Riders aren't chosen yet.** Staff can't pick a rider when they create a session, so new rides have no pseudonym (the demo ride has one). A rider list with photos, so the rider sees the companion's face instead of an initial, is the next step.
- **Soft limits and red flags are not clinically validated.** They would need review by a clinical team.
- **The companion's own safety needs more work.** Riding a bike while looking at a phone is dangerous. The companion's screen shows little text, but a real version should work by voice alone.

**Next steps:** testing with real devices and sensors; co-design and usability testing with older adults and care staff; ethics approval and a small feasibility study; live captions for riders with hearing loss; a comfort vignette for shaky outdoor video; testing on VR headsets.

## 7. Disclaimer

Independent learning prototype. Not a medical device. No real patient data is used or stored.
