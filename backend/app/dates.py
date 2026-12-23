from datetime import date, datetime


def parse_iso_date(value: str) -> date:
    try:
        parsed = datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValueError("Некорректная дата") from exc
    if parsed.isoformat() != value:
        raise ValueError("Некорректная дата")
    return parsed
