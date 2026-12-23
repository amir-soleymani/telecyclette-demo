"""The FastAPI application: the entry point of the backend.

FastAPI is a Python web framework. Each function decorated with
@app.get(...) answers HTTP requests sent to that path.
"""

import asyncio
import json
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import alerts, checkins, connection, report, rooms
from app.config import FRONTEND_ORIGINS
from app.database import database_is_reachable, get_db
from app.models import Event, RideSession

app = FastAPI(title="RideAlong API")

# CORS ("Cross-Origin Resource Sharing"): browsers block a page on one address
# (the frontend, port 3000) from reading responses from another address (this
# API, port 8000) unless the API says it is allowed. This middleware says so.
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    """Health check: tells us the API is running and whether the database answers.

    Docker, CI and the frontend home page use this to check the system is up.
    """
    return {
        "status": "ok",
        "database": "ok" if database_is_reachable() else "unreachable",
    }


class NewRoom(BaseModel):
    """What staff can fill in for a new session.

    Pydantic (part of FastAPI) checks the data for us: text that is too long is
    refused, and spaces around it are removed. All fields are optional. We ask
    for first names only, because the app should hold little personal data.
    """

    model_config = ConfigDict(str_strip_whitespace=True)

    companion_name: str = Field(default="", max_length=30)
    place: str = Field(default="", max_length=40)
    rider_name: str = Field(default="", max_length=30)


@app.post("/rooms", status_code=201)
def create_room(details: NewRoom | None = None) -> dict:
    """Staff create a new ride session and get its room code back.

    201 is the HTTP status code for "Created".
    """
    details = details or NewRoom()
    room = rooms.create_room(details.companion_name, details.place, details.rider_name)
    return {"code": room.code}


# "Annotated[Session, Depends(get_db)]" asks FastAPI to call get_db() and hand
# the endpoint a database session. Writing it once here keeps the endpoints short.
Database = Annotated[Session, Depends(get_db)]


def find_room(code: str) -> rooms.Room:
    """The room with this code, or a 404 answer ("Not Found") if there is none."""
    room = rooms.get_room(code)
    if room is None:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


def as_utc(moment: datetime) -> datetime:
    """Mark a time as UTC if it has no time zone.

    PostgreSQL keeps the time zone, but SQLite (used by the tests) forgets it.
    Without it, the browser would read the time as local time and the timer
    would be off by an hour.
    """
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def ride_details(ride: RideSession, room: rooms.Room) -> dict:
    """What the staff page needs to know about a ride: timer, limits, answers so far."""
    question = room.question or {"type": "none"}
    return {
        # The ride's number in the database, for the link to its report.
        "session_id": ride.id,
        "started_at": as_utc(ride.started_at).isoformat(),
        # Both stay empty (null) until the ride ends (see stop_ride).
        "ended_at": as_utc(ride.ended_at).isoformat() if ride.ended_at else None,
        "stop_reason": ride.stop_reason,
        "max_duration_min": ride.max_duration_min,
        "exertion_ceiling": ride.exertion_ceiling,
        "mood_before": ride.mood_before,
        "mood_after": ride.mood_after,
        # What the rider's screen is asking right now.
        "asking_mood": question.get("moment") if question["type"] == "ask-mood" else None,
        "asking_exertion": question["type"] == "ask-exertion",
        # Every exertion check-in so far, oldest first. level is None when the
        # rider didn't answer within 30 seconds (that is fine, never a penalty).
        "exertion": [
            {"at": as_utc(event.timestamp).isoformat(), "level": event.value["level"]}
            for event in ride.events
            if event.type == "exertion"
        ],
        # Soft-limit alerts that staff haven't marked as "Noted" yet.
        "alerts": [alert for alert in ride_alerts(ride) if alert["key"] not in noted_keys(ride)],
    }


