import re

from apps.core.http import api_view, boolean, invalid, number

from .services import dijkstra

MAX_NODES = 30
MAX_EDGES = 120
NODE_ID = re.compile(r"^[A-Za-z0-9_-]{1,12}$")


def node_id(value, field: str) -> str:
    if not isinstance(value, str) or not NODE_ID.match(value):
        raise invalid(field, "Имя вершины: 1–12 символов, латиница, цифры, _ и -.")
    return value


@api_view("POST")
def dijkstra_view(request, data):
    nodes = data.get("nodes")
    if not isinstance(nodes, list) or not 1 <= len(nodes) <= MAX_NODES:
        raise invalid("nodes", f"Ожидался список из 1–{MAX_NODES} вершин.")
    nodes = [node_id(node, "nodes") for node in nodes]
    raw_edges = data.get("edges", [])
    if not isinstance(raw_edges, list) or len(raw_edges) > MAX_EDGES:
        raise invalid("edges", f"Ожидался список не более чем из {MAX_EDGES} рёбер.")
    edges = []
    for edge in raw_edges:
        if not isinstance(edge, dict):
            raise invalid("edges", "Ребро задаётся объектом {source, target, weight}.")
        edges.append(
            {
                "source": node_id(edge.get("source"), "edges"),
                "target": node_id(edge.get("target"), "edges"),
                "weight": number(edge, "weight", -1000, 1000),
            }
        )
    source = node_id(data.get("source"), "source")
    target = data.get("target")
    target = node_id(target, "target") if target not in (None, "") else None
    return dijkstra(nodes, edges, source, boolean(data, "directed", False), target)
