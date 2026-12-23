from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

import feedparser
import httpx

FEEDS = [
    {"url": "https://lenta.ru/rss/news", "source": "Lenta.ru", "topics": ["мир"]},
    {"url": "https://lenta.ru/rss/news/science", "source": "Lenta.ru / Наука", "topics": ["наука"]},
    {"url": "https://habr.com/ru/rss/articles/?fl=ru", "source": "Хабр", "topics": ["технологии"]},
    {
        "url": "https://habr.com/ru/rss/hubs/popular_science/articles/?fl=ru",
        "source": "Хабр / Наука",
        "topics": ["наука"],
    },
    {"url": "https://nplus1.ru/rss", "source": "N+1", "topics": ["наука"]},
    {"url": "https://www.championat.com/rss/news/", "source": "Чемпионат", "topics": ["спорт"]},
    {"url": "https://www.nasa.gov/news-release/feed/", "source": "NASA", "topics": ["космос"]},
    {"url": "https://feeds.bbci.co.uk/russian/rss.xml", "source": "BBC News Русская служба", "topics": ["мир"]},
]

CACHE_TTL = timedelta(minutes=10)
_cache: dict = {"expires_at": None, "items": []}


def _published_at(entry) -> str:
    for key in ("published", "updated"):
        raw = entry.get(key)
        if not raw:
            continue
        try:
            parsed = parsedate_to_datetime(raw)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc).replace(tzinfo=None).isoformat(timespec="seconds")
        except (TypeError, ValueError, OverflowError):
            continue
    return datetime.utcnow().isoformat(timespec="seconds")


def fetch_feed(feed: dict) -> list[dict]:
    response = httpx.get(feed["url"], timeout=8.0, follow_redirects=True, headers={"User-Agent": "personal-calendar/1.0"})
    response.raise_for_status()
    parsed = feedparser.parse(response.text)
    items = []
    for entry in parsed.entries[:12]:
        url = entry.get("link")
        title = (entry.get("title") or "").strip()
        if not url or not title:
            continue
        summary = (entry.get("summary") or entry.get("description") or "").strip()
        items.append(
            {
                "title": title,
                "summary": summary,
                "source": feed["source"],
                "url": url,
                "published_at": _published_at(entry),
                "topics": list(feed["topics"]),
            }
        )
    return items


def load_news_items() -> list[dict]:
    now = datetime.utcnow()
    if _cache["expires_at"] and _cache["expires_at"] > now and _cache["items"]:
        return _cache["items"]

    collected: list[dict] = []
    errors = 0
    with ThreadPoolExecutor(max_workers=len(FEEDS)) as pool:
        futures = {pool.submit(fetch_feed, feed): feed for feed in FEEDS}
        for future in as_completed(futures):
            try:
                collected.extend(future.result())
            except Exception:
                errors += 1

    unique = {}
    for item in collected:
        unique[item["url"]] = item
    items = list(unique.values())
    if not items:
        raise RuntimeError(f"news sources unavailable: {errors}")

    _cache["items"] = items
    _cache["expires_at"] = now + CACHE_TTL
    return items