def ride_alerts(ride: RideSession) -> list[dict]:
    """All the soft-limit alerts that apply to this ride right now (see alerts.py)."""
    if ride.ended_at is not None:
        return []  # the ride is over: nothing left to suggest
    check_ins = [
        alerts.CheckIn(event_id=event.id, level=event.value["level"])
        for event in ride.events
        if event.type == "exertion"
    ]
    return alerts.current_alerts(
        check_ins,
        exertion_ceiling=ride.exertion_ceiling,
        started_at=as_utc(ride.started_at),
        max_duration_min=ride.max_duration_min,
        now=datetime.now(UTC),
    )


def noted_keys(ride: RideSession) -> set[str]:
    """The alerts staff have already marked as "Noted"."""
    return {event.value["key"] for event in ride.events if event.type == "alert"}


@app.get("/rooms/{code}")
def get_room(code: str, db: Database) -> dict:
    """Check that a room exists, before a browser turns on its camera to join it.

    "ride" is empty (null) until staff start the ride.
    """
    room = find_room(code)
    ride = db.get(RideSession, room.session_id) if room.session_id else None
    return {
        "code": room.code,
        "connected": list(room.peers),
        "companion_name": room.companion_name,
        "place": room.place,
        "rider_name": room.rider_name,
        "ride": ride_details(ride, room) if ride else None,
        # The latest connection report of each phone, or null if it isn't in
        # the call right now (see connection.py).
        "connection": {role: room.connection.get(role) for role in connection.REPORTING_ROLES},
        "simulation": room.simulation,
    }


class RideSettings(BaseModel):
    """The soft limits staff choose before the ride.

    ge/le mean "greater or equal" and "less or equal": other values are refused.
    The exertion ceiling uses the rider's 5-picture scale, from 1 (very easy)
    to 5 (very hard). The staff panel will suggest a rest above it.
    """

    max_duration_min: int = Field(ge=5, le=60)
    exertion_ceiling: int = Field(ge=2, le=5)


@app.post("/rooms/{code}/start", status_code=201)
async def start_ride(code: str, settings: RideSettings, db: Database) -> dict:
    """Staff press "Start the ride": save the ride in the database and start its clock.

    The rider's screen then asks the first mood question ("before").
    "async def" lets this endpoint send a WebSocket message to the rider.
    """
    room = find_room(code)
    if room.session_id is not None:
        # 409 is the HTTP status code for "Conflict": this ride has already started.
        raise HTTPException(status_code=409, detail="The ride has already started")

    ride = RideSession(
        room_code=room.code,
        max_duration_min=settings.max_duration_min,
        exertion_ceiling=settings.exertion_ceiling,
    )
    db.add(ride)
    db.commit()  # save it for good; the database gives the new row its id
    room.session_id = ride.id
    await room.ask({"type": "ask-mood", "moment": "before"})
    # From now on, ask "How hard does this feel?" every 3 minutes.
    room.checkin_task = asyncio.create_task(checkins.exertion_checkins(room))
    return ride_details(ride, room)


def find_ride(room: rooms.Room, db: Session) -> RideSession:
    """The saved ride of this room, or a 409 answer ("Conflict") if it hasn't started."""
    ride = db.get(RideSession, room.session_id) if room.session_id else None
    if ride is None:
        raise HTTPException(status_code=409, detail="The ride has not started")
    return ride


# Literal["before", "after"]: only these two words are accepted.
Moment = Literal["before", "after"]


class AskMood(BaseModel):
    moment: Moment


@app.post("/rooms/{code}/ask-mood")
async def ask_mood(code: str, asked: AskMood, db: Database) -> dict:
    """Staff ask the mood question again, or at the end of the ride ("after")."""
    room = find_room(code)
    ride = find_ride(room, db)  # only during a ride
    await room.ask({"type": "ask-mood", "moment": asked.moment})
    return ride_details(ride, room)


class MoodAnswer(BaseModel):
    """The rider's answer on the 5-face scale: 1 (very sad) to 5 (very happy)."""

    moment: Moment
    mood: int = Field(ge=1, le=5)


