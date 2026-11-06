"""Безопасный разбор пользовательских формул.

Строка проходит три барьера, прежде чем попасть в SymPy:
1. Длина и алфавит: только цифры, латинские буквы, операторы, скобки и пробелы.
2. Белый список имён: функции, константы и переменные текущего модуля.
3. Разбор в отдельном процессе с ограничением времени: тяжёлое выражение
   не может подвесить рабочий процесс сервера.
"""

import math
import multiprocessing
import re
from dataclasses import dataclass
from functools import lru_cache
from tokenize import TokenError

import numpy as np
import sympy
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

from .errors import ApiError

MAX_LENGTH = 100
MAX_NUMBER_LENGTH = 10
MAX_POWER = 100
PARSE_TIMEOUT_SECONDS = 1.0

FUNCTIONS = {
    "sin": sympy.sin,
    "cos": sympy.cos,
    "tan": sympy.tan,
    "exp": sympy.exp,
    "log": sympy.log,
    "ln": sympy.log,
    "sqrt": sympy.sqrt,
    "abs": sympy.Abs,
}
CONSTANTS = {"pi": sympy.pi, "e": sympy.E}

ALLOWED_CHARACTERS = re.compile(r"^[0-9A-Za-z.+\-*/^() ]+$")
IDENTIFIER = re.compile(r"[A-Za-z]+")
NUMBER = re.compile(r"\d+(?:\.\d*)?|\.\d+")
TRANSFORMATIONS = standard_transformations + (implicit_multiplication_application, convert_xor)

# Единственные имена, доступные коду, который строит SymPy при разборе.
PARSER_GLOBALS = {
    "__builtins__": {},
    "Add": sympy.Add,
    "Mul": sympy.Mul,
    "Pow": sympy.Pow,
    "Integer": sympy.Integer,
    "Float": sympy.Float,
    "Rational": sympy.Rational,
    "Symbol": sympy.Symbol,
}


class FormulaError(ApiError):
    def __init__(self, message: str, code: str = "formula_error"):
        super().__init__(message, code=code)


def symbol(name: str) -> sympy.Symbol:
    return sympy.Symbol(name, real=True)


@dataclass(frozen=True)
class ParsedFormula:
    source: str
    variables: tuple[str, ...]
    expression: sympy.Expr
    gradient: tuple[sympy.Expr, ...]
    latex: str
    gradient_latex: tuple[str, ...]

    def as_dict(self) -> dict:
        return {
            "expression": self.source,
            "variables": list(self.variables),
            "latex": self.latex,
            "gradient": dict(zip(self.variables, self.gradient_latex, strict=True)),
        }

    def function(self):
        return vectorize(self.variables, self.expression)

    def gradient_functions(self) -> list:
        return [vectorize(self.variables, part) for part in self.gradient]

    def scalar_function(self):
        return scalarize(self.variables, self.expression)

    def scalar_gradient(self) -> list:
        return [scalarize(self.variables, part) for part in self.gradient]


def vectorize(variables, expression):
    """Числовая функция над массивами NumPy; вне области определения возвращает NaN."""
    try:
        compiled = sympy.lambdify([symbol(name) for name in variables], expression, "numpy")
    except Exception as error:  # noqa: BLE001
        raise FormulaError("Формулу не удалось вычислить.", code="formula_undefined") from error

    def evaluate(*args):
        arrays = [np.asarray(arg, dtype=float) for arg in args]
        with np.errstate(all="ignore"):
            values = np.asarray(compiled(*arrays), dtype=complex)
        shape = np.broadcast(*arrays).shape if arrays else ()
        values = np.broadcast_to(values, shape)
        real = np.array(values.real, dtype=float)
        real[np.abs(values.imag) > 1e-9] = np.nan
        return real

    return evaluate


def scalarize(variables, expression):
    """Быстрая функция для одиночных чисел (итерации спуска); вне области определения — NaN."""
    try:
        compiled = sympy.lambdify([symbol(name) for name in variables], expression, "math")
    except Exception as error:  # noqa: BLE001
        raise FormulaError("Формулу не удалось вычислить.", code="formula_undefined") from error

    def evaluate(*args):
        try:
            value = compiled(*[float(arg) for arg in args])
        except (ValueError, ZeroDivisionError):
            return math.nan
        except OverflowError:
            return math.inf
        if isinstance(value, complex):
            return value.real if abs(value.imag) < 1e-9 else math.nan
        return float(value)

    return evaluate


