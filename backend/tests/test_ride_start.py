"""Tests for starting a ride: the soft limits are saved and the clock starts."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app import main
from app.models import RideSession

client = TestClient(main.app)

SETTINGS = {"max_duration_min": 20, "exertion_ceiling": 4}


def create_room_code() -> str:
    return client.post("/rooms").json()["code"]


def test_starting_the_ride_saves_it_in_the_database(test_database):
    code = create_room_code()

    response = client.post(f"/rooms/{code}/start", json=SETTINGS)

    assert response.status_code == 201
    with test_database() as db:
        ride = db.query(RideSession).one()
    assert ride.room_code == code
    assert ride.max_duration_min == 20
    assert ride.exertion_ceiling == 4
    assert ride.ended_at is None


def test_the_room_shows_the_ride_once_started():
    code = create_room_code()
    assert client.get(f"/rooms/{code}").json()["ride"] is None

    client.post(f"/rooms/{code}/start", json=SETTINGS)

    ride = client.get(f"/rooms/{code}").json()["ride"]
    assert ride["max_duration_min"] == 20
    assert ride["exertion_ceiling"] == 4
    # The start time is in UTC and is "now" (within a few seconds).
    started_at = datetime.fromisoformat(ride["started_at"])
    assert started_at.tzinfo is not None
    assert abs(datetime.now(UTC) - started_at) < timedelta(seconds=5)


def test_a_ride_cannot_start_twice():
    code = create_room_code()
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    response = client.post(f"/rooms/{code}/start", json=SETTINGS)

    assert response.status_code == 409


def test_limits_outside_the_allowed_range_are_refused():
    code = create_room_code()

    too_long = client.post(f"/rooms/{code}/start", json={**SETTINGS, "max_duration_min": 90})
    no_ceiling = client.post(f"/rooms/{code}/start", json={**SETTINGS, "exertion_ceiling": 1})

    assert too_long.status_code == 422
    assert no_ceiling.status_code == 422


def test_starting_an_unknown_room_returns_404():
    response = client.post("/rooms/NOPE22/start", json=SETTINGS)

    assert response.status_code == 404
