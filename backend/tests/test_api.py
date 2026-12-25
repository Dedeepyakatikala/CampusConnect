import os
from datetime import datetime, timedelta, timezone

from jose import jwt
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


def test_login_token_expires_after_seven_days():
    issued_before = datetime.now(timezone.utc)
    response = client.post(
        "/auth/login",
        json={"email": "admin@example.com", "password": "test"},
    )
    issued_after = datetime.now(timezone.utc)

    assert response.status_code == 200
    claims = jwt.get_unverified_claims(response.json()["access_token"])
    expires_at = datetime.fromtimestamp(claims["exp"], timezone.utc)
    expiry_delta = timedelta(days=7)

    assert issued_before + expiry_delta - timedelta(seconds=1) <= expires_at
    assert expires_at <= issued_after + expiry_delta


def test_live_frontend_origin_is_allowed_by_cors():
    origin = "https://campusconnect-web-kq7a.onrender.com"
    response = client.options(
        "/students",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin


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


def test_unauthorized_api_access():
    assert client.get("/students").status_code == 403
