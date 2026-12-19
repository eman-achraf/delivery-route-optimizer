# Delivery Route Optimizer

A web-based project that explores different search algorithms for finding delivery routes on a map of Cairo.

The project uses five search algorithms: BFS, DFS, UCS, Greedy Best-First Search, and A*. It also provides a visual representation of how each algorithm explores the map and finds a route.

## Algorithms

The project implements the following search algorithms:

- **Breadth-First Search (BFS):** Explores nodes level by level.
- **Depth-First Search (DFS):** Explores one path as far as possible before backtracking.
- **Uniform Cost Search (UCS):** Expands the node with the lowest accumulated path cost.
- **Greedy Best-First Search:** Uses a heuristic to choose the next node.
- **A* Search:** Combines the actual path cost with a heuristic to find a route.

## Features

- Interactive map with selectable start and destination points.
- Visual animation showing the order in which locations are explored.
- Step-by-step visualization of the search process.
- Display of route cost, explored nodes, number of stops, and execution time.
- Comparison between all five algorithms.
- Results table and charts for comparing algorithm performance.
- Final route visualization on the map.

## Technologies Used

- Python
- Flask
- HTML
- CSS
- JavaScript

## Project Structure

```text
delivery_route_web/
│
├── algorithms.py
├── app.py
├── requirements.txt
│
├── templates/
│   └── index.html
│
├── static/
│   ├── style.css
│   └── app.js
│
└── screenshots/
```

## Screenshots

### Main Interface
![Home Page](screenshots/0_home.png)

### A* Search
![A* Exploring](screenshots/1_astar_exploring.png)

### Route Found
![Route Found](screenshots/2_astar_route_found.png)

### Algorithm Comparison
![Compare All](screenshots/4_compare_all.png)

## Running the Project Locally

Make sure Python 3 is installed.

**1. Clone the repository**

```bash
git clone https://github.com/eman-achraf/delivery-route-optimizer.git
```

**2. Open the project folder**

```bash
cd delivery-route-optimizer
```

**3. Create a virtual environment**

```bash
python3 -m venv venv
```

**4. Activate it**

```bash
source venv/bin/activate
```

**5. Install the required packages**

```bash
pip install -r requirements.txt
```

**6. Run the application**

```bash
python app.py
```

**7. Open the application**

Visit:

```text
http://127.0.0.1:5000
```

To stop the server, press `Ctrl + C` in the terminal.

## Notes

The heuristic values in `algorithms.py` are defined specifically for New Cairo.

For other destinations, the application uses a fallback heuristic calculated in `app.py`.
