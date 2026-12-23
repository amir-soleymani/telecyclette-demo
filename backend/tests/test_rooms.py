"""Tests for room codes and the signaling WebSocket.

client.websocket_connect(...) opens a fake WebSocket to our app, so a test can
play the part of the companion's browser and the rider's browser at once.
"""

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import main, rooms

client = TestClient(main.app)


# Every test starts with no rooms and an empty database (see conftest.py).


def create_room_code() -> str:
    response = client.post("/rooms")
    assert response.status_code == 201
    return response.json()["code"]


def test_create_room_returns_a_readable_code():
    code = create_room_code()

    assert len(code) == rooms.CODE_LENGTH
    assert all(character in rooms.CODE_ALPHABET for character in code)


def test_get_room_works_with_lower_case_code():
    code = create_room_code()

    response = client.get(f"/rooms/{code.lower()}")

    assert response.status_code == 200
    assert response.json() == {
        "code": code,
        "connected": [],
        "companion_name": "",
        "place": "",
        "rider_name": "",
        "ride": None,
        "connection": {"companion": None, "rider": None},
        "simulation": None,
    }


def test_room_remembers_the_names_and_place():
    details = {"companion_name": " Marco ", "place": "along the river", "rider_name": "Carlo"}
    code = client.post("/rooms", json=details).json()["code"]

    room = client.get(f"/rooms/{code}").json()

    assert room["companion_name"] == "Marco"  # spaces around the name are removed
    assert room["place"] == "along the river"
    assert room["rider_name"] == "Carlo"


def test_too_long_name_is_refused():
    response = client.post("/rooms", json={"companion_name": "x" * 31})

    # 422 is the HTTP status code for "I understand the request, but the data is wrong".
    assert response.status_code == 422


def test_get_unknown_room_returns_404():
    response = client.get("/rooms/NOPE22")

    assert response.status_code == 404


def test_websocket_refuses_unknown_room():
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/rooms/NOPE22/ws?role=rider"):
            pass


def test_websocket_refuses_unknown_role():
    code = create_room_code()

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/rooms/{code}/ws?role=hacker"):
            pass


def test_messages_are_passed_between_companion_and_rider():
    code = create_room_code()

    with client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion:
        # Nobody else is in the room yet.
        assert companion.receive_json() == {"type": "welcome", "others": []}

        with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
            # The rider learns the companion is here; the companion learns the rider arrived.
            assert rider.receive_json() == {"type": "welcome", "others": ["companion"]}
            assert companion.receive_json() == {"type": "peer-joined", "role": "rider"}

            # Whatever one side sends, the other side receives unchanged.
            companion.send_json({"type": "offer", "description": "fake offer"})
            assert rider.receive_json() == {"type": "offer", "description": "fake offer"}

            rider.send_json({"type": "answer", "description": "fake answer"})
            assert companion.receive_json() == {"type": "answer", "description": "fake answer"}

        # When the rider leaves, the companion is told.
        assert companion.receive_json() == {"type": "peer-left", "role": "rider"}


def test_rejoining_replaces_the_old_connection():
    code = create_room_code()

    with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as first_rider:
        first_rider.receive_json()  # welcome

        with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as second_rider:
            assert second_rider.receive_json() == {"type": "welcome", "others": []}

            # The first connection was closed by the server, with the code that
            # tells it "you were replaced, don't reconnect".
            with pytest.raises(WebSocketDisconnect) as closed:
                first_rider.receive_json()
            assert closed.value.code == rooms.REPLACED_CLOSE_CODE

            # The room still has exactly one rider: the new one.
            assert list(rooms.get_room(code).peers) == ["rider"]


def test_staff_joins_and_its_cadence_reaches_companion_and_rider():
    code = create_room_code()

    with client.websocket_connect(f"/rooms/{code}/ws?role=companion") as companion:
        companion.receive_json()  # welcome
        with client.websocket_connect(f"/rooms/{code}/ws?role=rider") as rider:
            rider.receive_json()  # welcome
            companion.receive_json()  # peer-joined: rider

            with client.websocket_connect(f"/rooms/{code}/ws?role=staff") as staff:
                # Staff learns who is already here; the others learn staff arrived.
                assert staff.receive_json() == {"type": "welcome", "others": ["companion", "rider"]}
                assert companion.receive_json() == {"type": "peer-joined", "role": "staff"}
                assert rider.receive_json() == {"type": "peer-joined", "role": "staff"}

                # The cadence goes to both call screens.
                staff.send_json({"type": "cadence", "rpm": 62})
                assert companion.receive_json() == {"type": "cadence", "rpm": 62}
                assert rider.receive_json() == {"type": "cadence", "rpm": 62}

            # When staff leaves, the others are told, and the call partners stay in the room.
            assert companion.receive_json() == {"type": "peer-left", "role": "staff"}
            assert sorted(rooms.get_room(code).peers) == ["companion", "rider"]
