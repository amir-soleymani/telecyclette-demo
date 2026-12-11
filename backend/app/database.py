"""Database connection, using SQLAlchemy.

SQLAlchemy is a Python library for talking to SQL databases. The "engine" is
the object that knows how to open connections to our PostgreSQL database.
Tables (models) will be added in later phases.
"""

from sqlalchemy import create_engine, text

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
