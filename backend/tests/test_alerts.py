"""Tests for the soft-limit alerts: first the rules alone, then through the API."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app import main
from app.alerts import CheckIn, current_alerts
from app.models import Event

START = datetime(2026, 12, 15, 10, 0, tzinfo=UTC)


def alerts_for(levels, ceiling=4, minutes_in=5, max_minutes=20):
    """The alert kinds for check-ins with these levels (None = no answer)."""
    check_ins = [CheckIn(event_id=number, level=level) for number, level in enumerate(levels)]
    now = START + timedelta(minutes=minutes_in)
    found = current_alerts(check_ins, ceiling, START, max_minutes, now)
    return [alert["kind"] for alert in found]


def test_no_alerts_for_a_comfortable_ride():
    assert alerts_for([2, 3, 3, 4]) == []


def test_an_answer_above_the_ceiling_suggests_a_rest():
    assert alerts_for([3, 5], ceiling=4) == ["rest"]
    assert alerts_for([3, 4], ceiling=3) == ["rest"]


def test_only_the_latest_answer_counts():
    # The rider said "very hard" once, then "moderate": no alert any more.
    assert alerts_for([5, 3], ceiling=4) == []


def test_two_very_hard_in_a_row_suggests_a_rest_even_without_a_ceiling():
    assert alerts_for([5], ceiling=5) == []
    assert alerts_for([5, 5], ceiling=5) == ["rest"]


def test_a_missed_check_in_asks_staff_to_look_at_the_rider():
    assert alerts_for([None]) == ["check"]
    assert alerts_for([3, None]) == ["check"]
    # The rider answers again: nothing left to check.
    assert alerts_for([None, 3]) == []


def test_silence_does_not_hide_an_earlier_high_answer():
    assert alerts_for([5, None], ceiling=4) == ["check", "rest"]
    # "Very hard", no answer, "very hard" still counts as two in a row.
    assert alerts_for([5, None, 5], ceiling=5) == ["rest"]


def test_missing_again_gives_a_new_alert_that_counts():
    once = current_alerts([CheckIn(1, None)], 4, START, 20, START)
    twice = current_alerts([CheckIn(1, None), CheckIn(2, None)], 4, START, 20, START)
    assert once[0]["key"] != twice[0]["key"]
    assert "the last check-in." in once[0]["message"]
    assert "the last 2 check-ins." in twice[0]["message"]


def test_time_up_when_the_longest_time_is_reached():
    assert alerts_for([], minutes_in=19, max_minutes=20) == []
    assert alerts_for([], minutes_in=20, max_minutes=20) == ["time-up"]


def test_each_high_answer_gets_its_own_key():
    """So after "Noted", a *new* high answer raises a new alert."""
    first = current_alerts([CheckIn(1, 5)], 4, START, 20, START)
    second = current_alerts([CheckIn(1, 5), CheckIn(2, 5)], 4, START, 20, START)
    assert first[0]["key"] != second[0]["key"]


# Through the API.

client = TestClient(main.app)


def test_staff_see_the_alert_and_can_mark_it_noted(test_database):
    code = client.post("/rooms").json()["code"]
    client.post(f"/rooms/{code}/start", json={"max_duration_min": 20, "exertion_ceiling": 3})

    ride = client.post(f"/rooms/{code}/exertion", json={"level": 4}).json()
    assert [alert["kind"] for alert in ride["alerts"]] == ["rest"]
    assert "“Hard”, above the limit you set (“Moderate”)" in ride["alerts"][0]["message"]

    key = ride["alerts"][0]["key"]
    ride = client.post(f"/rooms/{code}/alerts/noted", json={"key": key}).json()

    assert ride["alerts"] == []
    with test_database() as db:
        noted = db.query(Event).filter_by(type="alert").one()
    assert noted.value["kind"] == "rest"
    assert noted.value["noted"] is True


def test_noting_an_unknown_alert_returns_404():
    code = client.post("/rooms").json()["code"]
    client.post(f"/rooms/{code}/start", json={"max_duration_min": 20, "exertion_ceiling": 3})

    response = client.post(f"/rooms/{code}/alerts/noted", json={"key": "time-up"})

    assert response.status_code == 404
