"""The exertion check-in: every 3 minutes the rider is asked "How hard does this feel?".

Why: many older adults take beta-blockers, which keep the heart
rate low, so heart rate can't tell us how hard they are working. How hard it
*feels* to them (perceived exertion) is the safer main signal.

The question stays on the rider's screen for 30 seconds. If nobody answers, it
goes away quietly and we write down "no answer" (level None). The rider never
gets a penalty, but staff get a suggestion to look at them (see alerts.py).

This runs as an asyncio "task": a piece of work that waits in the background
(asyncio.sleep) without blocking the rest of the backend.
"""

import asyncio

from app import database
from app.config import ANSWER_WINDOW_SECONDS, EXERTION_EVERY_SECONDS
from app.models import Event
from app.rooms import Room

# Kept here (not just inside the functions) so tests can make them shorter.
every_seconds = EXERTION_EVERY_SECONDS
answer_window_seconds = ANSWER_WINDOW_SECONDS

# Python only keeps a background task alive while something refers to it.
_running_tasks: set[asyncio.Task] = set()


async def exertion_checkins(room: Room) -> None:
    """Ask the question again and again, until the ride ends (the task is cancelled)."""
    while True:
        await asyncio.sleep(every_seconds)
        # Safety goes first: a mood question that is still open makes way for
        # the check-in. Otherwise a rider who never answers the mood question
        # would never be asked how hard it feels, and nobody would notice.
        # Staff can ask the mood question again afterwards.
        if room.question is not None and room.question["type"] == "ask-mood":
            room.question = None
        await ask_exertion(room)


async def ask_exertion(room: Room) -> bool:
    """Show the exertion question now. Returns False if another question is showing.

    One thing at a time on the rider's screen, so staff can't ask this while
    the rider is still answering something else.
    """
    if room.question is not None:
        return False
    question = {"type": "ask-exertion"}
    await room.ask(question)
    task = asyncio.create_task(close_if_unanswered(room, question))
    _running_tasks.add(task)
    task.add_done_callback(_running_tasks.discard)  # forget it once it has finished
    return True


async def close_if_unanswered(room: Room, question: dict) -> None:
    """After 30 seconds, take this question away if it is still unanswered."""
    await asyncio.sleep(answer_window_seconds)
    # "is" checks it is the very same question, not a newer one asked since.
    if room.question is not question:
        return
    await room.close_question()
    if room.session_id is not None:
        save_event(room.session_id, "exertion", {"level": None})


def save_event(session_id: int, event_type: str, value: dict) -> None:
    """Save one event in the database.

    This runs outside of a web request, so it opens its own database session
    instead of getting one from FastAPI.
    """
    with database.SessionLocal() as db:
        db.add(Event(session_id=session_id, type=event_type, value=value))
        db.commit()
