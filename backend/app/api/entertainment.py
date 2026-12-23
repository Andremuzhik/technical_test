from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.dates import parse_iso_date
from app.deps import get_current_user, get_db
from app.models import DiceRoll, Profile, TarotDraw, User
from app.services.entertainment import (
    CARDS_BY_ID,
    DISCLAIMER,
    affirmation_for,
    draw_tarot_card,
    horoscope_for,
    roll_dice,
)
from app.services.profile import zodiac_sign

router = APIRouter(prefix="/api/entertainment", tags=["entertainment"])


class DayActionIn(BaseModel):
    date: str
    today: str


def _require_day(date_value: str, today_value: str):
    try:
        day = parse_iso_date(date_value)
        today = parse_iso_date(today_value)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return day, today


def _profile_sign(db: Session, user: User) -> str:
    profile = db.get(Profile, user.id)
    if profile is None or not profile.birth_date:
        raise HTTPException(status_code=409, detail="Сначала укажите дату рождения в профиле")
    return zodiac_sign(parse_iso_date(profile.birth_date))


@router.get("")
def get_entertainment(
    date: str,
    today: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_day(date, today)
    sign = _profile_sign(db, user)
    tarot_row = (
        db.query(TarotDraw).filter(TarotDraw.user_id == user.id, TarotDraw.date == date).one_or_none()
    )
    dice_row = (
        db.query(DiceRoll).filter(DiceRoll.user_id == user.id, DiceRoll.date == date).one_or_none()
    )
    return {
        "date": date,
        "zodiac": sign,
        "horoscope": horoscope_for(sign, date),
        "affirmation": affirmation_for(user.id, date),
        "disclaimer": DISCLAIMER,
        "tarot": CARDS_BY_ID[tarot_row.card_id] if tarot_row else None,
        "dice": dice_row.value if dice_row else None,
        "rules": {
            "tarot": "Одна карта на выбранный день. Повтор показывает ту же карту.",
            "dice": "Кубик можно бросать снова. Сохраняется последний результат выбранного дня.",
        },
    }


@router.post("/tarot")
def draw_tarot(
    payload: DayActionIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_day(payload.date, payload.today)
    _profile_sign(db, user)
    existing = (
        db.query(TarotDraw)
        .filter(TarotDraw.user_id == user.id, TarotDraw.date == payload.date)
        .one_or_none()
    )
    if existing:
        return {"card": CARDS_BY_ID[existing.card_id], "already_drawn": True, "date": payload.date}

    card = draw_tarot_card()
    db.add(TarotDraw(user_id=user.id, date=payload.date, card_id=card["id"]))
    db.commit()
    return {"card": card, "already_drawn": False, "date": payload.date}


@router.post("/dice")
def throw_dice(
    payload: DayActionIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _require_day(payload.date, payload.today)
    _profile_sign(db, user)
    value = roll_dice()
    existing = (
        db.query(DiceRoll)
        .filter(DiceRoll.user_id == user.id, DiceRoll.date == payload.date)
        .one_or_none()
    )
    if existing:
        existing.value = value
    else:
        db.add(DiceRoll(user_id=user.id, date=payload.date, value=value))
    db.commit()
    return {"value": value, "date": payload.date}
