import math

import numpy as np
import pytest

from apps.core.formulas import MAX_LENGTH, FormulaError, parse_formula

XY = ("x", "y")


def test_health(api):
    response = api.get("/api/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.parametrize(
    ("text", "point", "expected"),
    [
        ("x^2 + y^2", (3, 4), 25),
        ("2x + 3y", (1, 2), 8),
        ("x y", (3, 4), 12),
        ("sin(x) + cos(y)", (0, 0), 1),
        ("sin x", (math.pi / 2, 0), 1),
        ("exp(x)", (1, 0), math.e),
        ("e^x", (2, 0), math.e**2),
        ("ln(x) + log(y)", (math.e, 1), 1),
        ("sqrt(x^2 + y^2)", (3, 4), 5),
        ("abs(x - y)", (1, 4), 3),
        ("(x + 1)(y - 1)", (1, 3), 4),
        ("pi*x", (2, 0), 2 * math.pi),
        ("x^(1/2)", (9, 0), 3),
        ("1/x", (4, 0), 0.25),
        ("-x", (5, 0), -5),
        ("3.5", (0, 0), 3.5),
    ],
)
def test_valid_formulas_evaluate_correctly(text, point, expected):
    parsed = parse_formula(text, XY)
    assert parsed.function()(*point) == pytest.approx(expected)
    assert parsed.scalar_function()(*point) == pytest.approx(expected)


@pytest.mark.parametrize(
    ("text", "point", "expected"),
    [
        ("x^2 + y^2", (3, 4), (6, 8)),
        ("x*y", (2, 5), (5, 2)),
        ("(1 - x)^2 + 100*(y - x^2)^2", (1, 1), (0, 0)),
        ("sin(x) * cos(y)", (0, 0), (1, 0)),
        ("abs(x)", (-2, 0), (-1, 0)),
    ],
)
def test_symbolic_gradient(text, point, expected):
    parsed = parse_formula(text, XY)
    gradient = [function(*point) for function in parsed.scalar_gradient()]
    assert gradient == pytest.approx(expected)


@pytest.mark.parametrize(
    ("text", "code"),
    [
        ("", "formula_empty"),
        ("   ", "formula_empty"),
        ("x" * (MAX_LENGTH + 1), "formula_too_long"),
        ("__import__('os').system('ls')", "formula_characters"),
        ("x.__class__", "formula_characters"),
        ("open('/etc/passwd')", "formula_characters"),
        ("x; import os", "formula_characters"),
        ("lambda: 1", "formula_characters"),
        ("eval(x)", "formula_unknown_name"),
        ("exec", "formula_unknown_name"),
        ("globals", "formula_unknown_name"),
        ("Symbol", "formula_unknown_name"),
        ("xy", "formula_unknown_name"),
        ("z + 1", "formula_unknown_name"),
        ("x == y", "formula_characters"),
        ("x[0]", "formula_characters"),
        ("x +", "formula_syntax"),
        ("(x + 1", "formula_syntax"),
        ("x + 1)", "formula_syntax"),
        ("()", "formula_syntax"),
        ("1/0", "formula_undefined"),
        ("log(0)", "formula_undefined"),
        ("sqrt(-1)", "formula_undefined"),
        ("9^9^9", "formula_power"),
        ("x^(10^3)", "formula_power"),
        ("12345678901234", "formula_number"),
    ],
)
def test_invalid_and_malicious_formulas_are_rejected(text, code):
    with pytest.raises(FormulaError) as error:
        parse_formula(text, XY)
    assert error.value.error_code == code


def test_unknown_name_hint_suggests_multiplication():
    with pytest.raises(FormulaError) as error:
        parse_formula("2xy", XY)
    assert "x*y" in error.value.message


def test_variables_depend_on_module():
    assert parse_formula("n*log(n)", ("n",)).function()(8) == pytest.approx(8 * math.log(8))
    with pytest.raises(FormulaError):
        parse_formula("x + n", ("n",))


def test_vectorized_function_marks_values_outside_domain_as_nan():
    function = parse_formula("sqrt(x)", XY).function()
    values = function(np.array([4.0, -4.0]), np.array([0.0, 0.0]))
    assert values[0] == pytest.approx(2)
    assert math.isnan(values[1])


def test_constant_formula_broadcasts_over_grid():
    grid = np.zeros((3, 4))
    assert parse_formula("5", XY).function()(grid, grid).shape == (3, 4)


def test_parse_endpoint_returns_latex_and_gradient(api):
    response = api.post("/api/formulas/parse/", {"expression": "x^2 + sin(y)"}, format="json")
    assert response.status_code == 200
    body = response.json()
    assert body["latex"] == r"x^{2} + \sin{\left(y \right)}"
    assert body["gradient"] == {"x": "2 x", "y": r"\cos{\left(y \right)}"}


def test_parse_endpoint_returns_error_body(api):
    response = api.post("/api/formulas/parse/", {"expression": "import os"}, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "formula_unknown_name"


def test_parse_endpoint_rejects_unknown_variable_set(api):
    response = api.post(
        "/api/formulas/parse/", {"expression": "x", "variables": "abc"}, format="json"
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "validation_error"


def test_invalid_json_body_returns_parse_error(api):
    response = api.post("/api/formulas/parse/", "{not json", content_type="application/json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "parse_error"


def test_unknown_url_returns_json_404(api):
    response = api.get("/api/unknown/")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
