"""Fake demo data, so the report page has something to show on a fresh install.

Run it with:  python -m app.seed   (from the backend folder)

It adds 2 made-up riders and 1 finished 20-minute ride with realistic events.
All of it is invented: no real person or patient is behind these numbers. The
pedaling and heart rate are marked "simulated", like the simulators' own data.
Running it twice does nothing the second time (it checks first), so Docker
can run it on every start.

The numbers come from random.Random(42): "random", but the same every time
(42 is the "seed" of the random generator), so screenshots and tests don't change.
"""

import random
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import database
from app.models import Event, Rider, RideSession

DEMO_RIDE_CODE = "DEMO01"
RIDE_MINUTES = 20


def demo_events(start: datetime, rng: random.Random) -> list[Event]:
    """The events of one gentle 20-minute ride, like the app would save them."""
    events = []

    def add(minute: float, event_type: str, value: dict) -> None:
        events.append(
            Event(timestamp=start + timedelta(minutes=minute), type=event_type, value=value)
        )

    # Cadence every 10 seconds: a slow warm-up to about 45 rpm, a short rest
    # around minute 11, and a calmer last few minutes.
    for step in range(RIDE_MINUTES * 6):
        minute = step / 6
        if minute < 3:
            target = 25 + 6 * minute
        elif 11 <= minute < 12:
            target = 0
        elif minute >= 17:
            target = 36
        else:
            target = 45
        rpm = 0 if target == 0 else max(0, round(target + rng.gauss(0, 3)))
        add(minute, "cadence", {"rpm": rpm, "simulated": True})

    # Heart rate every 30 seconds (supporting information only).
    for step in range(RIDE_MINUTES * 2):
        minute = step / 2
        bpm = round(78 + min(minute, 8) * 1.5 + rng.gauss(0, 2))
        add(minute, "hr", {"bpm": bpm, "simulated": True})

    # Exertion check-ins every 3 minutes. None: no answer within 30 seconds.
    for minute, level in [(3, 2), (6, 3), (9, 4), (12, 3), (15, None), (18, 3)]:
        add(minute, "exertion", {"level": level})

    # Connection reports from both phones every 10 seconds: mostly good, with
    # a weak minute around minute 7 (the companion rode under some trees).
    for step in range(RIDE_MINUTES * 6):
        minute = step / 6
        weak = 7 <= minute < 8
        for role in ("companion", "rider"):
            add(
                minute,
                "connection",
                {
                    "role": role,
                    "quality": "weak" if weak else "good",
                    "video": "low" if weak else "full",
                    "round_trip_ms": round((340 if weak else 90) + rng.gauss(0, 10)),
                    "loss_percent": round((4.5 if weak else 0.3) + abs(rng.gauss(0, 0.2)), 1),
                    "simulated": False,
                    "rejoins": 0,
                },
            )

    add(RIDE_MINUTES, "stop", {"reason": "finished", "early": False})
    return events


def seed(db: Session) -> bool:
    """Add the demo data. Returns False if it was already there."""
    if db.scalar(select(Rider).where(Rider.pseudonym == "R-0042")) is not None:
        return False

    rose = Rider(pseudonym="R-0042", display_first_name="Rose", notes_for_staff="Uses a walker.")
    giulia = Rider(pseudonym="R-0017", display_first_name="Giulia", notes_for_staff="")
    db.add_all([rose, giulia])

    # Yesterday at 10:00 UTC, so the demo ride always looks recent.
    yesterday = datetime.now(UTC) - timedelta(days=1)
    start = yesterday.replace(hour=10, minute=0, second=0, microsecond=0)
    ride = RideSession(
        rider=rose,
        room_code=DEMO_RIDE_CODE,
        started_at=start,
        ended_at=start + timedelta(minutes=RIDE_MINUTES),
        max_duration_min=25,
        exertion_ceiling=4,
        stop_reason="finished",
        mood_before=3,
        mood_after=4,
    )
    ride.events = demo_events(start, random.Random(42))
    db.add(ride)
    db.commit()
    return True


if __name__ == "__main__":
    with database.SessionLocal() as session:
        print("Demo data added." if seed(session) else "Demo data was already there.")
