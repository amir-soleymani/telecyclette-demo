# Recipe for the backend container image.
FROM python:3.12-slim

WORKDIR /app

# Install dependencies first, so Docker can reuse this step when only code changes.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
# Alembic's settings and the migration files that create the database tables.
COPY alembic.ini .
COPY migrations ./migrations

EXPOSE 8000
# On start: bring the database tables up to date, add the demo data (only the
# first time, see app/seed.py), then start the API.
# "sh -c" lets us run several commands, one after the other ("&&" = only if the first worked).
CMD ["sh", "-c", "alembic upgrade head && python -m app.seed && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
