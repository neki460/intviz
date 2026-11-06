from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import simulate


class SimulationSerializer(serializers.Serializer):
    rate_a = serializers.FloatField(min_value=0.01, max_value=0.2, default=0.05)
    effect = serializers.FloatField(min_value=-0.3, max_value=0.5, default=0.1)
    users = serializers.IntegerField(min_value=100, max_value=100_000, default=1000)
    seed = serializers.IntegerField(min_value=0, max_value=1_000_000, default=11)
    repeats = serializers.IntegerField(min_value=10, max_value=1000, default=300)


class SimulationView(APIView):
    def post(self, request):
        serializer = SimulationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(
            simulate(data["rate_a"], data["effect"], data["users"], data["seed"], data["repeats"])
        )
