"""Shared test setup. pytest loads this file by itself before the tests.

Every test gets a fresh, empty SQLite database (a database stored in one file
in a temporary folder), with the tables made by our real Alembic migrations.
So the tests don't need PostgreSQL, and can't affect each other.
"""

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import database, rooms


@pytest.fixture(autouse=True)
def test_database(tmp_path, monkeypatch):
    """autouse=True: pytest uses this for every test without being asked."""
    url = f"sqlite:///{tmp_path / 'test.db'}"
    config = Config("alembic.ini")
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "head")

    TestSession = sessionmaker(bind=create_engine(url))

    # Wherever the backend opens a database session, it now opens one on the
    # test database. monkeypatch puts the real one back after the test.
    monkeypatch.setattr(database, "SessionLocal", TestSession)
    return TestSession


@pytest.fixture(autouse=True)
def empty_rooms():
    """Start every test with no rooms."""
    rooms.rooms.clear()
    yield
    rooms.rooms.clear()
