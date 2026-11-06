from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import curves, sorting_report


class CurvesSerializer(serializers.Serializer):
    n_max = serializers.IntegerField(min_value=10, max_value=10_000_000, default=1000)
    points = serializers.IntegerField(min_value=2, max_value=400, default=120)
    expression = serializers.CharField(max_length=200, required=False, allow_blank=True)
    spacing = serializers.ChoiceField(choices=["log", "linear"], default="log")


class SortsView(APIView):
    def get(self, request):
        return Response(sorting_report())


class CurvesView(APIView):
    def post(self, request):
        serializer = CurvesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(
            curves(data["n_max"], data["points"], data.get("expression") or None, data["spacing"])
        )
