from app.services.ranking import rank_news
from tests.test_auth import register
from tests.test_profile import save_profile

SAMPLE_NEWS = [
    {
        "title": "Учёные описали новый сигнал из дальнего космоса",
        "summary": "Исследование космоса и астрономии",
        "source": "N+1",
        "url": "https://nplus1.ru/news/space-1",
        "published_at": "2026-12-22T08:00:00",
        "topics": ["космос", "наука"],
    },
    {
        "title": "Клуб выиграл дерби в серии пенальти",
        "summary": "Спорт и футбол",
        "source": "Чемпионат",
        "url": "https://www.championat.com/football/1",
        "published_at": "2026-12-22T09:00:00",
        "topics": ["спорт"],
    },
    {
        "title": "Вышла новая версия языка программирования",
        "summary": "Технологии разработки",
        "source": "Хабр",
        "url": "https://habr.com/ru/articles/1/",
        "published_at": "2026-12-21T18:00:00",
        "topics": ["технологии"],
    },
]


def authorize_with_interests(client, interests):
    register(client)
    save_profile(client, interests=interests)


def test_interest_keywords_do_not_match_inside_other_words():
    ranked = rank_news(
        [
            {
                "title": "В США приняли жесткий закон об экспорте чипов",
                "summary": "Китай и Европа возмущены",
                "source": "BBC News Русская служба",
                "url": "https://www.bbc.com/russian/chips",
                "published_at": "2026-12-22T08:00:00",
                "topics": ["мир"],
            }
        ],
        interests=["спорт"],
        interest_weights={"спорт": 1.0},
        source_weights={},
        feedback={},
        today="2026-12-22",
    )
    assert ranked[0]["matched_interests"] == []
    assert any("прямого совпадения" in reason for reason in ranked[0]["reasons"])


def test_ranking_prefers_matching_interests_and_explains_reasons():
    ranked = rank_news(
        SAMPLE_NEWS,
        interests=["космос"],
        interest_weights={"космос": 1.0},
        source_weights={},
        feedback={},
        today="2026-12-22",
    )
    assert ranked[0]["url"] == "https://nplus1.ru/news/space-1"
    assert any("космос" in reason for reason in ranked[0]["reasons"])
    assert ranked[0]["score"] > ranked[1]["score"]


def test_feedback_reason_names_the_marked_article():
    ranked = rank_news(
        SAMPLE_NEWS,
        interests=["технологии"],
        interest_weights={"технологии": 1.0},
        source_weights={},
        feedback={"https://habr.com/ru/articles/1/": "interesting"},
        today="2026-12-22",
    )
    habr = next(item for item in ranked if item["url"] == "https://habr.com/ru/articles/1/")
    assert "вы отмечали этот материал как интересный" in habr["reasons"]
    assert all("похожие материалы" not in reason for reason in habr["reasons"])


def test_news_feed_uses_profile_interests(client, monkeypatch):
    authorize_with_interests(client, ["спорт"])
    monkeypatch.setattr("app.api.news.load_news_items", lambda: SAMPLE_NEWS)

    response = client.get("/api/news", params={"today": "2026-12-22"})
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["items"][0]["source"] == "Чемпионат"
    assert body["items"][0]["reasons"]
    assert body["influences"]["interests"] == ["спорт"]


def test_changing_interests_reorders_news(client, monkeypatch):
    authorize_with_interests(client, ["спорт"])
    monkeypatch.setattr("app.api.news.load_news_items", lambda: SAMPLE_NEWS)
    first = client.get("/api/news", params={"today": "2026-12-22"}).json()["items"][0]["url"]

    save_profile(client, interests=["технологии"])
    second = client.get("/api/news", params={"today": "2026-12-22"}).json()
    assert first != second["items"][0]["url"]
    assert second["items"][0]["source"] == "Хабр"
    assert second["influences"]["interests"] == ["технологии"]


def test_feedback_changes_ranking_and_can_be_reset(client, monkeypatch):
    authorize_with_interests(client, ["наука"])
    monkeypatch.setattr("app.api.news.load_news_items", lambda: SAMPLE_NEWS)

    before = client.get("/api/news", params={"today": "2026-12-22"}).json()
    space_url = "https://nplus1.ru/news/space-1"
    habr_url = "https://habr.com/ru/articles/1/"

    interesting = client.post(
        "/api/news/feedback",
        json={"item_key": habr_url, "signal": "interesting"},
    )
    not_interesting = client.post(
        "/api/news/feedback",
        json={"item_key": space_url, "signal": "not_interesting"},
    )
    assert interesting.status_code == 200
    assert not_interesting.status_code == 200

    after = client.get("/api/news", params={"today": "2026-12-22"}).json()
    urls_after = [item["url"] for item in after["items"]]
    assert urls_after.index(habr_url) < urls_after.index(space_url)

    adaptation = client.get("/api/adaptation")
    assert adaptation.status_code == 200
    assert adaptation.json()["feedback_count"] == 2
    assert adaptation.json()["interest_weights"]
    assert adaptation.json()["source_weights"].get("Хабр", 0) == 0.2
    assert adaptation.json()["source_weights"].get("N+1", 0) == 0.0
    assert any("0.0–3.0" in rule for rule in adaptation.json()["rules"])
    assert all("диапазоном 0.2–3.0" != rule for rule in adaptation.json()["rules"])

    reset = client.post("/api/adaptation/reset")
    assert reset.status_code == 200
    restored = client.get("/api/adaptation").json()
    assert restored["feedback_count"] == 0
    assert restored["interest_weights"]["наука"] == 1.0

    profile = client.get("/api/profile", params={"today": "2026-12-22"}).json()
    assert profile["interests"] == ["наука"]
    assert before["items"][0]["url"]


def test_news_rejects_invalid_today(client, monkeypatch):
    authorize_with_interests(client, ["спорт"])
    monkeypatch.setattr("app.api.news.load_news_items", lambda: SAMPLE_NEWS)

    response = client.get("/api/news", params={"today": "not-a-date"})
    assert response.status_code == 422
    assert "дат" in response.json()["detail"].lower()


def test_news_source_unavailable_returns_error(client, monkeypatch):
    authorize_with_interests(client, ["мир"])

    def boom():
        raise RuntimeError("rss down")

    monkeypatch.setattr("app.api.news.load_news_items", boom)
    response = client.get("/api/news", params={"today": "2026-12-22"})
    assert response.status_code == 503
    assert "недоступ" in response.json()["detail"].lower()


def test_empty_interests_still_return_news_by_freshness(client, monkeypatch):
    register(client)
    save_profile(client, interests=[])
    monkeypatch.setattr("app.api.news.load_news_items", lambda: SAMPLE_NEWS)
    response = client.get("/api/news", params={"today": "2026-12-22"})
    assert response.status_code == 200
    items = response.json()["items"]
    assert items[0]["published_at"] >= items[-1]["published_at"]
    assert response.json()["influences"]["interests"] == []


def test_user_feedback_is_isolated(client, monkeypatch):
    monkeypatch.setattr("app.api.news.load_news_items", lambda: SAMPLE_NEWS)
    authorize_with_interests(client, ["спорт"])
    client.post(
        "/api/news/feedback",
        json={"item_key": "https://www.championat.com/football/1", "signal": "interesting"},
    )
    client.post("/api/auth/logout")

    register(client, email="b@example.com", display_name="B")
    save_profile(client, display_name="B", interests=["спорт"])
    adaptation = client.get("/api/adaptation").json()
    assert adaptation["feedback_count"] == 0
