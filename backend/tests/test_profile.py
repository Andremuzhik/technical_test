from datetime import date
import sqlite3

import pytest

from app.main import create_app
from app.services.profile import calculate_age, zodiac_sign
from tests.test_auth import register


def save_profile(client, birth_date="1994-03-21", interests=None, today="2026-12-22", display_name="Анна"):
    return client.put(
        "/api/profile",
        json={
            "display_name": display_name,
            "birth_date": birth_date,
            "interests": interests if interests is not None else ["наука", "технологии"],
            "today": today,
        },
    )


def test_profile_requires_birth_date(client):
    register(client)
    response = save_profile(client, birth_date="")
    assert response.status_code == 422


def test_profile_rejects_blank_display_name(client):
    register(client, display_name="Анна")
    response = save_profile(client, display_name="   ")
    assert response.status_code == 422
    loaded = client.get("/api/profile", params={"today": "2026-12-22"})
    assert loaded.status_code == 200
    assert loaded.json()["display_name"] == "Анна"


@pytest.mark.parametrize(
    "birth_date",
    ["2023-02-29", "1990-04-31", "not-a-date", "13/13/2000", "2026-12-23", "1899-12-31"],
)
def test_profile_rejects_invalid_birth_dates(client, birth_date):
    register(client)
    response = save_profile(client, birth_date=birth_date, today="2026-12-22")
    assert response.status_code == 422


def test_profile_accepts_birth_date_today_with_age_zero(client):
    register(client)
    response = save_profile(client, birth_date="2026-12-22", today="2026-12-22")
    assert response.status_code == 200
    body = response.json()
    assert body["age"] == 0
    assert body["zodiac"] == "Козерог"


def test_age_on_birthday_and_day_before():
    birth = date(1994, 3, 21)
    assert calculate_age(birth, date(2026, 3, 21)) == 32
    assert calculate_age(birth, date(2026, 3, 20)) == 31


def test_leap_day_birthday_in_non_leap_year():
    birth = date(2000, 2, 29)
    assert zodiac_sign(birth) == "Рыбы"
    assert calculate_age(birth, date(2025, 2, 27)) == 24
    assert calculate_age(birth, date(2025, 2, 28)) == 25
    assert calculate_age(birth, date(2024, 2, 29)) == 24


@pytest.mark.parametrize(
    ("birth", "sign"),
    [
        (date(1990, 3, 20), "Рыбы"),
        (date(1990, 3, 21), "Овен"),
        (date(1990, 4, 19), "Овен"),
        (date(1990, 4, 20), "Телец"),
        (date(1990, 12, 21), "Стрелец"),
        (date(1990, 12, 22), "Козерог"),
        (date(1990, 1, 19), "Козерог"),
        (date(1990, 1, 20), "Водолей"),
        (date(1990, 2, 18), "Водолей"),
        (date(1990, 2, 19), "Рыбы"),
    ],
)
def test_zodiac_boundaries(birth, sign):
    assert zodiac_sign(birth) == sign


def test_saving_profile_returns_age_zodiac_and_interests(client):
    register(client)
    response = save_profile(client)
    assert response.status_code == 200
    body = response.json()
    assert body["display_name"] == "Анна"
    assert body["birth_date"] == "1994-03-21"
    assert body["age"] == 32
    assert body["zodiac"] == "Овен"
    assert body["interests"] == ["наука", "технологии"]

    loaded = client.get("/api/profile", params={"today": "2026-12-22"})
    assert loaded.status_code == 200
    assert loaded.json()["interests"] == ["наука", "технологии"]
    assert loaded.json()["avatar"] == "female"


def test_changing_interests_persists_after_reload(client):
    register(client)
    save_profile(client, interests=["спорт"])
    updated = save_profile(client, interests=["космос", "культура"])
    assert updated.json()["interests"] == ["космос", "культура"]

    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "anna@example.com", "password": "secret123"})
    loaded = client.get("/api/profile", params={"today": "2026-12-22"})
    assert loaded.json()["interests"] == ["космос", "культура"]


def test_users_cannot_see_each_others_profile(client):
    register(client, email="a@example.com", display_name="A")
    save_profile(client, display_name="A", interests=["наука"])
    client.post("/api/auth/logout")

    register(client, email="b@example.com", display_name="B")
    profile_b = client.get("/api/profile", params={"today": "2026-12-22"})
    assert profile_b.status_code == 200
    assert profile_b.json()["display_name"] == "B"
    assert profile_b.json()["birth_date"] is None
    assert profile_b.json()["interests"] == []
    assert profile_b.json()["avatar"] == "female"


def test_profile_avatar_defaults_to_female(client):
    register(client)
    loaded = client.get("/api/profile", params={"today": "2026-12-22"})
    assert loaded.status_code == 200
    assert loaded.json()["avatar"] == "female"


def test_avatar_can_be_switched_and_persists(client):
    register(client)
    updated = client.patch("/api/profile/avatar", json={"avatar": "male", "today": "2026-12-22"})
    assert updated.status_code == 200
    assert updated.json()["avatar"] == "male"

    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "anna@example.com", "password": "secret123"})
    loaded = client.get("/api/profile", params={"today": "2026-12-22"})
    assert loaded.json()["avatar"] == "male"

    save_profile(client)
    assert client.get("/api/profile", params={"today": "2026-12-22"}).json()["avatar"] == "male"


def test_avatar_rejects_unknown_value(client):
    register(client)
    response = client.patch("/api/profile/avatar", json={"avatar": "robot", "today": "2026-12-22"})
    assert response.status_code == 422
    assert client.get("/api/profile", params={"today": "2026-12-22"}).json()["avatar"] == "female"


def test_users_cannot_change_each_others_avatar(client):
    register(client, email="a@example.com", display_name="A")
    client.patch("/api/profile/avatar", json={"avatar": "male", "today": "2026-12-22"})
    client.post("/api/auth/logout")

    register(client, email="b@example.com", display_name="B")
    assert client.get("/api/profile", params={"today": "2026-12-22"}).json()["avatar"] == "female"

    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "a@example.com", "password": "secret123"})
    assert client.get("/api/profile", params={"today": "2026-12-22"}).json()["avatar"] == "male"


def test_existing_profiles_table_gets_avatar_column(tmp_path):
    db_path = tmp_path / "old.db"
    connection = sqlite3.connect(db_path)
    connection.execute("CREATE TABLE profiles (user_id INTEGER PRIMARY KEY, birth_date VARCHAR(10))")
    connection.execute("INSERT INTO profiles (user_id, birth_date) VALUES (1, '1994-03-21')")
    connection.commit()
    connection.close()

    create_app(f"sqlite:///{db_path}")

    connection = sqlite3.connect(db_path)
    columns = [row[1] for row in connection.execute("PRAGMA table_info(profiles)")]
    avatar = connection.execute("SELECT avatar FROM profiles WHERE user_id = 1").fetchone()[0]
    connection.close()
    assert "avatar" in columns
    assert avatar == "female"
