"""Чтение и запись полутоновых изображений в формате data URL."""

import base64
import binascii
import io

import numpy as np
from PIL import Image, UnidentifiedImageError

from apps.core.errors import ApiError

MAX_ENCODED_BYTES = 3 * 1024 * 1024
MAX_PIXELS = 4096 * 4096


def open_grayscale(data: str) -> Image.Image:
    """Декодирует base64 или data URL в полутоновое изображение с проверкой размера."""
    if data.startswith("data:"):
        header, _, data = data.partition(",")
        if ";base64" not in header:
            raise ApiError("Изображение должно быть передано в base64.", code="invalid_image")
    if len(data) > MAX_ENCODED_BYTES:
        raise ApiError("Изображение слишком большое.", code="image_too_large")
    try:
        raw = base64.b64decode(data, validate=True)
        with Image.open(io.BytesIO(raw)) as source:
            if source.width * source.height > MAX_PIXELS:
                raise ApiError("Изображение слишком большое.", code="image_too_large")
            return source.convert("L")
    except (binascii.Error, UnidentifiedImageError, OSError, ValueError) as error:
        raise ApiError("Не удалось прочитать изображение.", code="invalid_image") from error


def encode_png(pixels: np.ndarray) -> str:
    buffer = io.BytesIO()
    Image.fromarray(np.ascontiguousarray(pixels, dtype=np.uint8)).save(
        buffer, format="PNG", optimize=True
    )
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
