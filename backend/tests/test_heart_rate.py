"""Tests for saving heart-rate samples."""

from fastapi.testclient import TestClient

from app import main
from app.models import Event

client = TestClient(main.app)

SETTINGS = {"max_duration_min": 20, "exertion_ceiling": 4}


def start_ride() -> str:
    code = client.post("/rooms").json()["code"]
    client.post(f"/rooms/{code}/start", json=SETTINGS)
    return code


def test_heart_rate_is_saved_as_an_event(test_database):
    code = start_ride()

    response = client.post(f"/rooms/{code}/hr", json={"bpm": 96, "simulated": False})

    assert response.status_code == 201
    with test_database() as db:
        event = db.query(Event).filter_by(type="hr").one()
    assert event.value == {"bpm": 96, "simulated": False}


def test_heart_rate_never_raises_an_alert():
    code = start_ride()

    client.post(f"/rooms/{code}/hr", json={"bpm": 200, "simulated": False})

    assert client.get(f"/rooms/{code}").json()["ride"]["alerts"] == []


def test_impossible_values_are_refused():
    code = start_ride()

    assert client.post(f"/rooms/{code}/hr", json={"bpm": 0, "simulated": False}).status_code == 422
    assert (
        client.post(f"/rooms/{code}/hr", json={"bpm": 300, "simulated": False}).status_code == 422
    )


def test_no_heart_rate_after_the_ride_has_ended():
    code = start_ride()
    client.post(f"/rooms/{code}/stop", json={"reason": "finished"})

    assert client.post(f"/rooms/{code}/hr", json={"bpm": 90, "simulated": False}).status_code == 409
