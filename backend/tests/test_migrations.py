"""Tests for the database migrations (Alembic).

These tests don't need PostgreSQL: they run the migrations on SQLite, a small
database that lives in a single file. tmp_path is a fresh temporary folder that
pytest gives each test, so the file is thrown away afterwards.
"""

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, inspect

from app.models import Base


def alembic_config(database_url: str) -> Config:
    config = Config("alembic.ini")
    config.set_main_option("sqlalchemy.url", database_url)
    return config


def test_migrations_create_the_three_tables(tmp_path):
    url = f"sqlite:///{tmp_path / 'test.db'}"

    command.upgrade(alembic_config(url), "head")

    tables = inspect(create_engine(url)).get_table_names()
    assert {"rider", "session", "event"} <= set(tables)


def test_migrations_match_the_models(tmp_path):
    """If someone changes app/models.py but forgets to write a migration, this fails."""
    url = f"sqlite:///{tmp_path / 'test.db'}"
    command.upgrade(alembic_config(url), "head")

    with create_engine(url).connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), Base.metadata)

    assert differences == []


def test_migrations_can_be_undone(tmp_path):
    url = f"sqlite:///{tmp_path / 'test.db'}"
    config = alembic_config(url)
    command.upgrade(config, "head")

    command.downgrade(config, "base")

    tables = inspect(create_engine(url)).get_table_names()
    assert not {"rider", "session", "event"} & set(tables)
