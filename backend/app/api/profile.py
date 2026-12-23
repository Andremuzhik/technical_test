from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.dates import parse_iso_date
from app.deps import get_current_user, get_db
from app.models import Interest, Profile, User
from app.services.profile import calculate_age, validate_birth_date, zodiac_sign

router = APIRouter(prefix="/api/profile", tags=["profile"])

ALLOWED_INTERESTS = {
    "наука",
    "технологии",
    "спорт",
    "космос",
    "культура",
    "мир",
    "экономика",
    "здоровье",
}
ALLOWED_AVATARS = {"female", "male"}


class ProfileIn(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    birth_date: str
    interests: list[str]
    today: str

    @field_validator("display_name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Укажите имя")
        return name


class AvatarIn(BaseModel):
    avatar: str
    today: str


def serialize_profile(db: Session, user: User, today: str) -> dict:
    profile = db.get(Profile, user.id)
    interests = [
        row.name
        for row in db.query(Interest).filter(Interest.user_id == user.id).order_by(Interest.id).all()
    ]
    birth_date = profile.birth_date if profile else None
    age = None
    sign = None
    if birth_date:
        birth = parse_iso_date(birth_date)
        current = parse_iso_date(today)
        age = calculate_age(birth, current)
        sign = zodiac_sign(birth)
    return {
        "display_name": user.display_name,
        "birth_date": birth_date,
        "age": age,
        "zodiac": sign,
        "interests": interests,
        "avatar": profile.avatar if profile and profile.avatar in ALLOWED_AVATARS else "female",
    }


@router.get("")
def get_profile(
    today: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        parse_iso_date(today)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return serialize_profile(db, user, today)


@router.put("")
def update_profile(
    payload: ProfileIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        birth = validate_birth_date(payload.birth_date, payload.today)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    cleaned_interests = []
    for item in payload.interests:
        name = item.strip().lower()
        if name not in ALLOWED_INTERESTS:
            raise HTTPException(status_code=422, detail=f"Неизвестный интерес: {item}")
        if name not in cleaned_interests:
            cleaned_interests.append(name)

    user.display_name = payload.display_name.strip()
    profile = db.get(Profile, user.id)
    if profile is None:
        profile = Profile(user_id=user.id)
        db.add(profile)
    profile.birth_date = birth.isoformat()

    db.query(Interest).filter(Interest.user_id == user.id).delete()
    for name in cleaned_interests:
        db.add(Interest(user_id=user.id, name=name))
    db.commit()
    db.refresh(user)
    return serialize_profile(db, user, payload.today)


@router.patch("/avatar")
def update_avatar(
    payload: AvatarIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        parse_iso_date(payload.today)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if payload.avatar not in ALLOWED_AVATARS:
        raise HTTPException(status_code=422, detail="Неизвестный аватар")

    profile = db.get(Profile, user.id)
    if profile is None:
        profile = Profile(user_id=user.id, avatar=payload.avatar)
        db.add(profile)
    else:
        profile.avatar = payload.avatar
    db.commit()
    return serialize_profile(db, user, payload.today)
