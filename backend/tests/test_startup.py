from threading import Event
from unittest.mock import patch

from fastapi.testclient import TestClient

from main import app


def test_liveness_during_slow_production_startup(monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    release = Event()
    entered = Event()

    def initialize(_backend):
        entered.set()
        release.wait(5)
        return object()

    with patch("main._initialize_retrieval", side_effect=initialize):
        with TestClient(app) as client:
            try:
                assert entered.wait(2)
                assert client.get("/health/live").json()["status"] == "alive"
                readiness = client.get("/health/ready")
                assert readiness.status_code == 503
                assert readiness.json()["status"] == "starting"
            finally:
                release.set()
            assert client.post("/api/search", json={}).status_code == 422
            assert client.get("/health/ready").json()["vector_store"] == "ok"


def test_failed_production_startup_blocks_retrieval(monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    with patch("main._initialize_retrieval", side_effect=RuntimeError("offline")):
        with TestClient(app) as client:
            assert client.post("/api/search", json={"query": "AI"}).status_code == 503
            assert client.get("/health/ready").json()["status"] == "degraded"
            assert client.get("/health/live").status_code == 200
