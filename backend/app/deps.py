from fastapi import Cookie, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.models import User, UserSession

SESSION_COOKIE = "session"


def get_db(request: Request):
    session_factory = request.app.state.SessionLocal
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    db: Session = Depends(get_db),
    session: str | None = Cookie(default=None, alias=SESSION_COOKIE),
) -> User:
    if not session:
        raise HTTPException(status_code=401, detail="Нужно войти в аккаунт")
    row = db.query(UserSession).filter(UserSession.token == session).one_or_none()
    if row is None:
        raise HTTPException(status_code=401, detail="Сессия недействительна")
    user = db.get(User, row.user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Сессия недействительна")
    return user
