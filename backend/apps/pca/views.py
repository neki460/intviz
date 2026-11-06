from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import analyze


class PcaSerializer(serializers.Serializer):
    rho = serializers.FloatField(min_value=-0.95, max_value=0.95, default=0.8)
    ram_scale = serializers.FloatField(min_value=0.3, max_value=2.0, default=1.0)
    seed = serializers.IntegerField(min_value=0, max_value=1_000_000, default=3)
    size = serializers.IntegerField(min_value=10, max_value=1000, default=160)


class PcaView(APIView):
    def post(self, request):
        serializer = PcaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(analyze(data["rho"], data["ram_scale"], data["seed"], data["size"]))