@app.post("/rooms/{code}/mood")
async def answer_mood(code: str, answer: MoodAnswer, db: Database) -> dict:
    """The rider tapped a face: save the answer, and the question goes away."""
    room = find_room(code)
    ride = find_ride(room, db)
    if answer.moment == "before":
        ride.mood_before = answer.mood
    else:
        ride.mood_after = answer.mood
    db.commit()
    room.question = None  # answered: a rider who reloads won't see it again
    return ride_details(ride, room)


@app.post("/rooms/{code}/close-question")
async def skip_question(code: str, db: Database) -> dict:
    """Staff take the question away without an answer (no answer is fine, never a penalty)."""
    room = find_room(code)
    ride = find_ride(room, db)
    await room.close_question()
    return ride_details(ride, room)


@app.post("/rooms/{code}/ask-exertion")
async def ask_exertion_now(code: str, db: Database) -> dict:
    """Staff ask "How hard does this feel?" now, without waiting for the next check-in."""
    room = find_room(code)
    ride = find_ride(room, db)
    if ride.ended_at is not None:
        raise HTTPException(status_code=409, detail="The ride has ended")
    if not await checkins.ask_exertion(room):
        raise HTTPException(status_code=409, detail="The rider is already being asked something")
    return ride_details(ride, room)


# Why a ride ends. "finished" is the normal end. The others are the red flags
# based on common exercise-safety guidance: any of them stops
# the ride at once.
StopReason = Literal[
    "finished",
    "chest-pain",
    "dizziness",
    "breathlessness",
    "pallor-sweating",
    "confusion",
    "rider-asked",
]


class Stop(BaseModel):
    reason: StopReason


@app.post("/rooms/{code}/stop")
async def stop_ride(code: str, stop: Stop, db: Database) -> dict:
    """Staff end the ride, normally ("finished") or because of a red flag.

    The reason and the time are saved. The rider's and the companion's screens
    are told, so they end the call calmly. Only staff see the reason: the
    others are only told whether it was a normal end or an early stop.
    """
    room = find_room(code)
    ride = find_ride(room, db)
    if ride.ended_at is not None:
        raise HTTPException(status_code=409, detail="The ride has already ended")

    early = stop.reason != "finished"
    ride.ended_at = datetime.now(UTC)
    ride.stop_reason = stop.reason
    room.ended = True
    db.add(Event(session_id=ride.id, type="stop", value={"reason": stop.reason, "early": early}))
    db.commit()

    # No more exertion check-ins.
    if room.checkin_task is not None:
        room.checkin_task.cancel()
        room.checkin_task = None

    ended = json.dumps({"type": "ride-ended", "early": early})
    await room.send_to("rider", ended)
    await room.send_to("companion", ended)

    # A red flag: no more questions, staff look after the rider. A normal end:
    # ask how they feel now, for the "did it help?" signal.
    room.question = None
    if not early:
        await room.ask({"type": "ask-mood", "moment": "after"})
    return ride_details(ride, room)


class HeartRate(BaseModel):
    """One heart-rate sample in beats per minute. Values outside 30–230 are sensor errors."""

    bpm: int = Field(ge=30, le=230)
    # True for the simulator's slider. Required, so nothing is saved without
    # saying whether it is a real measurement.
    simulated: bool


@app.post("/rooms/{code}/hr", status_code=201)
async def save_heart_rate(code: str, sample: HeartRate, db: Database) -> dict:
    """The staff page sends a heart-rate sample every 10 seconds while a sensor is on.

    Heart rate is supporting information only (beta-blockers keep it low), so
    it is saved for the report but never triggers an alert.
    """
    room = find_room(code)
    ride = find_ride(room, db)
    if ride.ended_at is not None:
        raise HTTPException(status_code=409, detail="The ride has ended")
    db.add(Event(session_id=ride.id, type="hr", value=sample.model_dump()))
    db.commit()
    return {"saved": True}


class Cadence(BaseModel):
    """One cadence sample in rpm. 0 means the rider stopped. Above 200 is a sensor error."""

    rpm: int = Field(ge=0, le=200)
    simulated: bool  # True for the simulator's slider (see HeartRate)


