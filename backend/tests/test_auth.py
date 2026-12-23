def register(client, email="anna@example.com", password="secret123", display_name="Анна"):
    return client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "display_name": display_name},
    )


def login(client, email="anna@example.com", password="secret123"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_register_creates_user_and_sets_session_cookie(client):
    response = register(client)

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "anna@example.com"
    assert body["display_name"] == "Анна"
    assert "password" not in body
    assert "session" in response.cookies

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == "anna@example.com"


def test_register_rejects_duplicate_email(client):
    assert register(client).status_code == 201
    response = register(client, display_name="Другая Анна")
    assert response.status_code == 409


def test_register_rejects_short_password_and_invalid_email(client):
    short = register(client, password="123")
    invalid = register(client, email="not-an-email")
    assert short.status_code == 422
    assert invalid.status_code == 422


def test_login_with_wrong_password_fails(client):
    register(client)
    client.post("/api/auth/logout")
    response = login(client, password="wrong-password")
    assert response.status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_login_and_logout_flow(client):
    register(client)
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401

    logged_in = login(client)
    assert logged_in.status_code == 200
    assert client.get("/api/auth/me").json()["email"] == "anna@example.com"

    logged_out = client.post("/api/auth/logout")
    assert logged_out.status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_protected_routes_require_auth(client):
    assert client.get("/api/profile").status_code == 401
    assert client.get("/api/habits", params={"date": "2026-12-22", "today": "2026-12-22"}).status_code == 401
    assert client.get("/api/news", params={"today": "2026-12-22"}).status_code == 401


def test_users_cannot_read_or_mutate_each_others_habits(client):
    register(client, email="a@example.com", display_name="A")
    created = client.post("/api/habits", json={"title": "Зарядка"})
    assert created.status_code == 201
    habit_id = created.json()["id"]
    client.post("/api/auth/logout")

    register(client, email="b@example.com", display_name="B")
    listed = client.get("/api/habits", params={"date": "2026-12-22", "today": "2026-12-22"})
    assert listed.status_code == 200
    assert listed.json() == []

    stolen_toggle = client.post(
        f"/api/habits/{habit_id}/completions",
        json={"date": "2026-12-22", "today": "2026-12-22", "done": True},
    )
    stolen_history = client.get(f"/api/habits/{habit_id}/history")
    stolen_delete = client.delete(f"/api/habits/{habit_id}")
    assert stolen_toggle.status_code == 404
    assert stolen_history.status_code == 404
    assert stolen_delete.status_code == 404
