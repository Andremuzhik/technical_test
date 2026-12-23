from tests.test_auth import register


def create_habit(client, title="Зарядка"):
    return client.post("/api/habits", json={"title": title})


def mark(client, habit_id, date, today="2026-12-22", done=True):
    return client.post(
        f"/api/habits/{habit_id}/completions",
        json={"date": date, "today": today, "done": done},
    )


def test_habit_completion_belongs_to_selected_day(client):
    register(client)
    habit_id = create_habit(client).json()["id"]

    marked = mark(client, habit_id, "2026-12-21")
    assert marked.status_code == 200

    day_21 = client.get("/api/habits", params={"date": "2026-12-21", "today": "2026-12-22"})
    day_22 = client.get("/api/habits", params={"date": "2026-12-22", "today": "2026-12-22"})
    assert day_21.json()[0]["done"] is True
    assert day_22.json()[0]["done"] is False


def test_cannot_mark_future_day(client):
    register(client)
    habit_id = create_habit(client).json()["id"]
    response = mark(client, habit_id, "2026-12-23", today="2026-12-22")
    assert response.status_code == 422


def test_unmark_habit_and_keep_history(client):
    register(client)
    habit_id = create_habit(client).json()["id"]
    mark(client, habit_id, "2026-12-20")
    mark(client, habit_id, "2026-12-21")
    unmarked = mark(client, habit_id, "2026-12-21", done=False)
    assert unmarked.status_code == 200

    history = client.get(f"/api/habits/{habit_id}/history")
    assert history.status_code == 200
    assert history.json()["dates"] == ["2026-12-20"]


def test_habits_persist_after_relogin(client):
    register(client)
    habit_id = create_habit(client, "Чтение").json()["id"]
    mark(client, habit_id, "2026-12-22")
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "anna@example.com", "password": "secret123"})

    listed = client.get("/api/habits", params={"date": "2026-12-22", "today": "2026-12-22"})
    assert listed.json()[0]["title"] == "Чтение"
    assert listed.json()[0]["done"] is True


def test_empty_habit_title_rejected(client):
    register(client)
    response = create_habit(client, "   ")
    assert response.status_code == 422


def test_owner_can_delete_habit_with_history(client):
    register(client)
    habit_id = create_habit(client).json()["id"]
    mark(client, habit_id, "2026-12-22")

    deleted = client.delete(f"/api/habits/{habit_id}")
    assert deleted.status_code == 200

    listed = client.get("/api/habits", params={"date": "2026-12-22", "today": "2026-12-22"})
    assert listed.json() == []
    history = client.get(f"/api/habits/{habit_id}/history")
    assert history.status_code == 404
