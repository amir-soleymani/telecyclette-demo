"""Connection reports: how well the video call is going, seen from each phone.

Every 2 seconds, the companion's and the rider's browsers measure the call
(see frontend/lib/callStats.ts) and send a short report through the room's
WebSocket, for example:

    {"type": "connection-report", "quality": "weak", "video": "low",
     "round_trip_ms": 320, "loss_percent": 4.2}

- quality: good, weak or poor (the green, amber or red dot)
- video: how much video that phone asked to receive (full, low or off), see
  frontend/lib/videoFallback.ts

The backend keeps the latest report of each phone in memory, so the staff page
can show it. During the ride, it also saves one report per phone every 10
seconds in the database ("connection" events), for the session report.
"""

import time
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from app import checkins
from app.rooms import Room

# Only the two people in the call measure it. Staff aren't in the call.
REPORTING_ROLES = ("companion", "rider")

# At most one saved report per phone every this many seconds. Every 2 seconds
# would fill the database with near-identical rows. Kept here so tests can change it.
save_every_seconds = 10


class ConnectionReport(BaseModel):
    """One report. Values the browser doesn't know are null (None)."""

    quality: Literal["good", "weak", "poor"]
    video: Literal["full", "low", "off"]
    round_trip_ms: int | None = Field(default=None, ge=0, le=60_000)
    loss_percent: float | None = Field(default=None, ge=0, le=100)
    # True while staff are simulating a bad connection. Saved too, so pretend
    # data can never be mistaken for real data in the report or the research export.
    simulated: bool = False


def handle_report(room: Room, role: str, message: dict) -> None:
    """Remember the latest report of this phone, and save it now and then."""
    if role not in REPORTING_ROLES:
        return
    try:
        report = ConnectionReport.model_validate(message)
    except ValidationError:
        return  # a broken report is not worth stopping the call for

    # How many times this phone joined the room again after its first time
    # (after a lost link, or a reloaded page). See room_socket in main.py.
    rejoins = max(0, room.joins.get(role, 1) - 1)
    room.connection[role] = {**report.model_dump(), "rejoins": rejoins}

    # Save only during the ride: started, and not ended yet.
    if room.session_id is None or room.ended:
        return
    now = time.monotonic()  # a clock that never jumps (not even for summer time)
    if now - room.last_saved.get(role, -save_every_seconds) < save_every_seconds:
        return
    room.last_saved[role] = now
    checkins.save_event(room.session_id, "connection", {"role": role, **room.connection[role]})
