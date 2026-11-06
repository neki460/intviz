"""Учебный RSA на малых простых числах: генерация ключей и посимвольное шифрование."""

import math

from apps.core.errors import ApiError

MIN_PRIME = 11
MAX_PRIME = 997
OFFERED_PRIMES_LIMIT = 199
EXPONENT_CANDIDATES = (3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47)
DEFAULT_EXPONENT = 17


def is_prime(value: int) -> bool:
    if value < 2:
        return False
    divisor = 2
    while divisor * divisor <= value:
        if value % divisor == 0:
            return False
        divisor += 1
    return True


OFFERED_PRIMES = [value for value in range(MIN_PRIME, OFFERED_PRIMES_LIMIT + 1) if is_prime(value)]


def valid_exponents(phi: int) -> list[int]:
    return [value for value in EXPONENT_CANDIDATES if value < phi and math.gcd(value, phi) == 1]


def inverse_with_steps(e: int, phi: int) -> tuple[int, list[dict]]:
    """Расширенный алгоритм Евклида для пары (phi, e): шаги деления и обратный к e по модулю phi."""
    r0, r1 = phi, e
    t0, t1 = 0, 1
    steps = []
    while r1:
        quotient, remainder = divmod(r0, r1)
        steps.append({"dividend": r0, "quotient": quotient, "divisor": r1, "remainder": remainder})
        r0, r1 = r1, remainder
        t0, t1 = t1, t0 - quotient * t1
    return t0 % phi, steps


def brute_force_attempts(n: int) -> int:
    """Число пробных делений при поиске наименьшего делителя n перебором."""
    attempts = 0
    divisor = 2
    while divisor * divisor <= n:
        attempts += 1
        if n % divisor == 0:
            break
        divisor += 1
    return attempts


def check_prime(value: int, name: str) -> None:
    if not MIN_PRIME <= value <= MAX_PRIME or not is_prime(value):
        raise ApiError(
            f"{name} должно быть простым числом от {MIN_PRIME} до {MAX_PRIME}.",
            code="rsa_not_prime",
        )


def generate(p: int, q: int, e: int | None, message: str) -> dict:
    check_prime(p, "p")
    check_prime(q, "q")
    if p == q:
        raise ApiError(
            "p и q должны различаться: иначе n легко разложить.", code="rsa_equal_primes"
        )
    n = p * q
    phi = (p - 1) * (q - 1)
    exponents = valid_exponents(phi)
    if e is None:
        e = DEFAULT_EXPONENT if DEFAULT_EXPONENT in exponents else exponents[0]
    elif not 1 < e < phi or math.gcd(e, phi) != 1:
        raise ApiError(
            f"e должно быть взаимно простым с φ(n) = {phi} и меньше его.",
            code="rsa_exponent",
            details={"exponents": exponents},
        )
    d, steps = inverse_with_steps(e, phi)

    rows = []
    for character in message:
        code = ord(character)
        if code >= n:
            rows.append({"char": character, "code": code, "too_large": True})
            continue
        cipher = pow(code, e, n)
        decrypted = pow(cipher, d, n)
        rows.append(
            {
                "char": character,
                "code": code,
                "too_large": False,
                "cipher": cipher,
                "decrypted": decrypted,
                "result": chr(decrypted),
            }
        )

    return {
        "p": p,
        "q": q,
        "n": n,
        "phi": phi,
        "e": e,
        "d": d,
        "check": e * d % phi,
        "exponents": exponents,
        "euclid": steps,
        "rows": rows,
        "too_large": any(row["too_large"] for row in rows),
        "brute_force": brute_force_attempts(n),
    }