def check_text(text, variables: tuple[str, ...]) -> str:
    if not isinstance(text, str):
        raise FormulaError("Формула должна быть строкой.")
    text = text.strip()
    if not text:
        raise FormulaError("Введите формулу.", code="formula_empty")
    if len(text) > MAX_LENGTH:
        raise FormulaError(f"Формула длиннее {MAX_LENGTH} символов.", code="formula_too_long")
    if not ALLOWED_CHARACTERS.match(text):
        raise FormulaError(
            "Допустимы только цифры, латинские буквы, знаки + - * / ^, скобки и пробелы.",
            code="formula_characters",
        )
    allowed = set(FUNCTIONS) | set(CONSTANTS) | set(variables)
    for name in IDENTIFIER.findall(text):
        if name not in allowed:
            hint = ""
            if all(char in variables for char in name):
                hint = f" Для умножения используйте знак *: {'*'.join(name)}."
            raise FormulaError(
                f"Неизвестное имя «{name}».{hint} Доступно: {', '.join(sorted(allowed))}.",
                code="formula_unknown_name",
            )
    for number in NUMBER.findall(text):
        if len(number) > MAX_NUMBER_LENGTH:
            raise FormulaError("Слишком длинное число в формуле.", code="formula_number")
    depth = 0
    for char in text:
        depth += {"(": 1, ")": -1}.get(char, 0)
        if depth < 0:
            break
    if depth != 0:
        raise FormulaError("Скобки не сбалансированы.", code="formula_syntax")
    return text


def check_powers(expression: sympy.Expr) -> None:
    for node in sympy.preorder_traversal(expression):
        if isinstance(node, sympy.Pow) and node.exp.is_number:
            value = complex(sympy.N(node.exp, 15))
            if abs(value) > MAX_POWER:
                raise FormulaError(
                    f"Показатель степени по модулю больше {MAX_POWER}.", code="formula_power"
                )


def _parse(text: str, local: dict, evaluate: bool) -> sympy.Expr:
    try:
        result = parse_expr(
            text,
            local_dict=dict(local),
            global_dict=dict(PARSER_GLOBALS),
            transformations=TRANSFORMATIONS,
            evaluate=evaluate,
        )
    except (SyntaxError, TypeError, ValueError, TokenError) as error:
        raise FormulaError("Формула записана с ошибкой.", code="formula_syntax") from error
    if not isinstance(result, sympy.Expr):
        raise FormulaError("Формула должна задавать числовое выражение.", code="formula_syntax")
    return result


def parse_symbolic(text: str, variables: tuple[str, ...]):
    names = {name: symbol(name) for name in variables}
    local = {**FUNCTIONS, **CONSTANTS, **names}
    # Сначала разбор без вычислений: проверяем степени до того, как SymPy начнёт их считать.
    check_powers(_parse(text, local, evaluate=False))
    expression = _parse(text, local, evaluate=True)
    if expression.free_symbols - set(names.values()):
        raise FormulaError("Формула содержит недопустимые переменные.", code="formula_unknown_name")
    if expression.has(sympy.zoo, sympy.nan, sympy.oo, -sympy.oo):
        raise FormulaError("Формула не определена: деление на ноль.", code="formula_undefined")
    if expression.has(sympy.I):
        raise FormulaError(
            "Формула принимает комплексные значения, нужны вещественные.",
            code="formula_undefined",
        )
    gradient = tuple(sympy.diff(expression, names[name]) for name in variables)
    return (
        expression,
        gradient,
        sympy.latex(expression),
        tuple(sympy.latex(part) for part in gradient),
    )


def _worker(connection, text, variables):
    try:
        connection.send(("ok", parse_symbolic(text, variables)))
    except FormulaError as error:
        connection.send(("error", (error.message, error.error_code)))
    except Exception:  # noqa: BLE001 — любая ошибка разбора превращается в понятный ответ
        connection.send(
            ("error", ("Формула записана с ошибкой или слишком сложна.", "formula_syntax"))
        )
    finally:
        connection.close()


def parse_in_subprocess(text: str, variables: tuple[str, ...]):
    context = multiprocessing.get_context("fork")
    receiver, sender = context.Pipe(duplex=False)
    process = context.Process(target=_worker, args=(sender, text, variables), daemon=True)
    process.start()
    sender.close()
    try:
        if not receiver.poll(PARSE_TIMEOUT_SECONDS):
            raise FormulaError(
                "Формула слишком сложная: разбор не уложился в отведённое время.",
                code="formula_timeout",
            )
        status, payload = receiver.recv()
    except EOFError as error:
        raise FormulaError("Формула записана с ошибкой.", code="formula_syntax") from error
    finally:
        receiver.close()
        if process.is_alive():
            process.kill()
        process.join(timeout=1)
    if status == "error":
        message, code = payload
        raise FormulaError(message, code=code)
    return payload


@lru_cache(maxsize=512)
def _parse_cached(text: str, variables: tuple[str, ...]) -> ParsedFormula:
    expression, gradient, latex, gradient_latex = parse_in_subprocess(text, variables)
    return ParsedFormula(text, variables, expression, gradient, latex, gradient_latex)


def parse_formula(text, variables) -> ParsedFormula:
    variables = tuple(variables)
    cleaned = check_text(text, variables)
    return _parse_cached(cleaned, variables)
