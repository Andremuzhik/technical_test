from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.dates import parse_iso_date
from app.deps import get_current_user, get_db
from app.models import AdaptationWeight, Interest, NewsFeedback, User
from app.services.news import load_news_items
from app.services.ranking import WEIGHT_STEP, clamp_source_weight, clamp_weight, matched_interests, rank_news

router = APIRouter(tags=["news"])


class FeedbackIn(BaseModel):
    item_key: str
    signal: str


def _user_interests(db: Session, user_id: int) -> list[str]:
    return [row.name for row in db.query(Interest).filter(Interest.user_id == user_id).order_by(Interest.id)]


def _weights(db: Session, user_id: int, kind: str) -> dict[str, float]:
    rows = db.query(AdaptationWeight).filter(
        AdaptationWeight.user_id == user_id, AdaptationWeight.kind == kind
    )
    return {row.name: row.weight for row in rows}


def _ensure_interest_weights(db: Session, user_id: int, interests: list[str]) -> dict[str, float]:
    current = _weights(db, user_id, "interest")
    changed = False
    for interest in interests:
        if interest not in current:
            db.add(AdaptationWeight(user_id=user_id, kind="interest", name=interest, weight=1.0))
            current[interest] = 1.0
            changed = True
    if changed:
        db.commit()
    return {name: current.get(name, 1.0) for name in interests}


def _set_weight(db: Session, user_id: int, kind: str, name: str, value: float) -> None:
    row = (
        db.query(AdaptationWeight)
        .filter(
            AdaptationWeight.user_id == user_id,
            AdaptationWeight.kind == kind,
            AdaptationWeight.name == name,
        )
        .one_or_none()
    )
    if row is None:
        db.add(AdaptationWeight(user_id=user_id, kind=kind, name=name, weight=value))
    else:
        row.weight = value


@router.get("/api/news")
def get_news(
    today: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        parse_iso_date(today)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    try:
        items = load_news_items()
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Источник новостей недоступен") from exc

    interests = _user_interests(db, user.id)
    interest_weights = _ensure_interest_weights(db, user.id, interests)
    source_weights = _weights(db, user.id, "source")
    feedback_rows = db.query(NewsFeedback).filter(NewsFeedback.user_id == user.id).all()
    feedback = {row.item_key: row.signal for row in feedback_rows}
    ranked = rank_news(items, interests, interest_weights, source_weights, feedback, today)
    return {
        "status": "ok",
        "items": ranked[:20],
        "influences": {
            "interests": interests,
            "interest_weights": interest_weights,
            "source_weights": source_weights,
            "feedback_count": len(feedback_rows),
        },
    }


@router.post("/api/news/feedback")
def save_feedback(
    payload: FeedbackIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if payload.signal not in {"interesting", "not_interesting"}:
        raise HTTPException(status_code=422, detail="Неизвестный сигнал")

    try:
        items = load_news_items()
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Источник новостей недоступен") from exc

    item = next((row for row in items if row["url"] == payload.item_key), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Новость не найдена")

    interests = _user_interests(db, user.id)
    matches = matched_interests(item, interests)
    existing = (
        db.query(NewsFeedback)
        .filter(NewsFeedback.user_id == user.id, NewsFeedback.item_key == payload.item_key)
        .one_or_none()
    )
    if existing and existing.signal == payload.signal:
        return {"ok": True, "duplicate": True}

    direction = 1 if payload.signal == "interesting" else -1
    interest_weights = _ensure_interest_weights(db, user.id, interests)
    source_weights = _weights(db, user.id, "source")

    if existing:
        reverse = -1 if existing.signal == "interesting" else 1
        for interest in (existing.matched_interests.split(",") if existing.matched_interests else []):
            if interest:
                current = interest_weights.get(interest, 1.0)
                interest_weights[interest] = clamp_weight(current + reverse * WEIGHT_STEP)
                _set_weight(db, user.id, "interest", interest, interest_weights[interest])
        source_weights[existing.source] = clamp_source_weight(source_weights.get(existing.source, 0.0) + reverse * WEIGHT_STEP)
        _set_weight(db, user.id, "source", existing.source, source_weights[existing.source])
        existing.signal = payload.signal
        existing.matched_interests = ",".join(matches)
        existing.source = item["source"]
    else:
        db.add(
            NewsFeedback(
                user_id=user.id,
                item_key=payload.item_key,
                signal=payload.signal,
                source=item["source"],
                matched_interests=",".join(matches),
            )
        )

    for interest in matches:
        current = interest_weights.get(interest, 1.0)
        interest_weights[interest] = clamp_weight(current + direction * WEIGHT_STEP)
        _set_weight(db, user.id, "interest", interest, interest_weights[interest])
    source_weights[item["source"]] = clamp_source_weight(source_weights.get(item["source"], 0.0) + direction * WEIGHT_STEP)
    _set_weight(db, user.id, "source", item["source"], source_weights[item["source"]])
    db.commit()
    return {"ok": True, "duplicate": False}


@router.get("/api/adaptation")
def get_adaptation(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    interests = _user_interests(db, user.id)
    interest_weights = _ensure_interest_weights(db, user.id, interests)
    source_weights = _weights(db, user.id, "source")
    feedback_count = db.query(NewsFeedback).filter(NewsFeedback.user_id == user.id).count()
    return {
        "initial": {"interest_weight": 1.0, "source_weight": 0.0, "step": WEIGHT_STEP},
        "interest_weights": interest_weights,
        "source_weights": source_weights,
        "feedback_count": feedback_count,
        "rules": [
            "Интересно повышает вес совпавших интересов и источника на 0.2",
            "Не интересно понижает те же веса на 0.2",
            "Вес интереса ограничен диапазоном 0.2–3.0, вес источника — 0.0–3.0",
            "Сброс возвращает веса и очищает отзывы, профиль и интересы сохраняются",
        ],
    }


@router.post("/api/adaptation/reset")
def reset_adaptation(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.query(NewsFeedback).filter(NewsFeedback.user_id == user.id).delete()
    db.query(AdaptationWeight).filter(AdaptationWeight.user_id == user.id).delete()
    db.commit()
    interests = _user_interests(db, user.id)
    _ensure_interest_weights(db, user.id, interests)
    return {"ok": True}
