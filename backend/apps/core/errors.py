from django.http import JsonResponse
from rest_framework import status
from rest_framework.exceptions import APIException, ParseError, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


class ApiError(APIException):
    """Ошибка предметной области с машинным кодом и понятным сообщением."""

    status_code = status.HTTP_400_BAD_REQUEST
    default_code = "bad_request"

    def __init__(self, message: str, code: str = "bad_request", details=None, status_code=None):
        super().__init__(detail=message, code=code)
        self.message = message
        self.error_code = code
        self.details = details
        if status_code is not None:
            self.status_code = status_code


def error_body(code: str, message: str, details=None) -> dict:
    body = {"error": {"code": code, "message": message}}
    if details is not None:
        body["error"]["details"] = details
    return body


def exception_handler(exc, context):
    if isinstance(exc, ApiError):
        return Response(
            error_body(exc.error_code, exc.message, exc.details), status=exc.status_code
        )
    if isinstance(exc, ValidationError):
        return Response(
            error_body("validation_error", "Некорректные входные данные.", exc.detail),
            status=status.HTTP_400_BAD_REQUEST,
        )
    if isinstance(exc, ParseError):
        return Response(
            error_body("parse_error", "Тело запроса должно быть корректным JSON."),
            status=status.HTTP_400_BAD_REQUEST,
        )
    response = drf_exception_handler(exc, context)
    if response is None:
        return None
    code = getattr(exc, "default_code", "error")
    message = str(getattr(exc, "detail", "Ошибка запроса."))
    response.data = error_body(code, message)
    return response


def not_found(request, exception=None):
    return JsonResponse(error_body("not_found", "Ресурс не найден."), status=404)


def server_error(request):
    return JsonResponse(error_body("server_error", "Внутренняя ошибка сервера."), status=500)
