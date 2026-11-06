import pytest

from apps.core.errors import ApiError
from apps.gradient.services import PRESETS, PRESETS_BY_ID, descend


def run(expression=None, preset=None, start=(1.0, 1.0), rate=0.1, steps=100, bounds=None):
    return descend(expression, preset, list(start), rate, steps, bounds, 20)


@pytest.mark.parametrize("preset", PRESETS, ids=[preset["id"] for preset in PRESETS])
def test_every_preset_runs(preset):
    result = run(
        preset=preset["id"],
        start=preset["start"],
        rate=preset["learning_rate"],
        steps=preset["steps"],
    )
    assert result["iterations"] >= 1
    assert len(result["grid"]["z"]) == 20
    assert result["bounds"] == preset["bounds"]


def test_paraboloid_converges_to_origin():
    result = run("x^2 + y^2", start=(2, -1), rate=0.1, steps=500)
    assert result["status"] == "converged"
    assert result["final"]["x"] == pytest.approx(0, abs=1e-5)
    assert result["final"]["y"] == pytest.approx(0, abs=1e-5)


def test_single_step_matches_formula():
    result = run("x^2 + y^2", start=(2, -1), rate=0.1, steps=1)
    assert result["path"][1]["x"] == pytest.approx(2 - 0.1 * 4)
    assert result["path"][1]["y"] == pytest.approx(-1 - 0.1 * -2)


def test_function_value_decreases_with_small_step():
    values = [point["f"] for point in run("x^2 + 3y^2", start=(3, 2), rate=0.05)["path"]]
    assert all(later <= earlier for earlier, later in zip(values, values[1:], strict=False))


@pytest.mark.parametrize("rate", [1.1, 1.5, 2.0])
def test_large_step_diverges_on_paraboloid(rate):
    result = run("x^2 + y^2", start=(1, 1), rate=rate, steps=1000)
    assert result["status"] == "diverged"


def test_step_of_one_oscillates_without_converging():
    result = run("x^2", start=(1, 0), rate=1.0, steps=10)
    assert result["status"] == "max_steps"
    assert [point["x"] for point in result["path"][:3]] == [1.0, -1.0, 1.0]


def test_rosenbrock_preset_reaches_minimum():
    preset = PRESETS_BY_ID["rosenbrock"]
    result = run(preset="rosenbrock", start=preset["start"], rate=0.002, steps=1000)
    assert result["final"]["x"] == pytest.approx(1, abs=0.05)
    assert result["final"]["y"] == pytest.approx(1, abs=0.05)


def test_himmelblau_minimum_depends_on_start():
    first = run(preset="himmelblau", start=(0, 0), rate=0.01, steps=300)["final"]
    second = run(preset="himmelblau", start=(-4, 4), rate=0.01, steps=300)["final"]
    assert (round(first["x"]), round(first["y"])) == (3, 2)
    assert (round(second["x"]), round(second["y"])) != (3, 2)


def test_constant_function_converges_immediately():
    result = run("5", start=(1, 1))
    assert result["status"] == "converged"
    assert result["iterations"] == 0


def test_leaving_domain_is_reported():
    result = run("sqrt(x) + y^2", start=(0.01, 1), rate=1.0, steps=50)
    assert result["status"] in {"undefined", "diverged"}


def test_undefined_start_is_rejected():
    with pytest.raises(ApiError) as error:
        run("log(x)", start=(-1, 0))
    assert error.value.error_code == "undefined_start"


def test_unknown_preset_is_rejected():
    with pytest.raises(ApiError):
        run(preset="unknown")


def test_missing_function_is_rejected():
    with pytest.raises(ApiError):
        run()


def test_invalid_bounds_are_rejected():
    with pytest.raises(ApiError):
        run("x^2", bounds=[3, -3, -3, 3])


def test_custom_expression_overrides_preset():
    result = run("x^2 + y^2", preset="rosenbrock")
    assert result["expression"] == "x^2 + y^2"
    assert result["log_scale"] is False


def test_endpoint_presets(api):
    response = api.get("/api/gradient/presets/")
    assert response.status_code == 200
    assert [item["id"] for item in response.json()["presets"]] == [p["id"] for p in PRESETS]


def test_endpoint_descent(api):
    body = {"expression": "x^2 + y^2", "start": [1, 1], "learning_rate": 0.1, "steps": 5}
    response = api.post("/api/gradient/descent/", body, format="json")
    assert response.status_code == 200
    data = response.json()
    assert data["iterations"] == 5
    assert data["gradient_latex"] == ["2 x", "2 y"]
    assert len(data["grid"]["x"]) == 60


@pytest.mark.parametrize(
    "body",
    [
        {"expression": "x^2", "start": [1], "learning_rate": 0.1},
        {"expression": "x^2", "start": [1, 1], "learning_rate": 0},
        {"expression": "x^2", "start": [1, 1], "learning_rate": 0.1, "steps": 5000},
        {"expression": "x^2", "start": [1, 1], "learning_rate": 0.1, "grid_size": 1000},
    ],
)
def test_endpoint_rejects_invalid_parameters(api, body):
    response = api.post("/api/gradient/descent/", body, format="json")
    assert response.status_code == 400


def test_endpoint_rejects_malicious_formula(api):
    body = {"expression": "__import__('os')", "start": [1, 1], "learning_rate": 0.1}
    response = api.post("/api/gradient/descent/", body, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "formula_characters"
