import math

import pytest

from apps.core.errors import ApiError
from apps.rsa.services import (
    OFFERED_PRIMES,
    brute_force_attempts,
    generate,
    inverse_with_steps,
    is_prime,
    valid_exponents,
)


@pytest.mark.parametrize("value", [2, 3, 11, 61, 97, 997])
def test_primes_are_detected(value):
    assert is_prime(value)


@pytest.mark.parametrize("value", [0, 1, 4, 9, 91, 561, 999])
def test_composites_are_rejected(value):
    assert not is_prime(value)


def test_offered_primes_are_prime_and_sorted():
    assert OFFERED_PRIMES[0] == 11
    assert all(is_prime(value) for value in OFFERED_PRIMES)
    assert OFFERED_PRIMES == sorted(OFFERED_PRIMES)


def test_valid_exponents_are_coprime_with_phi():
    phi = 3120
    exponents = valid_exponents(phi)
    assert exponents
    assert all(math.gcd(value, phi) == 1 for value in exponents)
    assert 5 not in exponents


@pytest.mark.parametrize(("e", "phi"), [(17, 3120), (7, 40), (3, 220), (47, 9792)])
def test_inverse_is_modular_inverse(e, phi):
    d, _ = inverse_with_steps(e, phi)
    assert e * d % phi == 1
    assert d == pow(e, -1, phi)


def test_euclid_steps_are_consistent():
    _, steps = inverse_with_steps(17, 3120)
    for step in steps:
        assert step["dividend"] == step["quotient"] * step["divisor"] + step["remainder"]
    assert steps[0]["dividend"] == 3120
    assert steps[-1]["remainder"] == 0


def test_textbook_example():
    result = generate(61, 53, 17, "")
    assert (result["n"], result["phi"], result["d"], result["check"]) == (3233, 3120, 2753, 1)


@pytest.mark.parametrize("message", ["МИРЭА", "Hello, RSA!", "ИнтВиз 2026"])
def test_round_trip(message):
    rows = generate(61, 53, 17, message)["rows"]
    assert "".join(row["result"] for row in rows) == message


def test_ciphertext_uses_public_key():
    row = generate(61, 53, 17, "A")["rows"][0]
    assert row["cipher"] == pow(65, 17, 3233)


def test_large_codes_are_flagged():
    result = generate(11, 13, 7, "AЯ")
    assert result["too_large"] is True
    assert result["rows"][0]["too_large"] is False
    assert result["rows"][1] == {"char": "Я", "code": 1071, "too_large": True}


def test_default_exponent_is_seventeen():
    assert generate(61, 53, None, "")["e"] == 17


def test_default_exponent_falls_back_when_seventeen_is_invalid():
    result = generate(103, 11, None, "")
    assert result["phi"] % 17 == 0
    assert result["e"] == result["exponents"][0]


def test_brute_force_counts_trial_divisions():
    assert brute_force_attempts(61 * 53) == 52
    assert brute_force_attempts(11 * 13) == 10


def test_equal_primes_are_rejected():
    with pytest.raises(ApiError) as error:
        generate(61, 61, 17, "")
    assert error.value.error_code == "rsa_equal_primes"


def test_composite_is_rejected():
    with pytest.raises(ApiError) as error:
        generate(91, 53, 17, "")
    assert error.value.error_code == "rsa_not_prime"


def test_exponent_not_coprime_is_rejected_with_choices():
    with pytest.raises(ApiError) as error:
        generate(61, 53, 5, "")
    assert error.value.error_code == "rsa_exponent"
    assert 17 in error.value.details["exponents"]


def test_primes_endpoint(api):
    body = api.get("/api/rsa/primes/").json()
    assert 61 in body["primes"]
    assert body["default"]["message"] == "МИРЭА"


def test_keys_endpoint(api):
    response = api.post(
        "/api/rsa/keys/", {"p": 61, "q": 53, "e": 17, "message": "МИРЭА"}, format="json"
    )
    assert response.status_code == 200
    body = response.json()
    assert body["d"] == 2753
    assert "".join(row["result"] for row in body["rows"]) == "МИРЭА"


def test_keys_endpoint_keeps_spaces(api):
    response = api.post("/api/rsa/keys/", {"message": " a "}, format="json")
    assert [row["char"] for row in response.json()["rows"]] == [" ", "a", " "]


def test_keys_endpoint_reports_bad_exponent(api):
    response = api.post("/api/rsa/keys/", {"p": 61, "q": 53, "e": 5}, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "rsa_exponent"


@pytest.mark.parametrize(
    "body", [{"p": 7}, {"q": 1009}, {"message": "x" * 17}, {"e": 1}, {"p": "abc"}]
)
def test_keys_endpoint_rejects_invalid_input(api, body):
    response = api.post("/api/rsa/keys/", body, format="json")
    assert response.status_code == 400
