# RideAlong

> **Disclaimer:** RideAlong is an independent learning prototype inspired by research on remote cycling for older adults. It is **not** affiliated with any existing project, it is **not** a medical device, and it uses **no real patient data**.

## 1. Summary

_TODO: one paragraph on what RideAlong does and who it is for._

**Demo video (2 min):** _TODO: link to screen recording._

## 2. Screenshots

_TODO: rider, companion and staff screens._

## 3. Clinical design decisions

_TODO (2–3 sentences each, in my own words):_

- **Perceived exertion over heart rate (beta-blockers)** _(draft, rewrite in my own words)_: many older adults take beta-blockers, which keep the heart rate artificially low, so a heart-rate target can hide hard work. Every 3 minutes the rider is asked "How hard does this feel?" with five pictures, from "Very easy" to "Very hard", based on the idea of the Borg and OMNI scales. One tap answers; with no answer the question goes away after 30 seconds, without any penalty. Heart rate (optional Bluetooth strap) is shown to staff as supporting information only, always with the note "Unreliable if on beta-blockers or similar medications", and it never raises an alert.
- **Soft limits that suggest, not decide** _(draft, rewrite in my own words)_: before the ride, staff choose a longest ride time and an exertion level above which a rest should be considered. If the rider's latest answer is above it, or they say "Very hard" twice in a row, or the time is up, the staff panel shows a suggestion. Nothing changes for the rider: the person next to the bike knows the rider and makes the decision.
- **Stop criteria (red-flag checklist)** _(draft, rewrite in my own words)_: a one-tap list based on common exercise-safety guidance: chest pain, dizziness, unusual breathlessness, pallor or sweating, sudden confusion, or the rider asks to stop. One tap ends the ride on all three screens, with no "Are you sure?", because stopping is always the safe direction. The reason and time are saved for the report. The rider sees a calm "A helper is with you", and the companion only learns that the ride stopped early.
- **Mood check before and after** _(draft, rewrite in my own words)_: five large faces, from "Very sad" to "Very happy", with the word under each and a read-aloud button. Asked when the ride starts and when it finishes normally (not after a red flag), it gives the "did it help?" signal for the report. There is no time limit, and staff can take the question away if the rider doesn't want to answer.
- **Cognitive-accessibility principles** _(draft, rewrite in my own words)_: the design rules for the rider's screen, and why each one is there.
  - _One thing at a time, same layout every ride:_ fewer choices and no surprises make a screen easier to use with memory or attention problems.
  - _Joins by itself:_ the rider never has to type a code or find a button to start.
  - _Always says who and where ("Riding with Marco along the river"):_ a constant reminder helps someone who loses track of what is happening.
  - _Calm messages without technical words:_ an error text can worry or confuse; the rider only needs to know what to do, even if that is nothing.
  - _Text of at least 24 px and 7:1 contrast (WCAG AAA):_ readable with low vision and from the seat of a bike.
  - _Buttons of at least 72 px:_ easier to hit with a tremor or stiff hands.
  - _Read aloud button:_ helps people who find reading hard or don't have their glasses on.
  - _No animations:_ movement can distract, or cause dizziness. The one exception is the soft glow while pedaling, which fades in and out slowly over 2 seconds, and at once on devices set to "reduce motion".
  - _Gentle pedaling feedback, no numbers:_ a soft glow around the video while the rider pedals. No speed, score or target, so the ride never feels like a test or a race. The companion sees the number and can encourage them in person.
- **Privacy by design** _(draft, rewrite in my own words)_: no video or audio is ever recorded. The database holds a pseudonym and a first name, the safety settings, and timestamped events (cadence, heart rate and connection quality every 10 seconds, exertion answers, alerts, the stop). The rider's age, used only for the heart-rate estimate, stays in the staff browser tab and is never saved. The medical reason for a stop is shown only to staff.

## 4. Technical design decisions

_TODO:_

