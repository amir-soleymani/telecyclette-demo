"""Tests for the session report, the research export and the demo data."""

import csv
import io
import json

import pytest
from fastapi.testclient import TestClient

from app import main
from app.models import RideSession
from app.seed import seed


@pytest.fixture
def client():
    with TestClient(main.app) as test_client:
        yield test_client


@pytest.fixture
def demo_ride_id(test_database) -> int:
    with test_database() as db:
        seed(db)
        return db.query(RideSession).one().id


def test_seeding_twice_adds_the_demo_data_only_once(test_database):
    with test_database() as db:
        assert seed(db) is True
        assert seed(db) is False
        assert db.query(RideSession).count() == 1


def test_the_report_sums_up_the_demo_ride(client, demo_ride_id):
    report = client.get(f"/sessions/{demo_ride_id}/report").json()

    assert report["rider"] == {"pseudonym": "R-0042", "first_name": "Rose"}
    assert report["duration_min"] == 20.0
    assert report["stop_reason"] == "finished"
    assert report["mood"]["before_label"] == "Okay"
    assert report["mood"]["after_label"] == "Happy"
    assert report["mood"]["change"] == 1
    # The rest at minute 11 (rpm 0) doesn't pull the average down.
    assert 38 <= report["cadence_average"] <= 46
    assert len(report["cadence"]) == 120
    assert report["simulated"] == {"cadence": True, "heart_rate": True}
    assert [answer["label"] for answer in report["exertion"]] == [
        "Easy",
        "Moderate",
        "Hard",
        "Moderate",
        "No answer",
        "Moderate",
    ]
    # One weak minute out of 20: 5% weak, 95% good.
    assert report["connection"]["good"] == 95
    assert report["connection"]["weak"] == 5


def test_simulated_connection_problems_are_left_out_of_the_summary():
    from app.models import Event
    from app.report import connection_summary

    events = [
        Event(type="connection", value={"quality": "good", "simulated": False}),
        Event(type="connection", value={"quality": "poor", "simulated": True}),
    ]
    summary = connection_summary(events)
    assert summary["reports"] == 1
    assert summary["good"] == 100


def test_the_list_shows_finished_rides_only(client, demo_ride_id):
    code = client.post("/rooms").json()["code"]
    client.post(f"/rooms/{code}/start", json={"max_duration_min": 20, "exertion_ceiling": 4})

    listed = client.get("/sessions").json()
    assert [ride["session_id"] for ride in listed] == [demo_ride_id]
    assert listed[0]["rider"] == "R-0042"


def test_a_ride_still_going_has_no_report_yet(client):
    code = client.post("/rooms").json()["code"]
    ride = client.post(
        f"/rooms/{code}/start", json={"max_duration_min": 20, "exertion_ceiling": 4}
    ).json()
    assert ride["ended_at"] is None
    assert client.get("/sessions/1/report").status_code == 404
    assert client.get("/sessions/999/export.csv").status_code == 404


def test_the_csv_export_has_one_row_per_event_and_no_first_name(client, demo_ride_id):
    response = client.get(f"/sessions/{demo_ride_id}/export.csv")

    assert response.headers["content-type"].startswith("text/csv")
    assert "attachment" in response.headers["content-disposition"]
    rows = list(csv.DictReader(io.StringIO(response.text)))
    # 120 cadence + 40 heart rate + 6 exertion + 240 connection + 1 stop
    assert len(rows) == 407
    assert list(rows[0]) == [
        "session_id",
        "rider",
        "timestamp",
        "minutes_from_start",
        "type",
        "value",
    ]
    assert {row["rider"] for row in rows} == {"R-0042"}
    assert json.loads(rows[-1]["value"]) == {"early": False, "reason": "finished"}
    # Privacy: the first name never leaves the care home in the research export.
    assert "Rose" not in response.text


def test_the_json_export_matches_the_csv(client, demo_ride_id):
    rows = client.get(f"/sessions/{demo_ride_id}/export.json").json()
    assert len(rows) == 407
    assert rows[0]["minutes_from_start"] == 0.0
    assert rows[0]["type"] == "cadence"
    # The demo ride is invented, and its data says so.
    assert rows[0]["value"]["simulated"] is True
