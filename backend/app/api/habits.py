from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.dates import parse_iso_date
from app.deps import get_current_user, get_db
from app.models import Habit, HabitCompletion, User

router = APIRouter(prefix="/api/habits", tags=["habits"])


class HabitIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)


class CompletionIn(BaseModel):
    date: str
    today: str
    done: bool


def _owned_habit(db: Session, user: User, habit_id: int) -> Habit:
    habit = db.query(Habit).filter(Habit.id == habit_id, Habit.user_id == user.id).one_or_none()
    if habit is None:
        raise HTTPException(status_code=404, detail="Привычка не найдена")
    return habit


def _parse_day(value: str, today: str, *, allow_future: bool = False):
    try:
        day = parse_iso_date(value)
        current = parse_iso_date(today)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not allow_future and day > current:
        raise HTTPException(status_code=422, detail="Нельзя отмечать будущий день")
    return day, current


@router.get("")
def list_habits(
    date: str,
    today: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _parse_day(date, today, allow_future=True)
    habits = db.query(Habit).filter(Habit.user_id == user.id).order_by(Habit.id).all()
    result = []
    for habit in habits:
        done = (
            db.query(HabitCompletion)
            .filter(HabitCompletion.habit_id == habit.id, HabitCompletion.date == date)
            .one_or_none()
            is not None
        )
        result.append({"id": habit.id, "title": habit.title, "done": done, "date": date})
    return result


@router.post("", status_code=201)
def create_habit(
    payload: HabitIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="Название привычки пустое")
    habit = Habit(user_id=user.id, title=title)
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return {"id": habit.id, "title": habit.title}


@router.post("/{habit_id}/completions")
def set_completion(
    habit_id: int,
    payload: CompletionIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    habit = _owned_habit(db, user, habit_id)
    _parse_day(payload.date, payload.today, allow_future=False)
    existing = (
        db.query(HabitCompletion)
        .filter(HabitCompletion.habit_id == habit.id, HabitCompletion.date == payload.date)
        .one_or_none()
    )
    if payload.done and existing is None:
        db.add(HabitCompletion(habit_id=habit.id, date=payload.date))
    if not payload.done and existing is not None:
        db.delete(existing)
    db.commit()
    return {"id": habit.id, "date": payload.date, "done": payload.done}


@router.get("/{habit_id}/history")
def habit_history(
    habit_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    habit = _owned_habit(db, user, habit_id)
    rows = (
        db.query(HabitCompletion)
        .filter(HabitCompletion.habit_id == habit.id)
        .order_by(HabitCompletion.date.desc())
        .all()
    )
    return {"id": habit.id, "title": habit.title, "dates": [row.date for row in rows]}


@router.delete("/{habit_id}")
def delete_habit(
    habit_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    habit = _owned_habit(db, user, habit_id)
    db.delete(habit)
    db.commit()
    return {"ok": True}
