from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.fields import matrix_field

from .services import PRESETS, analyze

VALUE_LIMIT = 100.0


class MatrixSerializer(serializers.Serializer):
    matrix = matrix_field(2, VALUE_LIMIT)


class PresetsView(APIView):
    def get(self, request):
        return Response({"presets": PRESETS})


class AnalyzeView(APIView):
    def post(self, request):
        serializer = MatrixSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(analyze(serializer.validated_data["matrix"]))
