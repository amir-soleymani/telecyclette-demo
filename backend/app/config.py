"""Settings for the backend, read from environment variables.

An "environment variable" is a named value set outside the code (for example
in docker-compose.yml or your terminal). Reading settings this way means the
same code can run on your laptop, in Docker and in CI without changes.
"""

import os

# Where the PostgreSQL database lives. The default matches docker-compose.yml
# when you run the backend on your own machine and only the database in Docker.
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg://ridealong:ridealong@localhost:5432/ridealong",
)

# Which web addresses (the frontend) are allowed to call this API from a
# browser. Several values are separated by commas. The defaults cover the
# normal dev server and the HTTPS one (see "HTTPS for phones" in the README).
FRONTEND_ORIGINS = os.getenv(
    "FRONTEND_ORIGINS", "http://localhost:3000,https://localhost:3000"
).split(",")
