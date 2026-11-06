from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.fields import list_field

from .services import PRESETS, descend

COORDINATE_LIMIT = 1000.0


class DescentSerializer(serializers.Serializer):
    expression = serializers.CharField(max_length=200, required=False, allow_blank=True)
    preset = serializers.CharField(max_length=40, required=False, allow_blank=True)
    start = list_field(
        serializers.FloatField(min_value=-COORDINATE_LIMIT, max_value=COORDINATE_LIMIT),
        min_length=2,
        max_length=2,
    )
    learning_rate = serializers.FloatField(min_value=1e-6, max_value=10)
    steps = serializers.IntegerField(min_value=1, max_value=1000, default=100)
    bounds = list_field(
        serializers.FloatField(min_value=-COORDINATE_LIMIT, max_value=COORDINATE_LIMIT),
        min_length=4,
        max_length=4,
        required=False,
    )
    grid_size = serializers.IntegerField(min_value=10, max_value=120, default=60)


class PresetsView(APIView):
    def get(self, request):
        return Response({"presets": PRESETS})


class DescentView(APIView):
    def post(self, request):
        serializer = DescentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        result = descend(
            expression=data.get("expression") or None,
            preset_id=data.get("preset") or None,
            start=data["start"],
            learning_rate=data["learning_rate"],
            steps=data["steps"],
            bounds=data.get("bounds"),
            grid_size=data["grid_size"],
        )
        return Response(result)
