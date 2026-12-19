from collections import deque
import heapq

# 1. DELIVERY MAP - GRAPH REPRESENTATION


delivery_map = {
    "Restaurant - Sheikh Zayed": {
        "Sheikh Zayed": 4,
        "6th of October": 2
    },
    "Sheikh Zayed": {
        "Restaurant - Sheikh Zayed": 4,
        "Mall of Arabia": 3,
        "Smart Village": 5
    },
    "6th of October": {
        "Restaurant - Sheikh Zayed": 2,
        "Mall of Arabia": 6,
        "Mohandessin": 4
    },
    "Mall of Arabia": {
        "Sheikh Zayed": 3,
        "6th of October": 6,
        "Smart Village": 2,
        "New Cairo - Tagamoa": 7
    },
    "Smart Village": {
        "Sheikh Zayed": 5,
        "Mall of Arabia": 2,
        "New Cairo - Tagamoa": 3
    },
    "Mohandessin": {
        "6th of October": 4,
        "New Cairo - Tagamoa": 5
    },
    "New Cairo - Tagamoa": {
        "Mall of Arabia": 7,
        "Smart Village": 3,
        "Mohandessin": 5
    }
}

positions = {
    "Restaurant - Sheikh Zayed": (0.10, 0.48),
    "Sheikh Zayed": (0.32, 0.18),
    "6th of October": (0.32, 0.78),
    "Mall of Arabia": (0.56, 0.18),
    "Smart Village": (0.58, 0.56),
    "Mohandessin": (0.76, 0.80),
    "New Cairo - Tagamoa": (0.90, 0.42)
}
# 2. SEARCH ALGORITHMS


#______BBBBBFFFFSSSS____

def bfs(start, goal):
    queue = deque([[start]])
    visited =  set()
    explored = 0
    explored_order = []

    while queue:
        path = queue.popleft()
        current = path[-1]

        if current in visited:
            continue

        visited.add(current)
        explored += 1
        explored_order.append(current)

        if current == goal:
            return path, explored, explored_order

        for neighbor in delivery_map[current]:
            if neighbor not in visited:
                queue.append(path + [neighbor])

    return None, explored, explored_order

#___________DFFFFFSSSSSS________

def dfs(start, goal):
    stack = [[start]]
    visited = set()
    explored = 0
    explored_order = []

    while stack:
        path = stack.pop()
        current = path[-1]

        if current in visited:
            continue

        visited.add(current)
        explored += 1
        explored_order.append(current)

        if current == goal:
            return path, explored, explored_order

        for neighbor in reversed(list(delivery_map[current])):
            if neighbor not in visited:
                stack.append(path + [neighbor])

    return None, explored, explored_order

#____________UCCCCSSSSSSS______

def ucs(start, goal):
    priority_queue = [(0, [start])]
    visited = {}
    explored = 0
    explored_order = []

    while priority_queue:
        cost, path = heapq.heappop(priority_queue)
        current = path[-1]

        if current in visited and visited[current] <= cost:
            continue

        visited[current] = cost
        explored += 1
        explored_order.append(current)

        if current == goal:
            return path, explored, explored_order

        for neighbor, distance in delivery_map[current].items():
            new_cost = cost + distance
            new_path = path + [neighbor]
            heapq.heappush(priority_queue, (new_cost, new_path))

    return None, explored, explored_order

#____CALCULATE COST 

def calculate_cost(path):
    total = 0
    for i in range(len(path) - 1):
        current = path[i]
        next_node = path[i + 1]
        total += delivery_map[current][next_node]
    return total

# ______GREEDY BEST-FIRST SEARCH______

def greedy(start, goal, h):
    pq = [(h[start], start, [start], 0)]  # sort by h only
    visited = set()
    explored = 0
    explored_order = []

    while pq:
        _, current, path, cost = heapq.heappop(pq)

        if current == goal:
            return path, cost, explored, explored_order

        if current in visited:
            continue

        visited.add(current)
        explored += 1
        explored_order.append(current)

        for neighbor, distance in delivery_map[current].items():
            if neighbor not in visited:
                heapq.heappush(
                    pq,
                    (h[neighbor], neighbor, path + [neighbor],
                     cost + distance)
                )

    return None, 0, explored, explored_order
# ______A* SEARCH______

def astar(start, goal, h):
    pq = [(h[start], 0, start, [start])]  # f, g, node, path

    best = {start: 0}
    explored = 0
    explored_order = []

    while pq:
        f, g, current, path = heapq.heappop(pq)

        if current == goal:
            return path, g, explored, explored_order

        if g > best.get(current, float('inf')):
            continue

        explored += 1
        explored_order.append(current)

        for neighbor, distance in delivery_map[current].items():

            g2 = g + distance

            if g2 < best.get(neighbor, float('inf')):

                best[neighbor] = g2

                heapq.heappush(
                    pq,
                    (g2 + h[neighbor], g2, neighbor,
                     path + [neighbor])
                )

    return None, 0, explored, explored_order

    
heuristic = {
    "Restaurant - Sheikh Zayed": 8,
    "Sheikh Zayed": 6,
    "6th of October": 5,
    "Mall of Arabia": 4,
    "Smart Village": 2,
    "Mohandessin": 3,
    "New Cairo - Tagamoa": 0
} 
if __name__ == "__main__":
    start = "Restaurant - Sheikh Zayed"
    goal = "New Cairo - Tagamoa"

    greedy_path, greedy_cost, greedy_explored, greedy_order = greedy(
        start, goal, heuristic
    )
    astar_path, astar_cost, astar_explored, astar_order = astar(
        start, goal, heuristic
    )
