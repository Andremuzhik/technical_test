from datetime import date

from app.dates import parse_iso_date

MIN_BIRTH_DATE = date(1900, 1, 1)

ZODIAC_BOUNDARIES = [
    ((1, 20), "Водолей"),
    ((2, 19), "Рыбы"),
    ((3, 21), "Овен"),
    ((4, 20), "Телец"),
    ((5, 21), "Близнецы"),
    ((6, 21), "Рак"),
    ((7, 23), "Лев"),
    ((8, 23), "Дева"),
    ((9, 23), "Весы"),
    ((10, 23), "Скорпион"),
    ((11, 22), "Стрелец"),
    ((12, 22), "Козерог"),
]


def zodiac_sign(birth: date) -> str:
    month_day = (birth.month, birth.day)
    sign = "Козерог"
    for boundary, name in ZODIAC_BOUNDARIES:
        if month_day >= boundary:
            sign = name
    return sign


def _birthday_in_year(birth: date, year: int) -> date:
    if birth.month == 2 and birth.day == 29:
        try:
            return date(year, 2, 29)
        except ValueError:
            return date(year, 2, 28)
    return date(year, birth.month, birth.day)


def calculate_age(birth: date, today: date) -> int:
    years = today.year - birth.year
    if today < _birthday_in_year(birth, today.year):
        years -= 1
    return years


def validate_birth_date(value: str, today_value: str) -> date:
    if not value:
        raise ValueError("Укажите дату рождения")
    birth = parse_iso_date(value)
    today = parse_iso_date(today_value)
    if birth > today:
        raise ValueError("Дата рождения не может быть в будущем")
    if birth < MIN_BIRTH_DATE:
        raise ValueError("Дата рождения слишком ранняя")
    return birth
