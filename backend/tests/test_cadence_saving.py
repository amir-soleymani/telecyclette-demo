"""Tests for saving cadence samples (one every 10 seconds, sent by the staff page)."""

from fastapi.testclient import TestClient

from app import main
from app.models import Event

client = TestClient(main.app)

SETTINGS = {"max_duration_min": 20, "exertion_ceiling": 4}


def create_room_code() -> str:
    return client.post("/rooms").json()["code"]


def test_cadence_is_saved_as_an_event_including_zero(test_database):
    code = create_room_code()
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    first = client.post(f"/rooms/{code}/cadence", json={"rpm": 62, "simulated": False})
    # 0 means the rider stopped pedaling: still useful.
    client.post(f"/rooms/{code}/cadence", json={"rpm": 0, "simulated": False})

    assert first.status_code == 201
    with test_database() as db:
        values = [event.value for event in db.query(Event).filter_by(type="cadence")]
    assert values == [{"rpm": 62, "simulated": False}, {"rpm": 0, "simulated": False}]


def test_impossible_values_are_refused():
    code = create_room_code()
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    assert (
        client.post(f"/rooms/{code}/cadence", json={"rpm": -1, "simulated": False}).status_code
        == 422
    )
    assert (
        client.post(f"/rooms/{code}/cadence", json={"rpm": 250, "simulated": False}).status_code
        == 422
    )


def test_nothing_is_saved_before_the_start_or_after_the_end():
    code = create_room_code()
    assert (
        client.post(f"/rooms/{code}/cadence", json={"rpm": 50, "simulated": False}).status_code
        == 409
    )

    client.post(f"/rooms/{code}/start", json=SETTINGS)
    client.post(f"/rooms/{code}/stop", json={"reason": "finished"})

    assert (
        client.post(f"/rooms/{code}/cadence", json={"rpm": 50, "simulated": False}).status_code
        == 409
    )


def test_a_sample_must_say_if_it_is_simulated(test_database):
    code = create_room_code()
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    assert client.post(f"/rooms/{code}/cadence", json={"rpm": 50}).status_code == 422
    client.post(f"/rooms/{code}/cadence", json={"rpm": 50, "simulated": True})

    with test_database() as db:
        assert db.query(Event).filter_by(type="cadence").one().value["simulated"] is True
