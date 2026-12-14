# RideAlong

> **Disclaimer:** RideAlong is an independent learning prototype inspired by research on remote cycling for older adults. It is **not** affiliated with any existing project, it is **not** a medical device, and it uses **no real patient data**.

## 1. Summary

_TODO: one paragraph on what RideAlong does and who it is for._

**Demo video (2 min):** _TODO: link to screen recording._

## 2. Screenshots

_TODO: rider, companion and staff screens._

## 3. Clinical design decisions

_TODO (2–3 sentences each, in my own words):_

- **Perceived exertion over heart rate (beta-blockers)**
- **Stop criteria (red-flag checklist)**
- **Mood check before and after**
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
- **Privacy by design**

## 4. Technical design decisions

_TODO:_

- **WebRTC and signaling** _(draft, rewrite in my own words)_: the video and audio go directly from browser to browser with WebRTC, so no paid video service is needed and the server never sees or stores the video. Before the call, the two browsers must swap connection details (an offer, an answer and network routes called ICE candidates). Our FastAPI backend passes these along through a WebSocket "room" identified by a short code; it delivers the messages without reading them.
- **Audio-first graceful degradation**
- **Connection stats monitoring**
- **Bluetooth GATT parsing (cadence and heart rate)** _(draft, rewrite in my own words)_: the cadence sensor speaks the standard Bluetooth "Cycling Speed and Cadence" profile (service `0x1816`). The staff laptop connects to it with Web Bluetooth (Chrome or Edge) and listens to the "CSC Measurement" value (`0x2A5B`). The sensor doesn't send rpm: it sends a running count of pedal turns and the time of the last turn (in 1/1024 s). We work out rpm from how much both grew since the previous message, allowing for the 16-bit counters starting again from 0, and show 0 when no new turn arrives for 3 seconds. The parsing is in small pure functions (`frontend/lib/cadence.ts`) with tests that feed them hand-made byte messages. The sensor connects to the staff laptop rather than the rider's screen, so the rider never has to deal with pairing. Staff then send the value through the session's room once per second.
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
uvicorn app.main:app --reload
```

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
- **Rooms are kept in memory.** Restarting the backend forgets all open sessions. Sessions move to the database in a later phase.

_TODO:_ clinical validation with real users, ethics approval, VR headset testing.

## 7. Disclaimer

Independent learning prototype. Not a medical device. No real patient data is used or stored.
