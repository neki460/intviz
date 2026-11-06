import heapq


def dijkstra(graph, src):
    dist = {v: float("inf") for v in graph}
    dist[src], prev = 0, {}
    heap = [(0, src)]
    while heap:
        d, u = heapq.heappop(heap)          # ближайший узел
        if d > dist[u]:
            continue
        for v, w in graph[u].items():       # w — задержка, мс
            if d + w < dist[v]:
                dist[v], prev[v] = d + w, u
                heapq.heappush(heap, (dist[v], v))
    return dist, prev


net = {"МСК": {"СПб": 9, "НН": 6}, "СПб": {"МСК": 9, "НН": 14},
       "НН": {"МСК": 6, "СПб": 14}}
print(dijkstra(net, "СПб")[0])   # {'МСК': 9, 'СПб': 0, 'НН': 14}