@app.post("/rooms/{code}/cadence", status_code=201)
async def save_cadence(code: str, sample: Cadence, db: Database) -> dict:
    """The staff page sends a cadence sample every 10 seconds during the ride (for the report)."""
    room = find_room(code)
    ride = find_ride(room, db)
    if ride.ended_at is not None:
        raise HTTPException(status_code=409, detail="The ride has ended")
    db.add(Event(session_id=ride.id, type="cadence", value=sample.model_dump()))
    db.commit()
    return {"saved": True}


class Simulation(BaseModel):
    """A test tool for staff: pretend the connection is bad, to see what happens.

    - weak / poor: both phones pretend their measurements are that bad, until
      staff choose "off" again. Everything else (video fallback, staff panel,
      saving) then works exactly as for a real bad connection.
    - drop: both phones cut their own link to the backend once, as if the
      Wi-Fi dropped. They should reconnect by themselves.
    """

    condition: Literal["off", "weak", "poor", "drop"]


@app.post("/rooms/{code}/simulate")
async def simulate(code: str, simulation: Simulation) -> dict:
    """Staff switch a pretend bad connection on or off (see Simulation)."""
    room = find_room(code)
    if simulation.condition == "drop":
        # A one-off: not remembered, so a phone that joins later isn't cut.
        message = json.dumps({"type": "simulate", "condition": "drop"})
    else:
        room.simulation = None if simulation.condition == "off" else simulation.condition
        message = json.dumps({"type": "simulate", "condition": room.simulation})
    for role in connection.REPORTING_ROLES:
        await room.send_to(role, message)
    return {"simulation": room.simulation}


class NotedAlert(BaseModel):
    key: str = Field(max_length=40)


@app.post("/rooms/{code}/alerts/noted")
async def note_alert(code: str, noted: NotedAlert, db: Database) -> dict:
    """Staff pressed "Noted": the alert goes away, and we save that it was seen, and when."""
    room = find_room(code)
    ride = find_ride(room, db)
    alert = next((alert for alert in ride_alerts(ride) if alert["key"] == noted.key), None)
    if alert is None:
        raise HTTPException(status_code=404, detail="No such alert")
    if noted.key in noted_keys(ride):
        return ride_details(ride, room)  # already noted (for example a double click)
    db.add(Event(session_id=ride.id, type="alert", value={**alert, "noted": True}))
    db.commit()
    return ride_details(ride, room)


class ExertionAnswer(BaseModel):
    """The rider's answer on the 5-picture scale: 1 (very easy) to 5 (very hard)."""

    level: int = Field(ge=1, le=5)


@app.post("/rooms/{code}/exertion")
async def answer_exertion(code: str, answer: ExertionAnswer, db: Database) -> dict:
    """The rider tapped a picture: save it as an "exertion" event with the time."""
    room = find_room(code)
    ride = find_ride(room, db)
    db.add(Event(session_id=ride.id, type="exertion", value={"level": answer.level}))
    db.commit()
    if room.question and room.question["type"] == "ask-exertion":
        room.question = None  # answered (the rider's screen has closed it already)
    return ride_details(ride, room)


@app.get("/sessions")
def list_sessions(db: Database) -> list[dict]:
    """The finished rides, newest first, for the list of reports (at most 50)."""
    finished = db.scalars(
        select(RideSession)
        .where(RideSession.ended_at.is_not(None))
        .order_by(RideSession.started_at.desc())
        .limit(50)
    )
    return [
        {
            "session_id": ride.id,
            "rider": ride.rider.pseudonym if ride.rider else None,
            "started_at": as_utc(ride.started_at).isoformat(),
            "duration_min": report.minutes_between(ride.started_at, ride.ended_at),
            "stop_reason": ride.stop_reason,
        }
        for ride in finished
    ]


