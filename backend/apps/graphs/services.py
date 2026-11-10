"""Алгоритм Дейкстры с записью каждого шага для пошаговой визуализации."""

import math

from apps.core.errors import ApiError
from apps.core.numeric import clean_float


def _distance(value: float):
    return None if math.isinf(value) else clean_float(value, 6)


def build_adjacency(nodes: list[str], edges: list[dict], directed: bool) -> dict:
    index = set(nodes)
    adjacency: dict[str, dict[str, float]] = {node: {} for node in nodes}
    seen: set[tuple[str, str]] = set()
    for edge in edges:
        source, target, weight = edge["source"], edge["target"], float(edge["weight"])
        if source not in index or target not in index:
            raise ApiError(
                f"Ребро {source}–{target} ссылается на несуществующую вершину.",
                code="unknown_node",
            )
        if source == target:
            raise ApiError(f"Петля в вершине {source} не поддерживается.", code="self_loop")
        if weight < 0:
            raise ApiError(
                "Алгоритм Дейкстры работает только с неотрицательными весами.",
                code="negative_weight",
            )
        key = (source, target) if directed else tuple(sorted((source, target)))
        if key in seen:
            raise ApiError(f"Ребро {source}–{target} задано дважды.", code="duplicate_edge")
        seen.add(key)
        adjacency[source][target] = weight
        if not directed:
            adjacency[target][source] = weight
    return adjacency


def adjacency_matrix(nodes: list[str], adjacency: dict) -> list[list]:
    return [
        [0.0 if row == column else adjacency[row].get(column) for column in nodes] for row in nodes
    ]


def dijkstra(
    nodes: list[str], edges: list[dict], source: str, directed: bool, target: str | None = None
) -> dict:
    if len(set(nodes)) != len(nodes):
        raise ApiError("Имена вершин должны быть уникальными.", code="duplicate_node")
    if source not in nodes:
        raise ApiError("Начальная вершина не найдена в графе.", code="unknown_node")
    if target is not None and target not in nodes:
        raise ApiError("Целевая вершина не найдена в графе.", code="unknown_node")
    adjacency = build_adjacency(nodes, edges, directed)
    order = {node: position for position, node in enumerate(nodes)}

    distances = {node: math.inf for node in nodes}
    previous: dict[str, str | None] = {node: None for node in nodes}
    distances[source] = 0.0
    visited: list[str] = []
    steps = []

    while len(visited) < len(nodes):
        candidates = [node for node in nodes if node not in visited]
        current = min(candidates, key=lambda node: (distances[node], order[node]))
        if math.isinf(distances[current]):
            break
        visited.append(current)
        relaxations = []
        for neighbour, weight in sorted(
            adjacency[current].items(), key=lambda item: order[item[0]]
        ):
            if neighbour in visited:
                continue
            candidate = distances[current] + weight
            improved = candidate < distances[neighbour]
            relaxations.append(
                {
                    "from": current,
                    "to": neighbour,
                    "weight": clean_float(weight, 6),
                    "old": _distance(distances[neighbour]),
                    "new": _distance(candidate),
                    "improved": improved,
                }
            )
            if improved:
                distances[neighbour] = candidate
                previous[neighbour] = current
        steps.append(
            {
                "current": current,
                "visited": list(visited),
                "relaxations": relaxations,
                "distances": {node: _distance(value) for node, value in distances.items()},
                "previous": dict(previous),
            }
        )

    paths = {}
    for node in nodes:
        if math.isinf(distances[node]):
            paths[node] = None
            continue
        path = [node]
        while previous[path[-1]] is not None:
            path.append(previous[path[-1]])
        paths[node] = list(reversed(path))

    return {
        "source": source,
        "directed": directed,
        "steps": steps,
        "distances": {node: _distance(value) for node, value in distances.items()},
        "paths": paths,
        "target": target,
        "path": paths[target] if target is not None else None,
        "distance": _distance(distances[target]) if target is not None else None,
        "matrix": {"nodes": nodes, "values": adjacency_matrix(nodes, adjacency)},
    }
