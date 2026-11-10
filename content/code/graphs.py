"""Алгоритм Дейкстры на двоичной куче с восстановлением пути."""

import heapq

GRAPH = {
    "A": {"B": 4, "C": 2},
    "B": {"A": 4, "C": 1, "D": 5},
    "C": {"A": 2, "B": 1, "D": 8, "E": 10},
    "D": {"B": 5, "C": 8, "E": 3, "F": 6},
    "E": {"C": 10, "D": 3, "F": 2},
    "F": {"D": 6, "E": 2},
}


def dijkstra(graph: dict, source: str) -> tuple[dict, dict]:
    distances = {node: float("inf") for node in graph}
    previous = {node: None for node in graph}
    distances[source] = 0
    queue = [(0, source)]
    while queue:
        dist, node = heapq.heappop(queue)
        if dist > distances[node]:
            continue  # устаревшая запись в куче
        for neighbour, weight in graph[node].items():
            candidate = dist + weight  # релаксация ребра
            if candidate < distances[neighbour]:
                distances[neighbour] = candidate
                previous[neighbour] = node
                heapq.heappush(queue, (candidate, neighbour))
    return distances, previous


distances, previous = dijkstra(GRAPH, "A")
path, node = [], "F"
while node is not None:
    path.append(node)
    node = previous[node]
print("Расстояния:", distances)
print("Путь A → F:", " → ".join(reversed(path)), "=", distances["F"])
