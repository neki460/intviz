"""Время работы алгоритмов разной сложности при 10⁹ операций в секунду."""

import math

OPS = 1e9
FUNCTIONS = {
    "log n": lambda n: math.log2(n),
    "n": lambda n: n,
    "n log n": lambda n: n * math.log2(n),
    "n²": lambda n: n**2,
    "2ⁿ": lambda n: 2.0**n if n < 1024 else math.inf,
}


def human(seconds: float) -> str:
    if seconds > 4.35e17:  # возраст Вселенной в секундах
        return "дольше возраста Вселенной"
    for size, unit in (
        (3.156e7, "лет"),
        (86400, "сут"),
        (3600, "ч"),
        (60, "мин"),
        (1, "с"),
    ):
        if seconds >= size:
            return f"{seconds / size:.1f} {unit}"
    return f"{seconds * 1e6:.3f} мкс"


for n in (10, 1_000, 1_000_000):
    row = ", ".join(f"{name}: {human(f(n) / OPS)}" for name, f in FUNCTIONS.items())
    print(f"n = {n:>9,}: {row}")
