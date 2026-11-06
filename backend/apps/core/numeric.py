import math

import numpy as np


def clean_float(value, digits: int = 10):
    """Число для JSON: бесконечности и NaN превращаются в None, мелкий шум округляется."""
    number = float(value)
    if not math.isfinite(number):
        return None
    rounded = round(number, digits)
    return 0.0 if rounded == 0 else rounded


def clean_array(values, digits: int = 10):
    """Массив любой размерности для JSON с той же обработкой, что и clean_float."""
    array = np.asarray(values, dtype=float)
    if array.ndim == 0:
        return clean_float(array, digits)
    finite = np.isfinite(array)
    rounded = np.round(np.where(finite, array, 0.0), digits) + 0.0
    result = rounded.astype(object)
    result[~finite] = None
    return result.tolist()
