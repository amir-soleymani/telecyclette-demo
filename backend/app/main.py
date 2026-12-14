"""The FastAPI application: the entry point of the backend.

FastAPI is a Python web framework. Each function decorated with
@app.get(...) answers HTTP requests sent to that path.
"""

import json

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field

from app import rooms
from app.config import FRONTEND_ORIGINS
from app.database import database_is_reachable

app = FastAPI(title="RideAlong API")

# CORS ("Cross-Origin Resource Sharing"): browsers block a page on one address
# (the frontend, port 3000) from reading responses from another address (this
# API, port 8000) unless the API says it is allowed. This middleware says so.
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    """Health check: tells us the API is running and whether the database answers.

    Docker, CI and the frontend home page use this to check the system is up.
    """
    return {
        "status": "ok",
        "database": "ok" if database_is_reachable() else "unreachable",
    }


class NewRoom(BaseModel):
    """What staff can fill in for a new session.

    Pydantic (part of FastAPI) checks the data for us: text that is too long is
    refused, and spaces around it are removed. Both fields are optional. We ask
    for a first name only, because the app should hold little personal data.
    """

    model_config = ConfigDict(str_strip_whitespace=True)

    companion_name: str = Field(default="", max_length=30)
    place: str = Field(default="", max_length=40)


@app.post("/rooms", status_code=201)
def create_room(details: NewRoom | None = None) -> dict:
    """Staff create a new ride session and get its room code back.

    201 is the HTTP status code for "Created".
    """
    details = details or NewRoom()
    room = rooms.create_room(details.companion_name, details.place)
    return {"code": room.code}


@app.get("/rooms/{code}")
def get_room(code: str) -> dict:
    """Check that a room exists, before a browser turns on its camera to join it."""
    room = rooms.get_room(code)
    if room is None:
        # 404 is the HTTP status code for "Not Found".
        raise HTTPException(status_code=404, detail="Room not found")
    return {
        "code": room.code,
        "connected": list(room.peers),
        "companion_name": room.companion_name,
        "place": room.place,
    }


@app.websocket("/rooms/{code}/ws")
async def room_socket(websocket: WebSocket, code: str, role: str) -> None:
    """Signaling: pass messages between the companion and the rider.

    A WebSocket is a connection that stays open, so both sides can send
    messages at any time (normal HTTP is one question, one answer).

    To start a WebRTC video call, the two browsers must swap some connection
    details first (an "offer", an "answer" and "ICE candidates"). They can't
    reach each other directly yet, so they send these through this endpoint.
    The backend is like a postman: it delivers each message to the other
    browser in the room without opening it. The video itself never passes
    through the backend; it goes straight from browser to browser.

    The staff page joins the same room to send the rider's cadence, as
    {"type": "cadence", "rpm": 62}. The backend passes it on like any other message.

    The role comes from the address, e.g. /rooms/K7M2QX/ws?role=rider
    """
    room = rooms.get_room(code)
    if room is None or role not in rooms.ROLES:
        # Closing before accepting refuses the connection.
        await websocket.close()
        return

    await websocket.accept()

    # Only one browser per role. If the same role connects again (for example
    # the page was reloaded), the new connection replaces the old one.
    old_websocket = room.peers.get(role)
    if old_websocket is not None:
        try:
            await old_websocket.close()
        except Exception:
            pass  # It was already closed.
    room.peers[role] = websocket

    # Tell the new browser who is already here, and tell the others it arrived.
    others = [other for other in room.peers if other != role]
    await websocket.send_json({"type": "welcome", "others": others})
    await room.send_to_others(role, json.dumps({"type": "peer-joined", "role": role}))

    try:
        # Wait for messages forever, and forward each one to the other browser.
        while True:
            message = await websocket.receive_text()
            await room.send_to_others(role, message)
    except WebSocketDisconnect:
        pass  # The browser closed the page or lost its connection.
    finally:
        # Only clean up if we were not already replaced by a newer connection.
        if room.peers.get(role) is websocket:
            del room.peers[role]
            await room.send_to_others(role, json.dumps({"type": "peer-left", "role": role}))
