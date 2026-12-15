"""Database tables, written as Python classes (SQLAlchemy "models").

A table is like one tab of a spreadsheet: each row is one record, each column
one piece of information. A "model" is a Python class that describes one
table, so we can work with rows as normal Python objects instead of SQL text.

We keep the data small on purpose (privacy by design, see PLAN.md section 4.6):
  - rider:   who rides. A pseudonym such as "R-0042" plus a first name only.
  - session: one ride, with the safety settings and the mood answers.
  - event:   everything that happens during a ride, with a timestamp
             (cadence, exertion answers, heart rate, alerts, the stop).
No video or audio is ever stored.

The tables are created by Alembic migrations (see backend/migrations/), not by
this file. This file is what the Python code uses to read and write rows.
"""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    """The current time in UTC (one world clock, so times never depend on a time zone)."""
    return datetime.now(UTC)


class Base(DeclarativeBase):
    """Every model inherits from this. SQLAlchemy uses it to collect all the tables."""


class Rider(Base):
    __tablename__ = "rider"

    # Mapped[int] says what Python type the column holds. primary_key=True makes
    # it the row's unique number, filled in by the database.
    id: Mapped[int] = mapped_column(primary_key=True)
    # Pseudonym: a code instead of a real name, e.g. "R-0042". unique=True means
    # two riders can never have the same one.
    pseudonym: Mapped[str] = mapped_column(String(20), unique=True)
    display_first_name: Mapped[str] = mapped_column(String(30))
    # "| None" means the column may be empty (NULL in SQL).
    photo_path: Mapped[str | None] = mapped_column(String(200))
    notes_for_staff: Mapped[str] = mapped_column(Text, default="")

    # Not a column: a shortcut to this rider's sessions (rider.sessions).
    sessions: Mapped[list["RideSession"]] = relationship(back_populates="rider")


class RideSession(Base):
    # The Python class is called RideSession so it isn't confused with
    # SQLAlchemy's own "Session" (a connection to the database). The table is "session".
    __tablename__ = "session"

    id: Mapped[int] = mapped_column(primary_key=True)
    # A foreign key points to a row in another table: this session's rider.
    # It may be empty for now, because staff can start a ride without choosing a rider.
    rider_id: Mapped[int | None] = mapped_column(ForeignKey("rider.id"))
    room_code: Mapped[str] = mapped_column(String(6), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Soft limits that staff set before the ride (PLAN.md 4.3).
    max_duration_min: Mapped[int | None] = mapped_column(Integer)
    exertion_ceiling: Mapped[int | None] = mapped_column(Integer)
    stop_reason: Mapped[str | None] = mapped_column(String(60))
    # Mood on the 5-face scale: 1 (very sad) to 5 (very happy).
    mood_before: Mapped[int | None] = mapped_column(Integer)
    mood_after: Mapped[int | None] = mapped_column(Integer)

    rider: Mapped[Rider | None] = relationship(back_populates="sessions")
    events: Mapped[list["Event"]] = relationship(back_populates="session")


# The kinds of event we record. The report and the research export use these.
EVENT_TYPES = ("cadence", "exertion", "hr", "alert", "connection", "stop")


class Event(Base):
    __tablename__ = "event"

    id: Mapped[int] = mapped_column(primary_key=True)
    # index=True makes "all events of this session" quick to find.
    session_id: Mapped[int] = mapped_column(ForeignKey("session.id"), index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    type: Mapped[str] = mapped_column(String(20))
    # JSON lets each type keep its own details, e.g. {"rpm": 62} or {"level": 4}.
    value: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)

    session: Mapped[RideSession] = relationship(back_populates="events")
