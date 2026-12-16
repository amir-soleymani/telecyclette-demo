"""Tests for connection reports (connection.py): live view for staff, saved for the report."""

import pytest
from fastapi.testclient import TestClient

from app import connection, main
from app.models import Event

client = TestClient(main.app)

SETTINGS = {"max_duration_min": 20, "exertion_ceiling": 4}
REPORT = {
    "type": "connection-report",
    "quality": "weak",
    "video": "low",
    "round_trip_ms": 320,
    "loss_percent": 4.2,
}


def create_room_code() -> str:
    return client.post("/rooms").json()["code"]


def wait_until_handled(sender, listener) -> None:
    """Make sure the backend has handled everything the sender sent so far.

    The backend handles one browser's messages in order. So once the listener
    receives a marker sent after the report, the report has been handled.
    Without this, the test could check before the backend got there.
    """
    sender.send_json({"type": "marker"})
    while listener.receive_json()["type"] != "marker":
        pass


def saved_reports(test_database) -> list[dict]:
    with test_database() as db:
        return [event.value for event in db.query(Event).filter_by(type="connection")]


def test_staff_see_the_latest_report_and_the_other_phone_does_not_get_it():
    code = create_room_code()

    with client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion:
        companion.receive_json()  # welcome
        with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
            rider.receive_json()  # welcome
            companion.receive_json()  # peer-joined: rider

            rider.send_json(REPORT)
            # Something the companion does get, to prove the report was not passed on:
            rider.send_json({"type": "answer", "description": "fake"})
            assert companion.receive_json()["type"] == "answer"

            live = client.get(f"/rooms/{code}").json()["connection"]
            assert live["companion"] is None  # it hasn't reported yet
            assert live["rider"] == {
                "quality": "weak",
                "video": "low",
                "round_trip_ms": 320,
                "loss_percent": 4.2,
                "simulated": False,
                "rejoins": 0,
            }

        # Once the rider has left, its report is gone too.
        companion.receive_json()  # peer-left: rider
        assert client.get(f"/rooms/{code}").json()["connection"]["rider"] is None


def test_rejoins_are_counted():
    code = create_room_code()
    with client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion:
        companion.receive_json()  # welcome
        for _ in range(3):  # joined once, then twice again
            with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
                rider.receive_json()  # welcome
                wait_until_handled(rider, companion)

        with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
            rider.receive_json()  # welcome
            rider.send_json(REPORT)
            wait_until_handled(rider, companion)
            assert client.get(f"/rooms/{code}").json()["connection"]["rider"]["rejoins"] == 3


def test_reports_are_saved_at_most_every_10_seconds_during_the_ride(test_database, monkeypatch):
    code = create_room_code()
    with (
        client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion,
        client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider,
    ):
        rider.receive_json()  # welcome
        # Before the start: shown to staff, but not saved.
        rider.send_json(REPORT)
        wait_until_handled(rider, companion)
        assert saved_reports(test_database) == []

        client.post(f"/rooms/{code}/start", json=SETTINGS)
        rider.receive_json()  # the mood question "before"
        rider.send_json(REPORT)
        rider.send_json({**REPORT, "quality": "poor"})  # 2 seconds later: not saved
        wait_until_handled(rider, companion)
        assert saved_reports(test_database) == [
            {
                "role": "rider",
                "quality": "weak",
                "video": "low",
                "round_trip_ms": 320,
                "loss_percent": 4.2,
                "simulated": False,
                "rejoins": 0,
            }
        ]

        # Pretend 10 seconds have passed: the next report is saved.
        monkeypatch.setattr(connection, "save_every_seconds", 0)
        rider.send_json({**REPORT, "quality": "poor"})
        wait_until_handled(rider, companion)
        assert [report["quality"] for report in saved_reports(test_database)] == ["weak", "poor"]

        # After the end: nothing more is saved.
        client.post(f"/rooms/{code}/stop", json={"reason": "finished"})
        rider.send_json(REPORT)
        wait_until_handled(rider, companion)
        assert len(saved_reports(test_database)) == 2


@pytest.mark.parametrize(
    "broken",
    [
        {**REPORT, "quality": "excellent"},
        {**REPORT, "loss_percent": 150},
        {"type": "connection-report"},
    ],
)
def test_broken_reports_are_ignored(broken):
    code = create_room_code()
    with (
        client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion,
        client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider,
    ):
        rider.send_json(broken)
        wait_until_handled(rider, companion)
        assert client.get(f"/rooms/{code}").json()["connection"]["rider"] is None


def test_staff_reports_are_ignored():
    code = create_room_code()
    with (
        client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion,
        client.websocket_connect(f"/rooms/{code}/ws?role=staff") as staff,
    ):
        staff.send_json(REPORT)
        wait_until_handled(staff, companion)
        assert client.get(f"/rooms/{code}").json()["connection"] == {
            "companion": None,
            "rider": None,
        }
