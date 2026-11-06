from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.fields import list_field

from .services import dijkstra

MAX_NODES = 30
MAX_EDGES = 120
NODE_ID = r"^[A-Za-z0-9_-]{1,12}$"


class EdgeSerializer(serializers.Serializer):
    source = serializers.RegexField(NODE_ID)
    target = serializers.RegexField(NODE_ID)
    weight = serializers.FloatField(min_value=-1000, max_value=1000)


class DijkstraSerializer(serializers.Serializer):
    nodes = list_field(serializers.RegexField(NODE_ID), min_length=1, max_length=MAX_NODES)
    edges = list_field(EdgeSerializer(), max_length=MAX_EDGES)
    source = serializers.RegexField(NODE_ID)
    directed = serializers.BooleanField(default=False)


class DijkstraView(APIView):
    def post(self, request):
        serializer = DijkstraSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(dijkstra(data["nodes"], data["edges"], data["source"], data["directed"]))