- **WebRTC and signaling** _(draft, rewrite in my own words)_: the video and audio go directly from browser to browser with WebRTC, so no paid video service is needed and the server never sees or stores the video. Before the call, the two browsers must swap connection details (an offer, an answer and network routes called ICE candidates). Our FastAPI backend passes these along through a WebSocket "room" identified by a short code; it delivers the messages without reading them.
- **Audio-first graceful degradation** _(draft, rewrite in my own words)_: when the connection gets worse, the video is reduced first and the sound is never touched, because for an isolated older person the companion's voice matters more than the picture. Good connection: full video. Weak: half the width and height and at most 250 kbit/s. Poor: no video, sound only, and the rider sees the companion's initial with "Marco is still with you. The picture will be back soon." instead of a frozen frame. Each browser judges the video it *receives* (only the receiver can see how well it arrives) and asks the other side for more or less with a small `video-level` message. The sender changes its WebRTC encoding (`active`, `scaleResolutionDownBy`, `maxBitrate`) without restarting the call. Stepping down happens at once; stepping back up needs 10 good seconds per level ("hysteresis"), so a connection on the edge doesn't switch the video on and off every few seconds. The rules are pure functions in `frontend/lib/videoFallback.ts`.
- **Connection stats monitoring** _(draft, rewrite in my own words)_: every 2 seconds each browser reads `RTCPeerConnection.getStats()` and works out packet loss, jitter and round-trip time since the last reading (`frontend/lib/callStats.ts`). Loss above 3% or a round trip above 300 ms counts as weak (amber); above 10% or 800 ms as poor (red). These are common rules of thumb for video calls, to be tuned after real-device tests. The colour only changes after 3 readings in a row agree, so one bad second doesn't make it flicker (`frontend/lib/connectionQuality.ts`). The companion and staff see a dot with words next to it (colour alone isn't accessible); the rider never sees technical information. Each browser sends its latest reading to the backend, which shows both sides on the staff page and saves one reading per browser every 10 seconds as a `connection` event for the session report.
- **Automatic reconnect** _(draft, rewrite in my own words)_: nobody, least of all the rider, should have to press anything after a dropout. If the WebSocket to the backend drops, the browser tries again after 1, 2, 4 and 8 seconds, then every 10 seconds ("exponential backoff", so a struggling network isn't flooded), checks the room still exists, and the call is set up again. If the call itself fails, the companion (who places the call) repairs it: first an ICE restart, which keeps the call and only looks for a new network route, then, if that hasn't worked within 10 seconds, a completely new call. When the same role opens the session in a second tab, the backend closes the old one with the WebSocket close code 4000 ("replaced"), so the two tabs don't keep pushing each other out.
- **Testing connection problems** _(draft, rewrite in my own words)_: bad networks are hard to produce on demand, so the staff page has test tools that make both browsers pretend the connection is weak or poor, or drop their link once. Only the measured numbers are replaced; everything after that is the real code path. Readings taken while pretending are saved with `simulated: true`, so pretend data can never be mistaken for real data. The browser tests use the same idea, plus Playwright's `routeWebSocket` to cut a real WebSocket.
- **Bluetooth GATT parsing (cadence and heart rate)** _(draft, rewrite in my own words)_: the cadence sensor speaks the standard Bluetooth "Cycling Speed and Cadence" profile (service `0x1816`). The staff laptop connects to it with Web Bluetooth (Chrome or Edge) and listens to the "CSC Measurement" value (`0x2A5B`). The sensor doesn't send rpm: it sends a running count of pedal turns and the time of the last turn (in 1/1024 s). We work out rpm from how much both grew since the previous message, allowing for the 16-bit counters starting again from 0, and show 0 when no new turn arrives for 3 seconds. The parsing is in small pure functions (`frontend/lib/cadence.ts`) with tests that feed them hand-made byte messages. The sensor connects to the staff laptop rather than the rider's screen, so the rider never has to deal with pairing. Staff then send the value through the session's room once per second.
- **Database and migrations** _(draft, rewrite in my own words)_: three small tables (`rider`, `session`, `event`), described as SQLAlchemy models in `backend/app/models.py`. Every event during a ride (cadence, exertion answer, heart rate, connection quality, alert, stop) is one row with a timestamp and a small JSON value, so new kinds of event don't need new columns. The tables are created by Alembic migrations (`backend/migrations/versions/`): numbered files that can be applied and undone, so every copy of the database has the same structure. A test checks that the migrations still match the models.
- **Safety layer** _(draft, rewrite in my own words)_: the backend asks the rider's screen a question through the WebSocket and remembers it, so a rider who reloads still sees it. The 3-minute check-in is an asyncio background task per ride, cancelled when the ride ends. Alerts are not stored: a pure function (`backend/app/alerts.py`) works them out from the saved answers each time, so they can't disagree with the data, and only staff pressing "Noted" is saved. The staff panel asks the backend for news every 2 seconds ("polling"), which is simple and survives a page reload.
- **Accessibility testing in CI** _(draft, rewrite in my own words)_: Playwright opens each page in a real browser and axe-core checks it against the WCAG 2.2 AA rules that a program can test. The rider's screen also has to pass our stricter rules (7:1 contrast, 72 px buttons, 24 px text, no scrolling). A violation makes CI fail. Automatic checks find only part of the problems, so testing with real users would still be needed.

## 5. How to run it

### Project layout

```
backend/    Python + FastAPI API (port 8000)
frontend/   Next.js + TypeScript + Tailwind web app (port 3000)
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

1. Start a call as above, from **Create session** on http://localhost:3000/staff. The staff tab now shows the session and a **Pedaling speed** panel.
2. Keep **Simulator** chosen and move the slider (or press the Up and Down arrow keys) to, say, 60 rpm. The number moves there smoothly, with a little wobble like real pedaling.
3. The companion tab shows "Rider's pedaling: 60 rpm". The rider tab shows a soft green glow around the video while the speed is above 10 rpm, and no number.
4. With a real sensor: choose **Bluetooth sensor**, turn the pedals to wake the sensor, press **Connect cadence sensor** and pick it from the browser's list. This needs Chrome or Edge, on `localhost` or HTTPS.

### Try the safety layer (no sensor needed)

1. Start a call as above. On the staff tab, choose the **Longest ride time** and **Suggest a rest if the rider answers above**, type an age if you like, and press **Start the ride**. The timer starts.
2. The rider tab asks "How are you feeling today?". Tap a face: the staff tab shows it under **Mood**.
3. Press **Ask how hard it feels now** (or wait 3 minutes). Answer on the rider tab. An answer above your limit shows an amber suggestion at the top of the staff tab; press **Noted**.
4. Optional: under **Heart rate**, choose **Heart-rate simulator** and move the slider.
5. End the ride with **Finish the ride** (the rider is asked how they feel now) or with one of the red-flag buttons (the ride stops at once on all screens).

### Try the connection tools (no bad network needed)

1. Start a call as above. On the staff tab, the **Call connection** panel shows a green dot for each side.
2. Open **Test tools: simulate a bad connection** at the bottom of the staff tab and press **Pretend poor**. After about 6 seconds the rider tab shows the companion's initial and "Marco is still with you. The picture will be back soon.", while the sound keeps playing. The companion tab says its video is paused.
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

- **TURN server.** The app uses a free public STUN server, which helps browsers find a direct route to each other. That works on most home Wi-Fi, but many hospital, care-home and mobile networks block direct routes. Real-world use would need a TURN server (e.g. coturn), which relays the video when no direct route exists.
- **Rooms are kept in memory.** The rides and their events are saved in the database, but the open rooms (who is connected, the open question, the check-in timer) live in the backend's memory. Restarting the backend during a ride ends it (the rider's screen then calmly says the ride is not open).
- **The staff page doesn't reconnect by itself.** The rider's and companion's pages do; the staff page asks staff to reload if its link drops.
- **The connection limits are rules of thumb.** 3%/300 ms (weak) and 10%/800 ms (poor) still need tuning with real devices and networks.
- **No login.** Anyone who knows a session code can open its pages and use the staff actions. Real use would need staff accounts and access control.
- **Soft limits and red flags are not clinically validated.** They follow common exercise-safety guidance and would need review by a clinical team.

_TODO:_ clinical validation with real users, ethics approval, VR headset testing.

## 7. Disclaimer

Independent learning prototype. Not a medical device. No real patient data is used or stored.
