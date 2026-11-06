"""Симуляция A/B-теста конверсии и двухвыборочный z-тест для долей."""

import math

import numpy as np
from scipy.stats import norm

from apps.core.numeric import clean_array, clean_float

ALPHA = 0.05
POWER = 0.8
MAX_RATE = 0.99
Z_CRITICAL = float(norm.ppf(1 - ALPHA / 2))
Z_POWER = float(norm.ppf(POWER))


def z_statistics(conversions_a, conversions_b, users: int):
    """z-статистика и двусторонний p-value; работает и с массивами повторов."""
    conversions_a = np.asarray(conversions_a, dtype=float)
    conversions_b = np.asarray(conversions_b, dtype=float)
    pooled = (conversions_a + conversions_b) / (2 * users)
    standard_error = np.sqrt(pooled * (1 - pooled) * 2 / users)
    difference = (conversions_b - conversions_a) / users
    with np.errstate(divide="ignore", invalid="ignore"):
        z = np.where(standard_error > 0, difference / standard_error, 0.0)
    p_value = 2 * norm.sf(np.abs(z))
    return z, p_value


def required_users(rate_a: float, rate_b: float) -> int | None:
    """Пользователей в каждой группе для мощности 80% при уровне значимости 5%."""
    if rate_a == rate_b:
        return None
    variance = rate_a * (1 - rate_a) + rate_b * (1 - rate_b)
    return math.ceil((Z_CRITICAL + Z_POWER) ** 2 * variance / (rate_b - rate_a) ** 2)


def simulate(rate_a: float, effect: float, users: int, seed: int, repeats: int) -> dict:
    rate_b = min(MAX_RATE, rate_a * (1 + effect))
    rng = np.random.default_rng(seed)
    conversions = rng.binomial(users, [rate_a, rate_b], size=(repeats + 1, 2))
    z, p_value = z_statistics(conversions[:, 0], conversions[:, 1], users)
    significant = int(np.count_nonzero(p_value[1:] < ALPHA))
    observed_a, observed_b = (int(value) for value in conversions[0])
    return {
        "true": {
            "rate_a": clean_float(rate_a, 6),
            "rate_b": clean_float(rate_b, 6),
            "effect": clean_float(effect, 6),
        },
        "users": users,
        "experiment": {
            "conversions_a": observed_a,
            "conversions_b": observed_b,
            "rate_a": clean_float(observed_a / users, 6),
            "rate_b": clean_float(observed_b / users, 6),
            "difference": clean_float((observed_b - observed_a) / users, 6),
            "z": clean_float(z[0], 6),
            "p_value": clean_float(p_value[0], 6),
            "significant": bool(p_value[0] < ALPHA),
        },
        "repeats": {
            "count": repeats,
            "z": clean_array(z[1:], 4),
            "significant": significant,
            "share": clean_float(significant / repeats, 6),
        },
        "z_critical": clean_float(Z_CRITICAL, 6),
        "required_users": required_users(rate_a, rate_b),
    }
