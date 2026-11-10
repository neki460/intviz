"""Обёртка представлений API и проверка входных данных без сторонних библиотек."""

import json
import math
from functools import wraps

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .errors import ApiError, error_response


def api_view(method: str):
    """Разрешает один HTTP-метод, разбирает JSON-тело и превращает ApiError в ответ."""

    def decorator(view):
        @csrf_exempt
        @wraps(view)
        def wrapper(request, *args, **kwargs):
            if request.method != method:
                return error_response(
                    "method_not_allowed", f"Метод {request.method} не поддерживается.", 405
                )
            data = {}
            if method == "POST":
                try:
                    data = json.loads(request.body or b"{}")
                except (ValueError, UnicodeDecodeError):
                    return error_response(
                        "parse_error", "Тело запроса должно быть корректным JSON."
                    )
                if not isinstance(data, dict):
                    return error_response("parse_error", "Тело запроса должно быть JSON-объектом.")
            try:
                result = view(request, data, *args, **kwargs)
            except ApiError as error:
                return error_response(error.error_code, error.message, error.status, error.details)
            return JsonResponse(result, json_dumps_params={"ensure_ascii": False})

        return wrapper

    return decorator


def invalid(field: str, message: str) -> ApiError:
    return ApiError("Некорректные входные данные.", "validation_error", {field: [message]})


_MISSING = object()


def number(data: dict, field: str, low: float, high: float, default=_MISSING) -> float:
    value = data.get(field, default)
    if value is _MISSING or value is None:
        raise invalid(field, "Обязательное поле.")
    if isinstance(value, bool) or not isinstance(value, int | float):
        raise invalid(field, "Ожидалось число.")
    value = float(value)
    if not math.isfinite(value) or not low <= value <= high:
        raise invalid(field, f"Допустимый диапазон: от {low:g} до {high:g}.")
    return value


def integer(data: dict, field: str, low: int, high: int, default=_MISSING) -> int:
    value = data.get(field, default)
    if value is _MISSING or value is None:
        raise invalid(field, "Обязательное поле.")
    if isinstance(value, bool) or not isinstance(value, int):
        raise invalid(field, "Ожидалось целое число.")
    if not low <= value <= high:
        raise invalid(field, f"Допустимый диапазон: от {low} до {high}.")
    return value


def text(data: dict, field: str, max_length: int, default: str | None = None) -> str | None:
    value = data.get(field, default)
    if value is None:
        return default
    if not isinstance(value, str):
        raise invalid(field, "Ожидалась строка.")
    if len(value) > max_length:
        raise invalid(field, f"Не длиннее {max_length} символов.")
    return value


def choice(data: dict, field: str, options, default=_MISSING) -> str:
    value = data.get(field, default)
    if value not in options:
        raise invalid(field, f"Допустимые значения: {', '.join(map(str, options))}.")
    return value


def boolean(data: dict, field: str, default: bool = False) -> bool:
    value = data.get(field, default)
    if not isinstance(value, bool):
        raise invalid(field, "Ожидалось логическое значение.")
    return value


def numbers(data: dict, field: str, length: int, low: float, high: float, default=_MISSING):
    value = data.get(field, default)
    if value is _MISSING or value is None:
        raise invalid(field, "Обязательное поле.")
    if not isinstance(value, list) or len(value) != length:
        raise invalid(field, f"Ожидался список из {length} чисел.")
    return [number({field: item}, field, low, high) for item in value]


def matrix(data: dict, field: str, size: int, limit: float) -> list[list[float]]:
    value = data.get(field)
    if not isinstance(value, list) or len(value) != size:
        raise invalid(field, f"Ожидалась матрица {size}×{size}.")
    return [numbers({field: row}, field, size, -limit, limit) for row in value]
