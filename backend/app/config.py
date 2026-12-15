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

# The exertion check-in (PLAN.md 4.3): how often the rider is asked "How hard
# does this feel?" (every 3 minutes), and how long the question stays on the
# screen if nobody answers (30 seconds). Tests make these much shorter.
EXERTION_EVERY_SECONDS = float(os.getenv("EXERTION_EVERY_SECONDS", "180"))
ANSWER_WINDOW_SECONDS = float(os.getenv("ANSWER_WINDOW_SECONDS", "30"))
