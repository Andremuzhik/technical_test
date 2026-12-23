import re
from datetime import datetime

KEYWORDS = {
    "наука": ["наука", "ученые", "учёные", "исследование", "лаборатор"],
    "технологии": ["технолог", "программ", "приложение", "гаджет", "нейросет", "разработ"],
    "спорт": ["спорт", "футбол", "матч", "дерби", "чемпион", "хокке"],
    "космос": ["космос", "астроном", "nasa", "орбит", "планет", "ракет", "starship"],
    "культура": ["культур", "кино", "театр", "музык", "выставк"],
    "мир": ["международ", "дипломат", "геополит"],
    "экономика": ["экономик", "инфляц", "валют"],
    "здоровье": ["здоров", "медицин", "клиник"],
}

WEIGHT_MIN = 0.2
WEIGHT_MAX = 3.0
WEIGHT_STEP = 0.2


def clamp_weight(value: float) -> float:
    return max(WEIGHT_MIN, min(WEIGHT_MAX, round(value, 2)))


def clamp_source_weight(value: float) -> float:
    return max(0.0, min(WEIGHT_MAX, round(value, 2)))


def _keyword_matches(haystack: str, keyword: str) -> bool:
    return re.search(rf"(?<!\w){re.escape(keyword)}", haystack) is not None


def matched_interests(item: dict, interests: list[str]) -> list[str]:
    haystack = f"{item.get('title', '')} {item.get('summary', '')}".lower()
    topics = {topic.lower() for topic in item.get("topics", [])}
    matched = []
    for interest in interests:
        keywords = KEYWORDS.get(interest, [interest])
        if interest in topics or any(_keyword_matches(haystack, keyword) for keyword in keywords):
            matched.append(interest)
    return matched


def recency_score(published_at: str, today: str) -> tuple[float, str]:
    published_day = published_at[:10]
    if published_day >= today:
        return 1.0, "свежая публикация"
    if published_day == _shift_day(today, -1):
        return 0.6, "вчерашняя публикация"
    return 0.3, "более ранняя публикация"


def _shift_day(today: str, delta: int) -> str:
    current = datetime.strptime(today, "%Y-%m-%d")
    shifted = current.fromordinal(current.toordinal() + delta)
    return shifted.strftime("%Y-%m-%d")


def rank_news(
    items: list[dict],
    interests: list[str],
    interest_weights: dict[str, float],
    source_weights: dict[str, float],
    feedback: dict[str, str],
    today: str,
) -> list[dict]:
    ranked = []
    for item in items:
        score, recency_reason = recency_score(item.get("published_at", ""), today)
        reasons = [recency_reason]
        matches = matched_interests(item, interests)
        for interest in matches:
            weight = interest_weights.get(interest, 1.0)
            score += 1.5 * weight
            reasons.append(f"совпало с интересом «{interest}» (вес {weight:.1f})")
        source = item.get("source", "")
        source_weight = source_weights.get(source, 0.0)
        if source_weight:
            score += source_weight
            reasons.append(f"источник «{source}» (вес {source_weight:.1f})")
        signal = feedback.get(item["url"])
        if signal == "interesting":
            score += 0.8
            reasons.append("вы отмечали этот материал как интересный")
        elif signal == "not_interesting":
            score -= 1.5
            reasons.append("вы отмечали этот материал как неинтересный")
        if not matches and interests:
            reasons.append("прямого совпадения с интересами нет")
        if not interests:
            reasons.append("интересы не заданы, порядок опирается на свежесть")
        ranked.append(
            {
                **item,
                "score": round(score, 3),
                "reasons": reasons,
                "matched_interests": matches,
                "feedback": signal,
            }
        )
    ranked.sort(key=lambda row: (row["score"], row.get("published_at", "")), reverse=True)
    return ranked
