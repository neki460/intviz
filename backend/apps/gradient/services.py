"""Градиентный спуск для функции двух переменных."""

import math

import numpy as np

from apps.core.errors import ApiError
from apps.core.formulas import parse_formula
from apps.core.numeric import clean_array, clean_float

VARIABLES = ("x", "y")
CONVERGENCE_NORM = 1e-6
DIVERGENCE_LIMIT = 1e8

PRESETS = [
    {
        "id": "paraboloid",
        "title": "Параболоид",
        "expression": "x^2 + y^2",
        "bounds": [-3, 3, -3, 3],
        "start": [2.5, -2.0],
        "learning_rate": 0.1,
        "steps": 50,
        "log_scale": False,
        "note": "Один минимум в начале координат: спуск сходится при шаге меньше 1.",
    },
    {
        "id": "ravine",
        "title": "Вытянутый овраг",
        "expression": "x^2 + 10*y^2",
        "bounds": [-3, 3, -3, 3],
        "start": [2.5, 1.5],
        "learning_rate": 0.08,
        "steps": 60,
        "log_scale": False,
        "note": "Разный масштаб по осям: при большом шаге траектория раскачивается поперёк оврага.",
    },
    {
        "id": "rosenbrock",
        "title": "Функция Розенброка",
        "expression": "(1 - x)^2 + 100*(y - x^2)^2",
        "bounds": [-2, 2, -1, 3],
        "start": [-1.5, 2.0],
        "learning_rate": 0.002,
        "steps": 1000,
        "log_scale": True,
        "note": "Узкая изогнутая долина с минимумом в точке (1, 1): при шаге 0.002 спуск "
        "медленно доходит до минимума, при шаге 0.003 уже расходится.",
    },
    {
        "id": "himmelblau",
        "title": "Функция Химмельблау",
        "expression": "(x^2 + y - 11)^2 + (x + y^2 - 7)^2",
        "bounds": [-5, 5, -5, 5],
        "start": [0.0, 0.0],
        "learning_rate": 0.01,
        "steps": 100,
        "log_scale": True,
        "note": "Четыре минимума: результат зависит от начальной точки.",
    },
    {
        "id": "saddle",
        "title": "Седловая точка",
        "expression": "x^2 - y^2",
        "bounds": [-3, 3, -3, 3],
        "start": [2.5, 0.05],
        "learning_rate": 0.1,
        "steps": 40,
        "log_scale": False,
        "note": "Функция не ограничена снизу: спуск уходит от седла вдоль оси y.",
    },
]
PRESETS_BY_ID = {preset["id"]: preset for preset in PRESETS}


def resolve_expression(expression: str | None, preset_id: str | None) -> tuple[str, dict | None]:
    if expression:
        return expression, None
    if preset_id:
        preset = PRESETS_BY_ID.get(preset_id)
        if preset is None:
            raise ApiError("Неизвестная функция из списка.", code="unknown_preset")
        return preset["expression"], preset
    raise ApiError("Укажите формулу или выберите функцию из списка.", code="missing_function")


def descend(
    expression: str | None,
    preset_id: str | None,
    start: list[float],
    learning_rate: float,
    steps: int,
    bounds: list[float] | None,
    grid_size: int,
) -> dict:
    text, preset = resolve_expression(expression, preset_id)
    parsed = parse_formula(text, VARIABLES)
    function = parsed.function()
    scalar = parsed.scalar_function()
    grad_x, grad_y = parsed.scalar_gradient()

    if bounds is None:
        bounds = preset["bounds"] if preset else [-3, 3, -3, 3]
    x_min, x_max, y_min, y_max = bounds
    if x_min >= x_max or y_min >= y_max:
        raise ApiError("Границы области заданы неверно.", code="invalid_bounds")

    x, y = float(start[0]), float(start[1])
    value = scalar(x, y)
    if not math.isfinite(value):
        raise ApiError("Функция не определена в начальной точке.", code="undefined_start")

    path = [{"x": x, "y": y, "f": value}]
    status = "max_steps"
    gradient_norm = math.nan
    for _ in range(steps):
        gx, gy = grad_x(x, y), grad_y(x, y)
        gradient_norm = math.hypot(gx, gy)
        if math.isinf(gradient_norm):
            status = "diverged"
            break
        if math.isnan(gradient_norm):
            status = "undefined"
            break
        if gradient_norm < CONVERGENCE_NORM:
            status = "converged"
            break
        x, y = x - learning_rate * gx, y - learning_rate * gy
        value = scalar(x, y)
        if math.isnan(value):
            path.append({"x": x, "y": y, "f": value})
            status = "undefined"
            break
        if max(abs(x), abs(y), abs(value)) > DIVERGENCE_LIMIT:
            path.append({"x": x, "y": y, "f": value})
            status = "diverged"
            break
        path.append({"x": x, "y": y, "f": value})
    else:
        gx, gy = grad_x(x, y), grad_y(x, y)
        gradient_norm = math.hypot(gx, gy)
        if gradient_norm < CONVERGENCE_NORM:
            status = "converged"

    xs = np.linspace(x_min, x_max, grid_size)
    ys = np.linspace(y_min, y_max, grid_size)
    grid_x, grid_y = np.meshgrid(xs, ys)
    grid_z = function(grid_x, grid_y)

    last = path[-1]
    return {
        "expression": parsed.source,
        "latex": parsed.latex,
        "gradient_latex": list(parsed.gradient_latex),
        "status": status,
        "iterations": len(path) - 1,
        "path": [
            {"x": clean_float(p["x"], 8), "y": clean_float(p["y"], 8), "f": clean_float(p["f"], 8)}
            for p in path
        ],
        "final": {
            "x": clean_float(last["x"], 8),
            "y": clean_float(last["y"], 8),
            "f": clean_float(last["f"], 8),
            "gradient_norm": clean_float(gradient_norm, 10),
        },
        "bounds": [x_min, x_max, y_min, y_max],
        "grid": {"x": clean_array(xs, 6), "y": clean_array(ys, 6), "z": clean_array(grid_z, 6)},
        "log_scale": bool(preset["log_scale"]) if preset else False,
    }
