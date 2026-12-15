"""Tests for the mood question before and after the ride.

The rider's screen is played by a fake WebSocket, so we can check what it is asked.
"""

from fastapi.testclient import TestClient

from app import main
from app.models import RideSession

client = TestClient(main.app)

SETTINGS = {"max_duration_min": 20, "exertion_ceiling": 4}


def create_room_code() -> str:
    return client.post("/rooms").json()["code"]


def test_starting_the_ride_asks_the_rider_how_they_feel():
    code = create_room_code()

    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        rider.receive_json()  # welcome
        client.post(f"/rooms/{code}/start", json=SETTINGS)

        assert rider.receive_json() == {"type": "ask-mood", "moment": "before"}

    assert client.get(f"/rooms/{code}").json()["ride"]["asking_mood"] == "before"


def test_a_rider_who_joins_late_still_gets_the_question():
    code = create_room_code()
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        assert rider.receive_json()["type"] == "welcome"
        assert rider.receive_json() == {"type": "ask-mood", "moment": "before"}


def test_the_answers_are_saved_in_the_database(test_database):
    code = create_room_code()
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    client.post(f"/rooms/{code}/mood", json={"moment": "before", "mood": 2})
    client.post(f"/rooms/{code}/ask-mood", json={"moment": "after"})
    client.post(f"/rooms/{code}/mood", json={"moment": "after", "mood": 4})

    with test_database() as db:
        ride = db.query(RideSession).one()
    assert (ride.mood_before, ride.mood_after) == (2, 4)
    ride_info = client.get(f"/rooms/{code}").json()["ride"]
    assert ride_info["mood_before"] == 2
    assert ride_info["mood_after"] == 4
    assert ride_info["asking_mood"] is None  # answered, so nothing is open


def test_staff_can_take_the_question_away():
    code = create_room_code()
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        rider.receive_json()  # welcome
        rider.receive_json()  # the question
        client.post(f"/rooms/{code}/close-question")

        assert rider.receive_json() == {"type": "close-question"}

    assert client.get(f"/rooms/{code}").json()["ride"]["asking_mood"] is None
    assert client.get(f"/rooms/{code}").json()["ride"]["mood_before"] is None


def test_mood_must_be_one_of_the_five_faces():
    code = create_room_code()
    client.post(f"/rooms/{code}/start", json=SETTINGS)

    too_high = client.post(f"/rooms/{code}/mood", json={"moment": "before", "mood": 6})
    wrong_moment = client.post(f"/rooms/{code}/mood", json={"moment": "during", "mood": 3})

    assert too_high.status_code == 422
    assert wrong_moment.status_code == 422


def test_no_mood_before_the_ride_has_started():
    code = create_room_code()

    response = client.post(f"/rooms/{code}/mood", json={"moment": "before", "mood": 3})

    assert response.status_code == 409
