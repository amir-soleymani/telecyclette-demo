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
- **Cognitive-accessibility principles**
- **Privacy by design**

## 4. Technical design decisions

_TODO:_

- **WebRTC and signaling**
- **Audio-first graceful degradation**
- **Connection stats monitoring**
- **Bluetooth GATT parsing (cadence and heart rate)**
- **Accessibility testing in CI**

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
```

### HTTPS for phones

_TODO (Phase 1): mkcert or tunnel steps, needed for camera and Bluetooth on a phone._

## 6. Limitations and next steps

_TODO:_ TURN server (e.g. coturn) for real-world networks, clinical validation with real users, ethics approval, VR headset testing.

## 7. Disclaimer

Independent learning prototype. Not a medical device. No real patient data is used or stored.
