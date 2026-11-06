from rest_framework import serializers

LIST_MESSAGES = {
    "min_length": "Нужно не меньше {min_length} элементов.",
    "max_length": "Нужно не больше {max_length} элементов.",
    "empty": "Список не может быть пустым.",
    "not_a_list": "Ожидался список.",
}


def list_field(child, min_length=None, max_length=None, **kwargs) -> serializers.ListField:
    """ListField с сообщениями на русском: в переводе DRF их нет."""
    return serializers.ListField(
        child=child,
        min_length=min_length,
        max_length=max_length,
        error_messages=LIST_MESSAGES,
        **kwargs,
    )


def matrix_field(size: int, limit: float) -> serializers.ListField:
    row = list_field(
        serializers.FloatField(min_value=-limit, max_value=limit), min_length=size, max_length=size
    )
    return list_field(row, min_length=size, max_length=size)
