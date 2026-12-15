"""Tests for ending the ride: normally, or at once because of a red flag."""

import pytest
from fastapi.testclient import TestClient

from app import main
from app.models import Event, RideSession

SETTINGS = {"max_duration_min": 20, "exertion_ceiling": 4}


@pytest.fixture
def client():
    # "with": keeps the backend running, so the check-in timer is really started.
    with TestClient(main.app) as test_client:
        yield test_client


def start_ride(client) -> str:
    code = client.post("/rooms").json()["code"]
    client.post(f"/rooms/{code}/start", json=SETTINGS)
    return code


def test_a_red_flag_ends_the_ride_on_every_screen_and_saves_the_reason(client, test_database):
    code = start_ride(client)

    with client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion:
        companion.receive_json()  # welcome
        with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
            rider.receive_json()  # welcome
            rider.receive_json()  # the mood question, still open
            companion.receive_json()  # peer-joined: rider

            response = client.post(f"/rooms/{code}/stop", json={"reason": "dizziness"})

            # The others learn it was an early stop, but not the medical reason.
            assert rider.receive_json() == {"type": "ride-ended", "early": True}
            assert companion.receive_json() == {"type": "ride-ended", "early": True}

    ride = response.json()
    assert ride["stop_reason"] == "dizziness"
    assert ride["ended_at"] is not None
    assert ride["asking_mood"] is None  # no more questions after a red flag
    with test_database() as db:
        saved = db.query(RideSession).one()
        stop = db.query(Event).filter_by(type="stop").one()
    assert saved.stop_reason == "dizziness"
    assert saved.ended_at is not None
    assert stop.value == {"reason": "dizziness", "early": True}


def test_a_normal_finish_asks_how_the_rider_feels_now(client):
    code = start_ride(client)
    client.post(f"/rooms/{code}/close-question")  # the "before" question was skipped

    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        rider.receive_json()  # welcome
        client.post(f"/rooms/{code}/stop", json={"reason": "finished"})

        assert rider.receive_json() == {"type": "ride-ended", "early": False}
        assert rider.receive_json() == {"type": "ask-mood", "moment": "after"}

    # The answer can still be saved after the end.
    response = client.post(f"/rooms/{code}/mood", json={"moment": "after", "mood": 5})
    assert response.json()["mood_after"] == 5


def test_after_the_end_there_are_no_more_check_ins_or_alerts(client):
    code = start_ride(client)
    client.post(f"/rooms/{code}/exertion", json={"level": 5})  # would suggest a rest
    client.post(f"/rooms/{code}/stop", json={"reason": "rider-asked"})

    assert client.post(f"/rooms/{code}/ask-exertion").status_code == 409
    assert client.get(f"/rooms/{code}").json()["ride"]["alerts"] == []


def test_a_ride_ends_only_once(client):
    code = start_ride(client)
    client.post(f"/rooms/{code}/stop", json={"reason": "finished"})

    response = client.post(f"/rooms/{code}/stop", json={"reason": "chest-pain"})

    assert response.status_code == 409


def test_unknown_reasons_are_refused(client):
    code = start_ride(client)

    response = client.post(f"/rooms/{code}/stop", json={"reason": "bored"})

    assert response.status_code == 422
