"""Tests for the /health endpoint.

TestClient sends fake HTTP requests straight to our app, without starting a
real server. monkeypatch lets a test temporarily replace a function, so we can
pretend the database is up or down without needing a real database.
"""

from fastapi.testclient import TestClient

from app import main

client = TestClient(main.app)


def test_health_when_database_is_up(monkeypatch):
    monkeypatch.setattr(main, "database_is_reachable", lambda: True)

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_health_when_database_is_down(monkeypatch):
    monkeypatch.setattr(main, "database_is_reachable", lambda: False)

    response = client.get("/health")

    # The API itself still answers, it just reports the database problem.
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "unreachable"}
