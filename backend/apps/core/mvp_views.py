from functools import cmp_to_key, lru_cache
from heapq import heappop, heappush
from random import Random

import numpy as np
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .errors import ApiError
from .formulas import parse_formula


class CurvesSerializer(serializers.Serializer):
    expression = serializers.CharField(max_length=100)
    n_max = serializers.IntegerField(min_value=10, max_value=10_000_000)
    points = serializers.IntegerField(min_value=2, max_value=240)
    spacing = serializers.ChoiceField(choices=["linear"])


class CurvesView(APIView):
    def post(self, request):
        serializer = CurvesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        parsed = parse_formula(data["expression"], ("n",))
        n = np.linspace(1, data["n_max"], data["points"])
        terms = parsed.function()(n)
        valid = np.isfinite(terms) & (terms > 0)
        if not valid.any():
            raise ApiError("На выбранном интервале нужны положительные значения функции.")
        return Response(
            {
                "n": n.tolist(),
                "series": [
                    {
                        "id": "custom",
                        "latex": parsed.latex,
                        "log10": [
                            float(np.log10(term)) if ok else None
                            for term, ok in zip(terms, valid, strict=True)
                        ],
                    }
                ],
            }
        )


@lru_cache(maxsize=1)
def sort_comparisons():
    bubble = []
    timsort = []
    for n in (100, 1000, 2000, 10000):
        values = list(range(n))
        Random(n).shuffle(values)
        comparisons = 0

        def compare(a, b):
            nonlocal comparisons
            comparisons += 1
            return (a > b) - (a < b)

        sorted(values, key=cmp_to_key(compare))
        bubble.append({"n": n, "comparisons": n * (n - 1) // 2})
        timsort.append({"n": n, "comparisons": comparisons})
    return [
        {"title": "Пузырьковая без ранней остановки", "complexity": "O(n²)", "points": bubble},
        {
            "title": "Python sorted(), фиксированный перемешанный вход",
            "complexity": "O(n log n)",
            "points": timsort,
        },
    ]


class SortsView(APIView):
    def get(self, request):
        return Response({"algorithms": sort_comparisons()})


class EdgeSerializer(serializers.Serializer):
    source = serializers.CharField(max_length=30)
    target = serializers.CharField(max_length=30)
    weight = serializers.IntegerField(min_value=0, max_value=10000)


class GraphSerializer(serializers.Serializer):
    nodes = serializers.ListField(
        child=serializers.CharField(max_length=30), min_length=1, max_length=30
    )
    edges = EdgeSerializer(many=True, max_length=200)
    source = serializers.CharField(max_length=30)
    directed = serializers.BooleanField(default=False)

    def validate(self, data):
        nodes = set(data["nodes"])
        if len(nodes) != len(data["nodes"]) or data["source"] not in nodes:
            raise serializers.ValidationError(
                "Вершины должны быть уникальны, а источник должен быть в графе."
            )
        if any(
            edge["source"] not in nodes or edge["target"] not in nodes for edge in data["edges"]
        ):
            raise serializers.ValidationError("Ребро ссылается на отсутствующую вершину.")
        return data


def dijkstra_steps(nodes, edges, source, directed):
    neighbors = {node: [] for node in nodes}
    for edge in edges:
        u, v, weight = edge["source"], edge["target"], edge["weight"]
        neighbors[u].append((v, weight))
        if not directed:
            neighbors[v].append((u, weight))
    distances = dict.fromkeys(nodes)
    previous = dict.fromkeys(nodes)
    distances[source] = 0
    queue = [(0, source)]
    visited = {}
    steps = []
    while queue:
        distance, u = heappop(queue)
        if u in visited:
            continue
        visited[u] = None
        relaxations = []
        for v, weight in neighbors[u]:
            if v in visited:
                continue
            candidate = distance + weight
            old = distances[v]
            improved = old is None or candidate < old
            if improved:
                distances[v] = candidate
                previous[v] = u
                heappush(queue, (candidate, v))
            relaxations.append({"to": v, "old": old, "new": candidate, "improved": improved})
        steps.append(
            {
                "current": u,
                "distances": distances.copy(),
                "previous": previous.copy(),
                "visited": list(visited),
                "relaxations": relaxations,
            }
        )
    return steps


class DijkstraView(APIView):
    def post(self, request):
        serializer = GraphSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response({"steps": dijkstra_steps(**serializer.validated_data)})
