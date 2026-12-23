from tests.test_auth import register
from tests.test_profile import save_profile


def test_entertainment_requires_profile_birth_date(client):
    register(client)
    response = client.get("/api/entertainment", params={"date": "2026-12-22", "today": "2026-12-22"})
    assert response.status_code == 409


def test_horoscope_and_affirmation_are_labeled_entertainment(client):
    register(client)
    save_profile(client, birth_date="1994-03-21")
    response = client.get("/api/entertainment", params={"date": "2026-12-22", "today": "2026-12-22"})
    assert response.status_code == 200
    body = response.json()
    assert body["disclaimer"]
    assert "развлек" in body["disclaimer"].lower()
    assert body["zodiac"] == "Овен"
    assert body["horoscope"]
    assert body["affirmation"]
    assert body["tarot"] is None
    assert body["dice"] is None


def test_tarot_and_dice_appear_only_after_action(client):
    register(client)
    save_profile(client)
    before = client.get("/api/entertainment", params={"date": "2026-12-22", "today": "2026-12-22"}).json()
    assert before["tarot"] is None
    assert before["dice"] is None

    tarot = client.post("/api/entertainment/tarot", json={"date": "2026-12-22", "today": "2026-12-22"})
    dice = client.post("/api/entertainment/dice", json={"date": "2026-12-22", "today": "2026-12-22"})
    assert tarot.status_code == 200
    assert dice.status_code == 200
    assert tarot.json()["card"]["name"]
    assert 1 <= dice.json()["value"] <= 6

    after = client.get("/api/entertainment", params={"date": "2026-12-22", "today": "2026-12-22"}).json()
    assert after["tarot"]["name"] == tarot.json()["card"]["name"]
    assert after["dice"] == dice.json()["value"]


def test_tarot_repeat_returns_same_card_for_the_day(client):
    register(client)
    save_profile(client)
    first = client.post("/api/entertainment/tarot", json={"date": "2026-12-22", "today": "2026-12-22"})
    second = client.post("/api/entertainment/tarot", json={"date": "2026-12-22", "today": "2026-12-22"})
    assert first.json()["card"] == second.json()["card"]
    assert second.json()["already_drawn"] is True


def test_dice_can_be_rerolled_and_stores_last_value(client):
    register(client)
    save_profile(client)
    first = client.post("/api/entertainment/dice", json={"date": "2026-12-22", "today": "2026-12-22"})
    second = client.post("/api/entertainment/dice", json={"date": "2026-12-22", "today": "2026-12-22"})
    assert first.status_code == 200
    assert second.status_code == 200
    loaded = client.get("/api/entertainment", params={"date": "2026-12-22", "today": "2026-12-22"})
    assert loaded.json()["dice"] == second.json()["value"]


def test_entertainment_is_tied_to_selected_day(client):
    register(client)
    save_profile(client)
    client.post("/api/entertainment/tarot", json={"date": "2026-12-21", "today": "2026-12-22"})
    today_view = client.get("/api/entertainment", params={"date": "2026-12-22", "today": "2026-12-22"})
    previous_view = client.get("/api/entertainment", params={"date": "2026-12-21", "today": "2026-12-22"})
    assert today_view.json()["tarot"] is None
    assert previous_view.json()["tarot"] is not None
