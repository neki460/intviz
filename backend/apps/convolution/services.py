"""Дискретная свёртка полутонового изображения с ядром 3×3."""

from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from apps.core.errors import ApiError
from apps.core.images import encode_png, open_grayscale
from apps.core.numeric import clean_float

MAX_SIDE = 256
POSTPROCESS_MODES = ("clip", "abs", "normalize")

KERNELS = [
    {
        "id": "identity",
        "title": "Тождественное",
        "kernel": [[0, 0, 0], [0, 1, 0], [0, 0, 0]],
        "divisor": 1,
        "postprocess": "clip",
        "note": "Изображение не меняется: удобно для проверки.",
    },
    {
        "id": "box_blur",
        "title": "Размытие (среднее)",
        "kernel": [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
        "divisor": 9,
        "postprocess": "clip",
        "note": "Каждый пиксель заменяется средним по окрестности 3×3.",
    },
    {
        "id": "gaussian_blur",
        "title": "Размытие по Гауссу",
        "kernel": [[1, 2, 1], [2, 4, 2], [1, 2, 1]],
        "divisor": 16,
        "postprocess": "clip",
        "note": "Центр окрестности весит больше краёв: размытие мягче, чем у среднего.",
    },
    {
        "id": "sharpen",
        "title": "Повышение резкости",
        "kernel": [[0, -1, 0], [-1, 5, -1], [0, -1, 0]],
        "divisor": 1,
        "postprocess": "clip",
        "note": "Усиливает разницу между пикселем и соседями.",
    },
    {
        "id": "laplacian",
        "title": "Лапласиан (границы)",
        "kernel": [[0, 1, 0], [1, -4, 1], [0, 1, 0]],
        "divisor": 1,
        "postprocess": "abs",
        "note": "Вторая производная: отклик на границах во всех направлениях.",
    },
    {
        "id": "sobel_x",
        "title": "Собель по x",
        "kernel": [[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]],
        "divisor": 1,
        "postprocess": "abs",
        "note": "Производная по горизонтали: выделяет вертикальные границы.",
    },
    {
        "id": "sobel_y",
        "title": "Собель по y",
        "kernel": [[-1, -2, -1], [0, 0, 0], [1, 2, 1]],
        "divisor": 1,
        "postprocess": "abs",
        "note": "Производная по вертикали: выделяет горизонтальные границы.",
    },
    {
        "id": "emboss",
        "title": "Тиснение",
        "kernel": [[-2, -1, 0], [-1, 1, 1], [0, 1, 2]],
        "divisor": 1,
        "postprocess": "clip",
        "note": "Направленная производная со сдвигом: рельефный эффект.",
    },
]

SAMPLE_TITLES = {
    "shapes": "Фигуры",
    "checkerboard": "Шахматная доска",
    "stripes": "Синусоидальные полосы",
    "noise": "Круг с шумом",
}


def _shapes() -> np.ndarray:
    image = Image.new("L", (MAX_SIDE, MAX_SIDE), color=80)
    draw = ImageDraw.Draw(image)
    draw.rectangle([24, 28, 112, 116], fill=230)
    draw.ellipse([140, 30, 230, 120], fill=200, outline=255, width=4)
    draw.polygon([(40, 230), (110, 140), (180, 230)], fill=15)
    draw.line([(150, 150), (240, 240)], fill=255, width=6)
    draw.rectangle([196, 150, 236, 190], outline=250, width=3)
    return np.asarray(image, dtype=np.uint8)


def _checkerboard() -> np.ndarray:
    rows, cols = np.indices((MAX_SIDE, MAX_SIDE)) // 32
    return np.where((rows + cols) % 2 == 0, 220, 35).astype(np.uint8)


def _stripes() -> np.ndarray:
    columns = np.arange(MAX_SIDE)
    rows = np.arange(MAX_SIDE)[:, None]
    wave = 127.5 + 127.5 * np.sin(2 * np.pi * (columns / 24 + rows / 96))
    return np.broadcast_to(wave, (MAX_SIDE, MAX_SIDE)).astype(np.uint8)


def _noise() -> np.ndarray:
    rng = np.random.default_rng(7)
    rows, cols = np.indices((MAX_SIDE, MAX_SIDE))
    distance = np.hypot(rows - MAX_SIDE / 2, cols - MAX_SIDE / 2)
    base = np.where(distance < 80, 200.0, 60.0)
    return np.clip(base + rng.normal(0, 28, base.shape), 0, 255).astype(np.uint8)


SAMPLE_BUILDERS = {
    "shapes": _shapes,
    "checkerboard": _checkerboard,
    "stripes": _stripes,
    "noise": _noise,
}


@lru_cache(maxsize=1)
def samples() -> list[dict]:
    return [
        {"id": key, "title": SAMPLE_TITLES[key], "image": encode_png(builder())}
        for key, builder in SAMPLE_BUILDERS.items()
    ]


def decode_image(data: str) -> np.ndarray:
    image = open_grayscale(data)
    if max(image.size) > MAX_SIDE:
        image.thumbnail((MAX_SIDE, MAX_SIDE))
    return np.asarray(image, dtype=np.uint8)


def convolve(pixels: np.ndarray, kernel, divisor: float, postprocess: str) -> tuple:
    if postprocess not in POSTPROCESS_MODES:
        raise ApiError("Неизвестный режим обработки результата.", code="invalid_postprocess")
    weights = np.asarray(kernel, dtype=float) / divisor
    raw = ndimage.convolve(pixels.astype(float), weights, mode="reflect")
    if postprocess == "abs":
        shown = np.clip(np.abs(raw), 0, 255)
    elif postprocess == "normalize":
        low, high = raw.min(), raw.max()
        shown = (raw - low) / (high - low) * 255 if high > low else np.zeros_like(raw)
    else:
        shown = np.clip(raw, 0, 255)
    return raw, np.rint(shown).astype(np.uint8)


def apply(image: str, kernel, divisor: float, postprocess: str) -> dict:
    if divisor == 0:
        raise ApiError("Делитель ядра не может быть нулём.", code="invalid_divisor")
    pixels = decode_image(image)
    raw, shown = convolve(pixels, kernel, divisor, postprocess)
    return {
        "image": encode_png(shown),
        "width": int(pixels.shape[1]),
        "height": int(pixels.shape[0]),
        "raw_min": clean_float(raw.min(), 4),
        "raw_max": clean_float(raw.max(), 4),
    }
