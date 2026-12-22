"""The session report and the research export.

After a ride, staff and family get a one-page report: how long it lasted, the
pedaling over time, the exertion answers, the mood before and after, how good
the connection was, and why it ended. A research lab can download every event
of the ride as CSV or JSON (see docs/data-dictionary.md).

Like alerts.py, the functions here are "pure": they only look at the ride and
its events that they are given, so the tests can feed them made-up rides.

Privacy by design: the report and the export only ever contain the rider's
pseudonym (e.g. "R-0042"). The first name is shown on the report page for the
staff, but it is left out of the research export on purpose.
"""

import csv
import io
import json
from datetime import UTC, datetime
from statistics import mean

from app.alerts import EXERTION_LABELS
from app.models import Event, RideSession

MOOD_LABELS = {1: "Very sad", 2: "Sad", 3: "Okay", 4: "Happy", 5: "Very happy"}

# The columns of the CSV export, in order. docs/data-dictionary.md explains each one.
CSV_COLUMNS = ["session_id", "rider", "timestamp", "minutes_from_start", "type", "value"]


def as_utc(moment: datetime) -> datetime:
    """SQLite (used by the tests) forgets the time zone; all our times are UTC."""
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def minutes_between(start: datetime, moment: datetime) -> float:
    """Minutes from the start of the ride, rounded to 0.1 (6 seconds is precise enough)."""
    return round((as_utc(moment) - as_utc(start)).total_seconds() / 60, 1)


def connection_summary(events: list[Event]) -> dict:
    """How the call went, from the reports saved every 10 seconds by each phone.

    For each quality (good, weak, poor), the share of reports in percent. Reports
    made while staff were *simulating* a bad connection are left out, so pretend
    problems never look like real ones.
    """
    reports = [e.value for e in events if e.type == "connection" and not e.value.get("simulated")]
    if not reports:
        return {"reports": 0, "good": None, "weak": None, "poor": None, "rejoins": 0}
    shares = {
        quality: round(100 * sum(r["quality"] == quality for r in reports) / len(reports))
        for quality in ("good", "weak", "poor")
    }
    return {
        "reports": len(reports),
        **shares,
        # The highest rejoin count seen: how often a phone lost the link and came back.
        "rejoins": max(r.get("rejoins", 0) for r in reports),
    }


def build_report(ride: RideSession) -> dict:
    """Everything the report page shows, worked out from the saved ride and events."""
    events = sorted(ride.events, key=lambda e: as_utc(e.timestamp))
    start = ride.started_at
    end = ride.ended_at

    cadence = [
        {"minute": minutes_between(start, e.timestamp), "rpm": e.value["rpm"]}
        for e in events
        if e.type == "cadence"
    ]
    # Average pedaling counts only the moments the rider was pedaling (rpm > 0),
    # so a rest in the middle doesn't hide how they rode.
    pedaling = [sample["rpm"] for sample in cadence if sample["rpm"] > 0]
    heart_rate = [
        {"minute": minutes_between(start, e.timestamp), "bpm": e.value["bpm"]}
        for e in events
        if e.type == "hr"
    ]
    exertion = [
        {
            "minute": minutes_between(start, e.timestamp),
            "level": e.value["level"],
            # None means no answer within 30 seconds (fine, never a penalty).
            "label": EXERTION_LABELS.get(e.value["level"], "No answer"),
        }
        for e in events
        if e.type == "exertion"
    ]
    alerts = [
        {"minute": minutes_between(start, e.timestamp), "message": e.value.get("message", "")}
        for e in events
        if e.type == "alert"
    ]

    return {
        "session_id": ride.id,
        "room_code": ride.room_code,
        "rider": {
            "pseudonym": ride.rider.pseudonym if ride.rider else None,
            "first_name": ride.rider.display_first_name if ride.rider else None,
        },
        "started_at": as_utc(start).isoformat(),
        "ended_at": as_utc(end).isoformat() if end else None,
        "duration_min": minutes_between(start, end) if end else None,
        "max_duration_min": ride.max_duration_min,
        "exertion_ceiling": ride.exertion_ceiling,
        "stop_reason": ride.stop_reason,
        "mood": {
            "before": ride.mood_before,
            "after": ride.mood_after,
            "before_label": MOOD_LABELS.get(ride.mood_before),
            "after_label": MOOD_LABELS.get(ride.mood_after),
            # Positive: the rider felt better after the ride.
            "change": (
                ride.mood_after - ride.mood_before
                if ride.mood_before is not None and ride.mood_after is not None
                else None
            ),
        },
        "cadence": cadence,
        "cadence_average": round(mean(pedaling)) if pedaling else None,
        "cadence_max": max(pedaling) if pedaling else None,
        "exertion": exertion,
        "heart_rate": heart_rate,
        "heart_rate_average": round(mean(s["bpm"] for s in heart_rate)) if heart_rate else None,
        # True if any sample came from a simulator, so the report can say so.
        "simulated": {
            "cadence": any(e.value.get("simulated") for e in events if e.type == "cadence"),
            "heart_rate": any(e.value.get("simulated") for e in events if e.type == "hr"),
        },
        "alerts": alerts,
        "connection": connection_summary(events),
    }


def export_rows(ride: RideSession) -> list[dict]:
    """One row per event, oldest first: the research export (CSV and JSON share it)."""
    pseudonym = ride.rider.pseudonym if ride.rider else ""
    events = sorted(ride.events, key=lambda e: as_utc(e.timestamp))
    return [
        {
            "session_id": ride.id,
            "rider": pseudonym,
            "timestamp": as_utc(e.timestamp).isoformat(),
            "minutes_from_start": minutes_between(ride.started_at, e.timestamp),
            "type": e.type,
            "value": e.value,
        }
        for e in events
    ]


def export_csv(ride: RideSession) -> str:
    """The export as CSV text. The value column holds the event's details as JSON text."""
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=CSV_COLUMNS)
    writer.writeheader()
    for row in export_rows(ride):
        writer.writerow({**row, "value": json.dumps(row["value"], sort_keys=True)})
    return buffer.getvalue()
