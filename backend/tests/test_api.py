import os
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///./test_campus.db"

from app.main import app

client = TestClient(app)


def auth_headers():
    response = client.post("/auth/login", json={"email": "admin@example.com", "password": "test"})
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health():
    assert client.get("/health").status_code == 200


def test_duplicate_email_and_phone_validation():
    headers = auth_headers()
    payload = {
        "name": "Test Student",
        "email": "duplicate@example.com",
        "phone": "9999999999",
        "college": "Test College",
        "department": "CSE",
    }
    first = client.post("/students", json=payload, headers=headers)
    assert first.status_code == 200
    duplicate = client.post("/students", json=payload, headers=headers)
    assert duplicate.status_code == 409


def test_dashboard_api_is_public():
    assert client.get("/students").status_code == 200
