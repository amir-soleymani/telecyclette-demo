"""Alembic runs this file every time it applies migrations.

It connects to the database and runs the migration files in migrations/versions/.
"""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine

from app.config import DATABASE_URL
from app.models import Base

# Use the logging settings from alembic.ini.
if context.config.config_file_name is not None:
    fileConfig(context.config.config_file_name)

# Our models. "alembic revision --autogenerate" compares them with the real
# database and writes a draft migration for whatever is different.
target_metadata = Base.metadata


def database_url() -> str:
    """The database address: one given to Alembic directly (tests do this), else DATABASE_URL."""
    return context.config.get_main_option("sqlalchemy.url") or DATABASE_URL


def run_migrations() -> None:
    engine = create_engine(database_url())
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        # A transaction: either every step works, or nothing is changed.
        with context.begin_transaction():
            context.run_migrations()


run_migrations()
