import math

import pytest

from apps.abtest.services import Z_CRITICAL, required_users, simulate, z_statistics


def test_critical_value_is_196():
    assert Z_CRITICAL == pytest.approx(1.959964, abs=1e-6)


def test_z_statistic_matches_manual_formula():
    z, p_value = z_statistics(50, 70, 1000)
    pooled = 120 / 2000
    expected = (0.07 - 0.05) / math.sqrt(pooled * (1 - pooled) * 2 / 1000)
    assert float(z) == pytest.approx(expected)
    assert float(p_value) == pytest.approx(2 * (1 - 0.5 * (1 + math.erf(expected / math.sqrt(2)))))


def test_equal_conversions_give_zero_z():
    z, p_value = z_statistics(40, 40, 1000)
    assert float(z) == 0
    assert float(p_value) == pytest.approx(1.0)


def test_zero_conversions_do_not_divide_by_zero():
    z, p_value = z_statistics(0, 0, 1000)
    assert float(z) == 0
    assert float(p_value) == pytest.approx(1.0)


def test_z_is_antisymmetric():
    z_ab, p_ab = z_statistics(30, 60, 1000)
    z_ba, p_ba = z_statistics(60, 30, 1000)
    assert float(z_ab) == pytest.approx(-float(z_ba))
    assert float(p_ab) == pytest.approx(float(p_ba))


def test_z_statistics_work_with_arrays():
    z, p_value = z_statistics([10, 20], [20, 10], 500)
    assert z.shape == (2,)
    assert p_value.shape == (2,)


def test_required_users_matches_rule_of_thumb():
    rate_a, rate_b = 0.05, 0.055
    approx = 7.85 * (rate_a * (1 - rate_a) + rate_b * (1 - rate_b)) / (rate_b - rate_a) ** 2
    assert required_users(rate_a, rate_b) == pytest.approx(approx, rel=0.01)


def test_required_users_is_none_without_effect():
    assert required_users(0.05, 0.05) is None


def test_smaller_effect_needs_more_users():
    assert required_users(0.05, 0.051) > required_users(0.05, 0.06) > required_users(0.05, 0.08)


def test_simulation_is_deterministic():
    assert simulate(0.05, 0.1, 1000, 11, 50) == simulate(0.05, 0.1, 1000, 11, 50)


def test_new_seed_gives_new_experiment():
    first = simulate(0.05, 0.1, 1000, 11, 50)["experiment"]
    second = simulate(0.05, 0.1, 1000, 12, 50)["experiment"]
    assert first != second


def test_repeats_have_requested_length():
    result = simulate(0.05, 0.1, 1000, 1, 120)
    assert result["repeats"]["count"] == 120
    assert len(result["repeats"]["z"]) == 120


def test_conversions_stay_within_users():
    experiment = simulate(0.2, 0.5, 100, 3, 10)["experiment"]
    assert 0 <= experiment["conversions_a"] <= 100
    assert 0 <= experiment["conversions_b"] <= 100


def test_rate_b_follows_effect():
    assert simulate(0.05, -0.2, 1000, 1, 10)["true"]["rate_b"] == pytest.approx(0.04)


def test_rate_b_is_capped():
    assert simulate(0.2, 0.5, 1000, 1, 10)["true"]["rate_b"] <= 0.99


def test_null_effect_gives_about_five_percent_false_positives():
    share = simulate(0.05, 0.0, 10_000, 5, 1000)["repeats"]["share"]
    assert 0.02 <= share <= 0.09


def test_large_sample_detects_effect():
    assert simulate(0.05, 0.3, 50_000, 5, 300)["repeats"]["share"] > 0.95


def test_small_sample_has_low_power():
    assert simulate(0.05, 0.1, 500, 5, 300)["repeats"]["share"] < 0.3


def test_power_near_eighty_percent_at_required_size():
    users = required_users(0.05, 0.075)
    share = simulate(0.05, 0.5, users, 7, 1000)["repeats"]["share"]
    assert share == pytest.approx(0.8, abs=0.06)


def test_significance_flag_matches_p_value():
    experiment = simulate(0.05, 0.5, 20_000, 2, 10)["experiment"]
    assert experiment["significant"] == (experiment["p_value"] < 0.05)


def test_endpoint_returns_simulation(api):
    response = api.post("/api/abtest/simulate/", {"rate_a": 0.05, "effect": 0.1}, format="json")
    assert response.status_code == 200
    body = response.json()
    assert len(body["repeats"]["z"]) == 300
    assert body["required_users"] > 0


def test_endpoint_returns_null_required_users_without_effect(api):
    response = api.post("/api/abtest/simulate/", {"effect": 0}, format="json")
    assert response.json()["required_users"] is None


@pytest.mark.parametrize(
    "body",
    [
        {"rate_a": 0},
        {"rate_a": 0.5},
        {"effect": -0.5},
        {"effect": 1},
        {"users": 10},
        {"repeats": 5},
    ],
)
def test_endpoint_rejects_invalid_parameters(api, body):
    response = api.post("/api/abtest/simulate/", body, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "validation_error"
