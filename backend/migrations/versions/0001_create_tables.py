"""Create the first three tables: rider, session and event.

This is migration number 0001. Alembic drafted it from app/models.py
("alembic revision --autogenerate"), and we checked it by hand.

upgrade() creates the tables. downgrade() removes them again, in reverse
order, because an event points to a session and a session points to a rider.
"""

import sqlalchemy as sa
from alembic import op

# Alembic uses these to put migrations in order: this one comes first.
revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "rider",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("pseudonym", sa.String(length=20), nullable=False),
        sa.Column("display_first_name", sa.String(length=30), nullable=False),
        sa.Column("photo_path", sa.String(length=200), nullable=True),
        sa.Column("notes_for_staff", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("pseudonym"),
    )
    op.create_table(
        "session",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("rider_id", sa.Integer(), nullable=True),
        sa.Column("room_code", sa.String(length=6), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("max_duration_min", sa.Integer(), nullable=True),
        sa.Column("exertion_ceiling", sa.Integer(), nullable=True),
        sa.Column("stop_reason", sa.String(length=60), nullable=True),
        sa.Column("mood_before", sa.Integer(), nullable=True),
        sa.Column("mood_after", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["rider_id"], ["rider.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_session_room_code", "session", ["room_code"])
    op.create_table(
        "event",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("session_id", sa.Integer(), nullable=False),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("type", sa.String(length=20), nullable=False),
        sa.Column("value", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["session_id"], ["session.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_event_session_id", "event", ["session_id"])


def downgrade() -> None:
    op.drop_index("ix_event_session_id", table_name="event")
    op.drop_table("event")
    op.drop_index("ix_session_room_code", table_name="session")
    op.drop_table("session")
    op.drop_table("rider")
