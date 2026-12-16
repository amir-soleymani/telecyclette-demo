"""Tests for the staff test tool that pretends the connection is bad."""

from fastapi.testclient import TestClient

from app import main

client = TestClient(main.app)


def create_room_code() -> str:
    return client.post("/rooms").json()["code"]


def test_both_phones_are_told_to_pretend_and_to_stop():
    code = create_room_code()
    with client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion:
        companion.receive_json()  # welcome
        with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
            rider.receive_json()  # welcome
            companion.receive_json()  # peer-joined: rider

            answer = client.post(f"/rooms/{code}/simulate", json={"condition": "poor"})
            assert answer.json() == {"simulation": "poor"}
            assert companion.receive_json() == {"type": "simulate", "condition": "poor"}
            assert rider.receive_json() == {"type": "simulate", "condition": "poor"}
            assert client.get(f"/rooms/{code}").json()["simulation"] == "poor"

            client.post(f"/rooms/{code}/simulate", json={"condition": "off"})
            assert companion.receive_json() == {"type": "simulate", "condition": None}
            assert rider.receive_json() == {"type": "simulate", "condition": None}


def test_a_phone_that_joins_later_pretends_too():
    code = create_room_code()
    client.post(f"/rooms/{code}/simulate", json={"condition": "weak"})
    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        assert rider.receive_json()["type"] == "welcome"
        assert rider.receive_json() == {"type": "simulate", "condition": "weak"}


def test_drop_is_passed_on_once_and_not_remembered():
    code = create_room_code()
    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
        rider.receive_json()  # welcome
        answer = client.post(f"/rooms/{code}/simulate", json={"condition": "drop"})
        assert answer.json() == {"simulation": None}
        assert rider.receive_json() == {"type": "simulate", "condition": "drop"}
    # A phone that joins now gets only its welcome, no "drop".
    assert client.get(f"/rooms/{code}").json()["simulation"] is None


def test_unknown_conditions_are_refused():
    code = create_room_code()
    response = client.post(f"/rooms/{code}/simulate", json={"condition": "terrible"})
    assert response.status_code == 422
