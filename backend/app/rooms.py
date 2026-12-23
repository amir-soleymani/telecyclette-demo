"""Rooms: one "room" per ride session, identified by a short code.

A room is where the companion's browser and the rider's browser meet. While
they set up the video call, they send each other small messages through the
room (this is called "signaling", see main.py).

The rooms live only in the backend's memory (a Python dict). That keeps
things simple, but it means rooms disappear when the backend restarts. When
staff start the ride, the ride itself is saved in the database (the "session"
table) and the room remembers its id.
"""

import asyncio
import json
import secrets

from fastapi import WebSocket

# Letters and digits that are hard to mix up when read aloud or typed:
# no O/0, no I/1/L. Six of them give about 887 million possible codes.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 6

# The browsers that can join a room. The companion and the rider take part in
# the video call. "staff" is the laptop next to the bike: it doesn't join the
# call, it only sends the rider's pedaling speed (cadence) to the others.
ROLES = ("companion", "rider", "staff")

# When the same role joins a room again, the backend closes the older
# connection with this code. It tells that browser "you were replaced, don't
# reconnect", so two open pages don't keep pushing each other out.
# WebSocket close codes 4000-4999 are free for apps to use. The frontend uses
# the same number (REPLACED_CLOSE_CODE in useVideoCall.ts).
REPLACED_CLOSE_CODE = 4000


class Room:
    """One ride session: its code and the browsers currently connected to it."""

    def __init__(self, code: str, companion_name: str = "", place: str = "", rider_name: str = ""):
        self.code = code
        # Shown to the rider: "Riding with Marco along the river". May be empty.
        self.companion_name = companion_name
        self.place = place
        # Shown to the companion: "Riding with Carlo". Kept in memory only, like
        # the rest of the room: it is never saved in the database.
        self.rider_name = rider_name
        # Maps a role ("companion", "rider" or "staff") to that browser's open WebSocket.
        self.peers: dict[str, WebSocket] = {}
        # The id of this ride's row in the "session" table, once staff press "Start the ride".
        self.session_id: int | None = None
        # The question the rider's screen is showing right now, or None. Kept
        # here so a rider who joins late (or reloads) still gets it.
        # Example: {"type": "ask-mood", "moment": "before"}
        self.question: dict | None = None
        # The timer that asks "How hard does this feel?" every few minutes (see checkins.py).
        self.checkin_task: asyncio.Task | None = None
        # True once staff have ended the ride (see stop_ride in main.py).
        self.ended = False
        # Connection reports (see connection.py): the latest one of each phone,
        # how many times each role has joined, and when we last saved a report.
        self.connection: dict[str, dict] = {}
        self.joins: dict[str, int] = {}
        self.last_saved: dict[str, float] = {}
        # A pretend bad connection set by staff for testing ("weak" or "poor"),
        # or None for the real connection (see simulate in main.py).
        self.simulation: str | None = None

    async def ask(self, question: dict) -> None:
        """Show a question on the rider's screen, and remember it for a late rider."""
        self.question = question
        await self.send_to("rider", json.dumps(question))

    async def close_question(self) -> None:
        """Take the question away from the rider's screen."""
        self.question = None
        await self.send_to("rider", json.dumps({"type": "close-question"}))

    async def send_to(self, role: str, text: str) -> None:
        """Send a text message to one browser, if it is connected."""
        websocket = self.peers.get(role)
        if websocket is None:
            return
        try:
            await websocket.send_text(text)
        except Exception:
            pass  # That browser has just gone away. Its own handler cleans up.

    async def send_to_others(self, sender_role: str, text: str) -> None:
        """Send a text message to every connected browser except the sender."""
        # list(...) makes a copy, so it's safe if someone leaves while we loop.
        for role, websocket in list(self.peers.items()):
            if role == sender_role:
                continue
            try:
                await websocket.send_text(text)
            except Exception:
                # That browser has just gone away. Its own handler cleans up.
                pass


# All rooms that exist right now, by code.
rooms: dict[str, Room] = {}


def new_code() -> str:
    """Make a random room code such as "K7M2QX".

    `secrets` is Python's module for unpredictable random values, so nobody can
    guess the next code.
    """
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))


def create_room(companion_name: str = "", place: str = "", rider_name: str = "") -> Room:
    """Create a room with a new code that is not already in use."""
    code = new_code()
    while code in rooms:
        code = new_code()
    room = Room(code, companion_name, place, rider_name)
    rooms[code] = room
    return room


def get_room(code: str) -> Room | None:
    """Find a room by its code (upper or lower case). None if it doesn't exist."""
    return rooms.get(code.upper())
