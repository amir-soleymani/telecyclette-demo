"""Tests for the exertion check-in ("How hard does this feel?").

The real timings are 3 minutes and 30 seconds. Here they are made very short,
so a test only waits a fraction of a second. "with TestClient(...) as client"
keeps the backend running between requests, so its background timers can run.
"""

import pytest
from fastapi.testclient import TestClient

from app import checkins, main
from app.models import Event

SETTINGS = {"max_duration_min": 20, "exertion_ceiling": 4}


@pytest.fixture
def client():
    with TestClient(main.app) as test_client:
        yield test_client


@pytest.fixture
def short_timers(monkeypatch):
    monkeypatch.setattr(checkins, "every_seconds", 0.2)
    monkeypatch.setattr(checkins, "answer_window_seconds", 0.3)


def start_ride(client) -> str:
    code = client.post("/rooms").json()["code"]
    client.post(f"/rooms/{code}/start", json=SETTINGS)
    client.post(f"/rooms/{code}/close-question")  # skip the mood question
    return code


def test_staff_can_ask_now_and_the_answer_is_saved(client, test_database):
    code = start_ride(client)

    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        rider.receive_json()  # welcome
        client.post(f"/rooms/{code}/ask-exertion")
        assert rider.receive_json() == {"type": "ask-exertion"}

    response = client.post(f"/rooms/{code}/exertion", json={"level": 4})

    assert response.status_code == 200
    ride = response.json()
    assert [answer["level"] for answer in ride["exertion"]] == [4]
    assert ride["asking_exertion"] is False
    with test_database() as db:
        event = db.query(Event).one()
    assert (event.type, event.value) == ("exertion", {"level": 4})


def test_the_question_comes_by_itself_and_goes_away_without_an_answer(
    client, short_timers, test_database
):
    code = start_ride(client)

    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        rider.receive_json()  # welcome
        # receive_json waits until the backend sends something.
        assert rider.receive_json() == {"type": "ask-exertion"}
        assert rider.receive_json() == {"type": "close-question"}

    # Nobody answered: written down as "no answer", never as a level.
    with test_database() as db:
        values = [event.value for event in db.query(Event).all()]
    assert values[0] == {"level": None}
    # Staff are asked to look at the rider.
    alerts = client.get(f"/rooms/{code}").json()["ride"]["alerts"]
    assert "check" in [alert["kind"] for alert in alerts]


def test_an_unanswered_mood_question_does_not_block_the_safety_check_in(client, short_timers):
    code = client.post("/rooms").json()["code"]
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        rider.receive_json()  # welcome
        assert rider.receive_json() == {"type": "ask-mood", "moment": "before"}
        assert rider.receive_json() == {"type": "ask-exertion"}


def test_no_check_in_while_another_question_is_open(client):
    code = client.post("/rooms").json()["code"]
    client.post(f"/rooms/{code}/start", json=SETTINGS)  # the mood question is open

    response = client.post(f"/rooms/{code}/ask-exertion")

    assert response.status_code == 409
    assert client.get(f"/rooms/{code}").json()["ride"]["asking_mood"] == "before"


def test_exertion_must_be_one_of_the_five_pictures(client):
    code = start_ride(client)

    response = client.post(f"/rooms/{code}/exertion", json={"level": 0})

    assert response.status_code == 422


def test_no_exertion_before_the_ride_has_started(client):
    code = client.post("/rooms").json()["code"]

    response = client.post(f"/rooms/{code}/exertion", json={"level": 3})

    assert response.status_code == 409
