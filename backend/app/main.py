from pathlib import Path

from fastapi import FastAPI

from app.api import auth, entertainment, habits, news, profile
from app.db import Base, ensure_profile_avatar_column, make_engine, make_session_factory
from app import models  # noqa: F401


DEFAULT_DB = Path(__file__).resolve().parent.parent / "calendar.db"


def create_app(database_url: str | None = None) -> FastAPI:
    url = database_url or f"sqlite:///{DEFAULT_DB}"
    engine = make_engine(url)
    Base.metadata.create_all(engine)
    ensure_profile_avatar_column(engine)

    app = FastAPI(title="Личный календарь и новости")
    app.state.SessionLocal = make_session_factory(engine)
    app.include_router(auth.router)
    app.include_router(habits.router)
    app.include_router(profile.router)
    app.include_router(news.router)
    app.include_router(entertainment.router)

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
