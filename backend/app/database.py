"""Database connection, using SQLAlchemy.

SQLAlchemy is a Python library for talking to SQL databases. The "engine" is
the object that knows how to open connections to our PostgreSQL database.
The tables themselves are described in models.py and created by Alembic
(see migrations/).
"""

from collections.abc import Iterator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.config import DATABASE_URL

# pool_pre_ping=True: before reusing a connection, check it is still alive.
engine = create_engine(DATABASE_URL, pool_pre_ping=True)


def database_is_reachable() -> bool:
    """Return True if we can run a tiny query (SELECT 1) on the database."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except Exception:
        # Any failure (database down, wrong password, ...) means "not reachable".
        return False


# A "session factory": each call to SessionLocal() opens a short conversation
# with the database, in which we can read and save rows. (This "session" is
# SQLAlchemy's word; it has nothing to do with a ride session.)
SessionLocal = sessionmaker(bind=engine)


def get_db() -> Iterator[Session]:
    """Give one request its own database session, and close it when the request is done.

    FastAPI calls this for every endpoint that asks for it with Depends(get_db).
    Tests swap it for one that uses a temporary SQLite database.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