def find_finished_ride(session_id: int, db: Session) -> RideSession:
    """A ride that has ended, or 404. A report of a ride still going would be half empty."""
    ride = db.get(RideSession, session_id)
    if ride is None or ride.ended_at is None:
        raise HTTPException(status_code=404, detail="No finished ride with this number")
    return ride


@app.get("/sessions/{session_id}/report")
def session_report(session_id: int, db: Database) -> dict:
    """The one-page session report (see report.py)."""
    return report.build_report(find_finished_ride(session_id, db))


@app.get("/sessions/{session_id}/export.json")
def export_json(session_id: int, db: Database) -> list[dict]:
    """Every event of the ride, for research (columns: docs/data-dictionary.md)."""
    return report.export_rows(find_finished_ride(session_id, db))


@app.get("/sessions/{session_id}/export.csv")
def export_csv(session_id: int, db: Database) -> Response:
    """The same events as a CSV file, which opens in Excel, R or pandas.

    Content-Disposition "attachment" makes the browser download it as a file.
    """
    ride = find_finished_ride(session_id, db)
    return Response(
        content=report.export_csv(ride),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="ride-{ride.id}-events.csv"'},
    )


@app.websocket("/rooms/{code}/ws")
async def room_socket(websocket: WebSocket, code: str, role: str) -> None:
    """Signaling: pass messages between the companion and the rider.

    A WebSocket is a connection that stays open, so both sides can send
    messages at any time (normal HTTP is one question, one answer).

    To start a WebRTC video call, the two browsers must swap some connection
    details first (an "offer", an "answer" and "ICE candidates"). They can't
    reach each other directly yet, so they send these through this endpoint.
    The backend is like a postman: it delivers each message to the other
    browser in the room without opening it. The video itself never passes
    through the backend; it goes straight from browser to browser.

    The staff page joins the same room to send the rider's cadence, as
    {"type": "cadence", "rpm": 62}. The backend passes it on like any other message.

    The role comes from the address, e.g. /rooms/K7M2QX/ws?role=rider
    """
    room = rooms.get_room(code)
    if room is None or role not in rooms.ROLES:
        # Closing before accepting refuses the connection.
        await websocket.close()
        return

    await websocket.accept()

    # Only one browser per role. If the same role connects again (for example
    # the page was reloaded), the new connection replaces the old one.
    old_websocket = room.peers.get(role)
    if old_websocket is not None:
        try:
            await old_websocket.close(code=rooms.REPLACED_CLOSE_CODE)
        except Exception:
            pass  # It was already closed.
    room.peers[role] = websocket
    room.joins[role] = room.joins.get(role, 0) + 1  # to count rejoins (see connection.py)

    # Tell the new browser who is already here, and tell the others it arrived.
    others = [other for other in room.peers if other != role]
    await websocket.send_json({"type": "welcome", "others": others})
    # A rider who joins late, or reloads the page, still gets the open question.
    if role == "rider" and room.question is not None:
        await websocket.send_json(room.question)
    # A phone that joins during a simulation (or reloads) pretends too.
    if role in connection.REPORTING_ROLES and room.simulation is not None:
        await websocket.send_json({"type": "simulate", "condition": room.simulation})
    await room.send_to_others(role, json.dumps({"type": "peer-joined", "role": role}))

    try:
        # Wait for messages forever, and forward each one to the other browser.
        while True:
            message = await websocket.receive_text()
            # Connection reports are for the backend and staff only: keep them
            # here instead of passing them on.
            if '"connection-report"' in message:
                parsed = json.loads(message)
                if isinstance(parsed, dict) and parsed.get("type") == "connection-report":
                    connection.handle_report(room, role, parsed)
                    continue
            await room.send_to_others(role, message)
    except WebSocketDisconnect:
        pass  # The browser closed the page or lost its connection.
    finally:
        # Only clean up if we were not already replaced by a newer connection.
        if room.peers.get(role) is websocket:
            del room.peers[role]
            room.connection.pop(role, None)  # its last report is out of date now
            await room.send_to_others(role, json.dumps({"type": "peer-left", "role": role}))
