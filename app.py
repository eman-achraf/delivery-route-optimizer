"""
Flask server for the Delivery Route Optimizer web GUI.

It does NOT change the search algorithms. It only imports them from
algorithms.py, runs them, and sends the results to the web page as JSON.
"""

import time
from collections import deque

from flask import Flask, jsonify, render_template, request

from algorithms import (
    delivery_map,
    positions,
    heuristic,
    bfs,
    dfs,
    ucs,
    greedy,
    astar,
    calculate_cost,
)

app = Flask(__name__)

# The goal that the heuristic table in algorithms.py was written for.
HEURISTIC_GOAL = "New Cairo - Tagamoa"

# Facts about each algorithm (shown in the web page).
ALGORITHMS = {
    "bfs": {
        "name": "BFS",
        "full_name": "Breadth-First Search",
        "family": "Uninformed",
        "structure": "Queue (FIFO)",
        "complete": True,
        "optimal_theory": "Only if all roads cost the same",
        "time": "O(b^d)",
        "space": "O(b^d)",
        "idea": "Explores the map level by level. Finds the route with the fewest stops.",
    },
    "dfs": {
        "name": "DFS",
        "full_name": "Depth-First Search",
        "family": "Uninformed",
        "structure": "Stack (LIFO)",
        "complete": True,
        "optimal_theory": "No",
        "time": "O(b^m)",
        "space": "O(b·m)",
        "idea": "Goes as deep as possible on one road, then backtracks.",
    },
    "ucs": {
        "name": "UCS",
        "full_name": "Uniform Cost Search",
        "family": "Uninformed",
        "structure": "Priority queue by g(n)",
        "complete": True,
        "optimal_theory": "Yes",
        "time": "O(b^(1+C*/ε))",
        "space": "O(b^(1+C*/ε))",
        "idea": "Always expands the cheapest route found so far.",
    },
    "greedy": {
        "name": "Greedy",
        "full_name": "Greedy Best-First Search",
        "family": "Informed",
        "structure": "Priority queue by h(n)",
        "complete": True,
        "optimal_theory": "No",
        "time": "O(b^m)",
        "space": "O(b^m)",
        "idea": "Jumps to the place that looks closest to the goal (uses h only).",
    },
    "astar": {
        "name": "A*",
        "full_name": "A* Search",
        "family": "Informed",
        "structure": "Priority queue by f = g + h",
        "complete": True,
        "optimal_theory": "Yes (h is admissible)",
        "time": "O(b^d)",
        "space": "O(b^d)",
        "idea": "Balances the real cost so far (g) with the estimate to the goal (h).",
    },
}


def heuristic_for(goal):
    """Use the heuristic from algorithms.py when the goal is New Cairo.

    For any other goal, build a safe estimate: (number of stops to the goal)
    x (cheapest road on the map). It never over-estimates, so A* stays optimal.
    """
    if goal == HEURISTIC_GOAL:
        return heuristic, "From algorithms.py"

    cheapest_road = min(d for roads in delivery_map.values() for d in roads.values())
    hops = {goal: 0}
    queue = deque([goal])
    while queue:
        node = queue.popleft()
        for neighbor in delivery_map[node]:
            if neighbor not in hops:
                hops[neighbor] = hops[node] + 1
                queue.append(neighbor)
    h = {node: hops.get(node, 0) * cheapest_road for node in delivery_map}
    return h, f"Auto: stops to goal x {cheapest_road}"


def call_algorithm(key, start, goal, h):
    """Run one algorithm and return (path, explored, explored_order)."""
    if key == "bfs":
        return bfs(start, goal)
    if key == "dfs":
        return dfs(start, goal)
    if key == "ucs":
        return ucs(start, goal)
    if key == "greedy":
        path, _cost, explored, order = greedy(start, goal, h)
        return path, explored, order
    if key == "astar":
        path, _cost, explored, order = astar(start, goal, h)
        return path, explored, order
    raise ValueError(f"Unknown algorithm: {key}")


def run_one(key, start, goal):
    h, h_source = heuristic_for(goal)

    # Run many times and take the average, because one run is too fast to measure.
    repeats = 300
    t0 = time.perf_counter()
    for _ in range(repeats):
        path, explored, order = call_algorithm(key, start, goal, h)
    elapsed_us = (time.perf_counter() - t0) / repeats * 1_000_000

    cost = calculate_cost(path) if path else None
    best_path, _, _ = ucs(start, goal)  # UCS always gives the cheapest cost
    best_cost = calculate_cost(best_path) if best_path else None

    info = ALGORITHMS[key]
    return {
        "key": key,
        **info,
        "found": path is not None,
        "path": path or [],
        "cost": cost,
        "best_cost": best_cost,
        "optimal_this_run": path is not None and cost == best_cost,
        "explored": explored,
        "explored_order": order,
        "time_us": round(elapsed_us, 2),
        "heuristic": h if info["family"] == "Informed" else None,
        "heuristic_source": h_source if info["family"] == "Informed" else None,
    }


def read_request():
    data = request.get_json(silent=True) or {}
    start = data.get("start")
    goal = data.get("goal")
    if start not in delivery_map or goal not in delivery_map:
        return None, None, (jsonify({"error": "Unknown start or goal"}), 400)
    return start, goal, None


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/graph")
def api_graph():
    edges = []
    seen = set()
    for a, roads in delivery_map.items():
        for b, dist in roads.items():
            pair = tuple(sorted((a, b)))
            if pair not in seen:
                seen.add(pair)
                edges.append({"from": a, "to": b, "cost": dist})
    return jsonify(
        {
            "nodes": [{"id": n, "x": positions[n][0], "y": positions[n][1]} for n in delivery_map],
            "edges": edges,
            "algorithms": ALGORITHMS,
            "default_start": "Restaurant - Sheikh Zayed",
            "default_goal": HEURISTIC_GOAL,
        }
    )


@app.route("/api/run", methods=["POST"])
def api_run():
    start, goal, error = read_request()
    if error:
        return error
    key = (request.get_json(silent=True) or {}).get("algorithm")
    if key not in ALGORITHMS:
        return jsonify({"error": "Unknown algorithm"}), 400
    return jsonify(run_one(key, start, goal))


@app.route("/api/compare", methods=["POST"])
def api_compare():
    start, goal, error = read_request()
    if error:
        return error
    return jsonify([run_one(key, start, goal) for key in ALGORITHMS])


if __name__ == "__main__":
    app.run(debug=True, port=5000)
