import random

import numpy as np
import pytest
from scipy.sparse.csgraph import csgraph_from_dense
from scipy.sparse.csgraph import dijkstra as scipy_dijkstra

from apps.core.errors import ApiError
from apps.graphs.services import dijkstra

NODES = ["A", "B", "C", "D", "E"]
EDGES = [
    {"source": "A", "target": "B", "weight": 4},
    {"source": "A", "target": "C", "weight": 1},
    {"source": "C", "target": "B", "weight": 2},
    {"source": "B", "target": "D", "weight": 5},
    {"source": "C", "target": "D", "weight": 8},
    {"source": "D", "target": "E", "weight": 3},
]


def random_graph(seed: int, directed: bool):
    rng = random.Random(seed)
    nodes = [f"v{index}" for index in range(rng.randint(2, 12))]
    edges, seen = [], set()
    for _ in range(rng.randint(0, 30)):
        source, target = rng.sample(nodes, 2)
        key = (source, target) if directed else tuple(sorted((source, target)))
        if key in seen:
            continue
        seen.add(key)
        edges.append({"source": source, "target": target, "weight": rng.randint(0, 20)})
    return nodes, edges


@pytest.mark.parametrize("seed", range(12))
@pytest.mark.parametrize("directed", [False, True])
def test_distances_match_scipy(seed, directed):
    nodes, edges = random_graph(seed, directed)
    index = {node: position for position, node in enumerate(nodes)}
    dense = np.full((len(nodes), len(nodes)), np.inf)
    for edge in edges:
        dense[index[edge["source"]], index[edge["target"]]] = edge["weight"]
        if not directed:
            dense[index[edge["target"]], index[edge["source"]]] = edge["weight"]
    graph = csgraph_from_dense(dense, null_value=np.inf)
    expected = scipy_dijkstra(graph, directed=True, indices=0)
    result = dijkstra(nodes, edges, nodes[0], directed)
    for node in nodes:
        value = expected[index[node]]
        if np.isfinite(value):
            assert result["distances"][node] == pytest.approx(value)
        else:
            assert result["distances"][node] is None
            assert result["paths"][node] is None


def test_example_distances_and_path():
    result = dijkstra(NODES, EDGES, "A", False)
    assert result["distances"] == {"A": 0.0, "B": 3.0, "C": 1.0, "D": 8.0, "E": 11.0}
    assert result["paths"]["E"] == ["A", "C", "B", "D", "E"]


def test_steps_visit_nodes_in_order_of_distance():
    steps = dijkstra(NODES, EDGES, "A", False)["steps"]
    assert [step["current"] for step in steps] == ["A", "C", "B", "D", "E"]
    assert steps[-1]["visited"] == ["A", "C", "B", "D", "E"]


def test_relaxation_records_improvement():
    steps = dijkstra(NODES, EDGES, "A", False)["steps"]
    relaxation = next(item for item in steps[1]["relaxations"] if item["to"] == "B")
    assert relaxation == {
        "from": "C",
        "to": "B",
        "weight": 2.0,
        "old": 4.0,
        "new": 3.0,
        "improved": True,
    }


def test_directed_edges_are_one_way():
    edges = [{"source": "A", "target": "B", "weight": 1}]
    assert dijkstra(["A", "B"], edges, "B", True)["distances"]["A"] is None
    assert dijkstra(["A", "B"], edges, "B", False)["distances"]["A"] == 1.0


def test_adjacency_matrix():
    matrix = dijkstra(["A", "B", "C"], EDGES[:2], "A", False)["matrix"]
    assert matrix["values"] == [[0.0, 4.0, 1.0], [4.0, 0.0, None], [1.0, None, 0.0]]


def test_single_node_graph():
    result = dijkstra(["A"], [], "A", False)
    assert result["distances"] == {"A": 0.0}
    assert len(result["steps"]) == 1


@pytest.mark.parametrize(
    ("nodes", "edges", "source", "code"),
    [
        (["A", "B"], [{"source": "A", "target": "B", "weight": -1}], "A", "negative_weight"),
        (["A", "B"], [{"source": "A", "target": "C", "weight": 1}], "A", "unknown_node"),
        (["A", "B"], [{"source": "A", "target": "A", "weight": 1}], "A", "self_loop"),
        (["A", "B"], [], "Z", "unknown_node"),
        (["A", "A"], [], "A", "duplicate_node"),
        (
            ["A", "B"],
            [
                {"source": "A", "target": "B", "weight": 1},
                {"source": "B", "target": "A", "weight": 2},
            ],
            "A",
            "duplicate_edge",
        ),
    ],
)
def test_invalid_graphs_are_rejected(nodes, edges, source, code):
    with pytest.raises(ApiError) as error:
        dijkstra(nodes, edges, source, False)
    assert error.value.error_code == code


def test_endpoint(api):
    body = {"nodes": NODES, "edges": EDGES, "source": "A"}
    response = api.post("/api/graphs/dijkstra/", body, format="json")
    assert response.status_code == 200
    assert response.json()["distances"]["E"] == 11.0


@pytest.mark.parametrize(
    "body",
    [
        {"nodes": [], "edges": [], "source": "A"},
        {"nodes": ["A b"], "edges": [], "source": "A b"},
        {"nodes": [f"n{i}" for i in range(31)], "edges": [], "source": "n0"},
    ],
)
def test_endpoint_rejects_invalid_input(api, body):
    response = api.post("/api/graphs/dijkstra/", body, format="json")
    assert response.status_code == 400


def test_target_path_and_distance():
    result = dijkstra(NODES, EDGES, "A", False, target="D")
    assert result["target"] == "D"
    assert result["path"] == ["A", "C", "B", "D"]
    assert result["distance"] == 8.0


def test_unknown_target_is_rejected():
    with pytest.raises(ApiError) as error:
        dijkstra(NODES, EDGES, "A", False, target="Z")
    assert error.value.error_code == "unknown_node"


def test_endpoint_with_target(api):
    body = {"nodes": NODES, "edges": EDGES, "source": "A", "target": "E"}
    response = api.post("/api/graphs/dijkstra/", body, format="json")
    assert response.json()["path"] == ["A", "C", "B", "D", "E"]
