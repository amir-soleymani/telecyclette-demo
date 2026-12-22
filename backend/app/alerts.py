"""Soft-limit alerts for the staff panel.

The alerts *suggest*, they never decide: they don't stop the ride or change
anything on the rider's screen. Staff read them, judge the rider in front of
them, and press "Noted".

The alerts are not stored when they appear. They are worked out again each
time from what is saved (the exertion answers and the start time), so they
can never get out of step with the data. What *is* saved is staff pressing
"Noted", as an "alert" event: that shows the alert was seen, and when.

current_alerts() is a "pure function": it only looks at its inputs and returns
a result, without reading the clock or the database itself. That makes it easy
to test with made-up answers and times.
"""

from dataclasses import dataclass
from datetime import datetime

# The same words as on the rider's screen (frontend/lib/exertion.ts).
EXERTION_LABELS = {1: "Very easy", 2: "Easy", 3: "Moderate", 4: "Hard", 5: "Very hard"}
VERY_HARD = 5


@dataclass
class CheckIn:
    """One exertion check-in. level is None when the rider didn't answer."""

    event_id: int
    level: int | None


def current_alerts(
    check_ins: list[CheckIn],
    exertion_ceiling: int,
    started_at: datetime,
    max_duration_min: int,
    now: datetime,
) -> list[dict]:
    """The alerts that apply right now, each with a "key" that staff use to say "Noted"."""
    alerts = []

    # 1. Silence. Someone who suddenly stops answering may be unwell, confused or
    # just enjoying the view. We can't tell which, so we ask staff to look. It
    # goes away by itself when the rider answers a later check-in.
    if check_ins and check_ins[-1].level is None:
        missed = 0
        for check_in in reversed(check_ins):
            if check_in.level is not None:
                break
            missed += 1
        times = "the last check-in" if missed == 1 else f"the last {missed} check-ins"
        alerts.append(
            {
                # One key per missed check-in: missing the next one gives a new alert.
                "key": f"check-{check_ins[-1].event_id}",
                "kind": "check",
                "message": f"The rider didn't answer {times}. Please look at how they are doing.",
            }
        )

    # 2. Exertion. Only real answers count here: silence doesn't say how hard it feels.
    answers = [check_in for check_in in check_ins if check_in.level is not None]
    if answers:
        latest = answers[-1]
        if latest.level > exertion_ceiling:
            alerts.append(
                {
                    # One key per answer: a new high answer gives a new alert.
                    "key": f"rest-{latest.event_id}",
                    "kind": "rest",
                    "message": (
                        f"The rider said “{EXERTION_LABELS[latest.level]}”, above the limit "
                        f"you set (“{EXERTION_LABELS[exertion_ceiling]}”). Consider a rest."
                    ),
                }
            )
        elif len(answers) >= 2 and answers[-1].level == answers[-2].level == VERY_HARD:
            alerts.append(
                {
                    "key": f"rest-{latest.event_id}",
                    "kind": "rest",
                    "message": "The rider said “Very hard” twice in a row. Consider a rest.",
                }
            )

    # 3. Time. The ride has lasted as long as staff planned.
    if (now - started_at).total_seconds() >= max_duration_min * 60:
        alerts.append(
            {
                "key": "time-up",
                "kind": "time-up",
                "message": (
                    f"The ride has reached {max_duration_min} minutes, the longest time "
                    "you chose. Consider finishing."
                ),
            }
        )

    return alerts
