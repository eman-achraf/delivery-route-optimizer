// =========================================================
// Delivery Route Optimizer - front end
// Talks to the Flask server, then animates the result on an SVG map.
// =========================================================

const SVG_NS = "http://www.w3.org/2000/svg";
const ABBR = {
  "Restaurant - Sheikh Zayed": "R",
  "Sheikh Zayed": "SZ",
  "6th of October": "6O",
  "Mall of Arabia": "MA",
  "Smart Village": "SV",
  "Mohandessin": "MO",
  "New Cairo - Tagamoa": "NC",
};
const ALGO_COLORS = {
  bfs: "#5b9dff", dfs: "#ff6fb5", ucs: "#22e6a8", greedy: "#ffb020", astar: "#a78bfa",
};
const SPEEDS = { 1: [1400, "Slow"], 2: [1000, "Calm"], 3: [700, "Normal"], 4: [420, "Fast"], 5: [200, "Turbo"] };

const state = {
  graph: null,
  algo: "astar",
  start: null,
  goal: null,
  runId: 0,      // lets us cancel an old animation when a new one starts
  courierRaf: null,
};

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const delay = () => SPEEDS[$("speed").value][0];

// ---------- map coordinates ----------
const px = (n) => 110 + ((n.x - 0.10) / 0.80) * 780;
const py = (n) => 95 + ((n.y - 0.18) / 0.62) * 410;
const nodeById = (id) => state.graph.nodes.find((n) => n.id === id);

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
const edgeKey = (a, b) => [a, b].sort().join("|");

// ---------- draw the map once ----------
function drawMap() {
  const edgesLayer = $("edgesLayer");
  const weightsLayer = $("weightsLayer");
  const nodesLayer = $("nodesLayer");

  for (const e of state.graph.edges) {
    const a = nodeById(e.from), b = nodeById(e.to);
    el("line", {
      x1: px(a), y1: py(a), x2: px(b), y2: py(b),
      class: "edge", "data-key": edgeKey(e.from, e.to),
    }, edgesLayer);

    const w = el("g", { class: "weight", "data-key": edgeKey(e.from, e.to) }, weightsLayer);
    const mx = (px(a) + px(b)) / 2, my = (py(a) + py(b)) / 2;
    el("circle", { cx: mx, cy: my, r: 15 }, w);
    el("text", { x: mx, y: my }, w).textContent = e.cost;
  }

  for (const n of state.graph.nodes) {
    const x = px(n), y = py(n);
    const g = el("g", { class: "node", "data-id": n.id }, nodesLayer);
    el("circle", { class: "halo", cx: x, cy: y, r: 36 }, g);
    el("circle", { class: "body", cx: x, cy: y, r: 24 }, g);
    el("text", { class: "abbr", x, y }, g).textContent = ABBR[n.id] || n.id[0];

    // name label under the node
    const labelW = n.id.length * 7.6 + 20;
    el("rect", { class: "label-bg", x: x - labelW / 2, y: y + 33, width: labelW, height: 24, rx: 8 }, g);
    el("text", { class: "label", x, y: y + 45 }, g).textContent = n.id;

    // visit order badge
    const o = el("g", { class: "order" }, g);
    el("circle", { cx: x + 20, cy: y - 20, r: 11 }, o);
    el("text", { x: x + 20, y: y - 20, class: "order-num" }, o);

    // heuristic value (for Greedy / A*)
    const h = el("g", { class: "hval" }, g);
    el("rect", { x: x - 74, y: y - 50, width: 46, height: 22, rx: 7 }, h);
    el("text", { x: x - 51, y: y - 39 }, h);

    // START / GOAL tag
    const t = el("g", { class: "tagpill", opacity: 0 }, g);
    el("rect", { x: x - 26, y: y - 56, width: 52, height: 18, rx: 6 }, t);
    el("text", { x, y: y - 47 }, t);

    g.addEventListener("click", (ev) => {
      if (ev.shiftKey) setRoute(n.id, state.goal);
      else setRoute(state.start, n.id);
    });
  }
}

function nodeG(id) { return document.querySelector(`.node[data-id="${CSS.escape(id)}"]`); }

// ---------- start / goal ----------
function setRoute(start, goal) {
  if (start === goal) return;
  state.start = start;
  state.goal = goal;
  $("startSelect").value = start;
  $("goalSelect").value = goal;
  resetMap();
}

function paintStartGoal() {
  document.querySelectorAll(".node").forEach((g) => {
    const id = g.dataset.id;
    g.classList.toggle("start", id === state.start);
    g.classList.toggle("goal", id === state.goal);
    const tag = g.querySelector(".tagpill");
    const isS = id === state.start, isG = id === state.goal;
    tag.setAttribute("opacity", isS || isG ? 1 : 0);
    tag.querySelector("rect").setAttribute("fill", isS ? "#22e6a8" : "#ff5c8a");
    tag.querySelector("text").textContent = isS ? "START" : isG ? "GOAL" : "";
  });
}

// ---------- reset ----------
function resetMap() {
  state.runId++;
  cancelAnimationFrame(state.courierRaf);
  $("routeLayer").innerHTML = "";
  $("courierLayer").innerHTML = "";
  document.querySelectorAll(".node").forEach((g) => g.classList.remove("visited", "current", "onroute"));
  document.querySelectorAll(".edge").forEach((e) => e.classList.remove("checking"));
  document.querySelectorAll(".weight").forEach((w) => w.classList.remove("on"));
  $("map").classList.remove("show-h");
  paintStartGoal();
  setStatus("Ready", "");
  $("runBtn").disabled = false;
}

function setStatus(text, mode) {
  $("statusText").textContent = text;
  $("status").className = "status " + (mode || "");
}

// ---------- algorithm picker + info ----------
function buildAlgoPicker() {
  const grid = $("algoGrid");
  for (const [key, a] of Object.entries(state.graph.algorithms)) {
    const b = document.createElement("button");
    b.className = "algo" + (key === state.algo ? " active" : "");
    b.dataset.key = key;
    b.innerHTML = `<b>${a.name}</b><small>${a.family}</small>`;
    b.onclick = () => {
      state.algo = key;
      document.querySelectorAll(".algo").forEach((x) => x.classList.toggle("active", x.dataset.key === key));
      renderInfo();
    };
    grid.appendChild(b);
  }
  renderInfo();
}

function renderInfo() {
  const a = state.graph.algorithms[state.algo];
  $("infoCard").innerHTML = `
    <span class="tag">${a.family.toUpperCase()}</span>
    <h3>${a.full_name}</h3>
    <p>${a.idea}</p>
    <dl>
      <dt>Data structure</dt><dd>${a.structure}</dd>
      <dt>Complete</dt><dd>${a.complete ? "Yes" : "No"}</dd>
      <dt>Optimal</dt><dd>${a.optimal_theory}</dd>
      <dt>Time</dt><dd class="mono">${a.time}</dd>
      <dt>Space</dt><dd class="mono">${a.space}</dd>
    </dl>`;
}

// ---------- API ----------
async function api(url, body) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

// ---------- results panel ----------
function clearResults(r) {
  $("resultAlgo").textContent = r ? r.name : "—";
  ["statCost", "statExplored", "statStops", "statTime"].forEach((id) => ($(id).textContent = "—"));
  $("badges").innerHTML = "";
  $("pathView").innerHTML = `<span class="muted">Searching…</span>`;
  $("log").innerHTML = "";
}

function countUp(id, to, decimals = 0) {
  const start = performance.now(), dur = 700;
  const tick = (t) => {
    const p = Math.min(1, (t - start) / dur);
    const v = to * (1 - Math.pow(1 - p, 3));
    $(id).textContent = v.toFixed(decimals);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function addLog(html, cls = "") {
  const li = document.createElement("li");
  if (cls) li.className = cls;
  li.innerHTML = html;
  $("log").appendChild(li);
  $("log").scrollTop = $("log").scrollHeight;
}

function showFinal(r) {
  if (r.found) {
    countUp("statCost", r.cost);
    countUp("statStops", r.path.length - 1);
  } else {
    $("statCost").textContent = "∞";
    $("statStops").textContent = "0";
  }
  countUp("statExplored", r.explored);
  countUp("statTime", r.time_us, 1);

  const b = [];
  b.push(`<span class="badge ${r.found ? "yes" : "no"}">${r.found ? "✓ Route found" : "✗ No route"}</span>`);
  b.push(`<span class="badge ${r.complete ? "yes" : "no"}">${r.complete ? "✓" : "✗"} Complete</span>`);
  b.push(`<span class="badge ${r.optimal_this_run ? "yes" : "no"}">${r.optimal_this_run ? "✓ Optimal this run" : `✗ Not optimal (best = ${r.best_cost})`}</span>`);
  if (r.heuristic_source) b.push(`<span class="badge neutral">h(n): ${r.heuristic_source}</span>`);
  $("badges").innerHTML = b.join("");

  if (!r.found) {
    $("pathView").innerHTML = `<span class="muted">No route between these places.</span>`;
    return;
  }
  const edges = state.graph.edges;
  const cost = (a, c) => edges.find((e) => edgeKey(e.from, e.to) === edgeKey(a, c)).cost;
  $("pathView").innerHTML = r.path
    .map((p, i) => {
      const chip = `<span class="chip" style="animation-delay:${i * 80}ms">${p}</span>`;
      return i === 0 ? chip : `<span class="arrow">→<b>${cost(r.path[i - 1], p)}</b></span>${chip}`;
    })
    .join("");
}

// ---------- the main animation ----------
async function run() {
  resetMap();
  const myRun = state.runId;
  $("runBtn").disabled = true;

  let r;
  try {
    r = await api("/api/run", { algorithm: state.algo, start: state.start, goal: state.goal });
  } catch (err) {
    setStatus("Error: " + err.message, "");
    $("runBtn").disabled = false;
    return;
  }
  clearResults(r);

  // show heuristic values for informed search
  if (r.heuristic) {
    $("map").classList.add("show-h");
    for (const [id, v] of Object.entries(r.heuristic)) {
      nodeG(id).querySelector(".hval text").textContent = `h=${v}`;
    }
  }

  addLog(`<span class="n">0</span><div><b>${r.full_name}</b> starts at <b>${state.start}</b>
    <span class="sub">Looking for <b>${state.goal}</b> using a ${r.structure}.</span></div>`);

  // 1) explore nodes one by one
  const map = state.graph.edges;
  for (let i = 0; i < r.explored_order.length; i++) {
    if (myRun !== state.runId) return;
    const id = r.explored_order[i];
    const g = nodeG(id);
    setStatus(`Exploring ${i + 1} / ${r.explored_order.length} · ${id}`, "running");
    g.classList.add("current");

    const neighbors = map
      .filter((e) => e.from === id || e.to === id)
      .map((e) => ({ id: e.from === id ? e.to : e.from, cost: e.cost, key: edgeKey(e.from, e.to) }));
    neighbors.forEach((n) => document.querySelector(`.edge[data-key="${CSS.escape(n.key)}"]`).classList.add("checking"));

    const hText = r.heuristic ? ` · h = ${r.heuristic[id]}` : "";
    const nText = id === state.goal
      ? "This is the goal!"
      : "Neighbors: " + neighbors.map((n) => `${n.id} (${n.cost})`).join(", ");
    addLog(`<span class="n">${i + 1}</span><div>Explore <b>${id}</b>${hText}<span class="sub">${nText}</span></div>`);

    await sleep(delay());
    if (myRun !== state.runId) return;

    neighbors.forEach((n) => document.querySelector(`.edge[data-key="${CSS.escape(n.key)}"]`).classList.remove("checking"));
    g.classList.remove("current");
    g.classList.add("visited");
    g.querySelector(".order-num").textContent = i + 1;
  }

  // 2) draw the final route
  if (r.found) {
    setStatus(`Route found · cost ${r.cost} km`, "done");
    addLog(`<span class="n">✓</span><div><b>Goal reached!</b>
      <span class="sub">Route: ${r.path.join(" → ")} · cost ${r.cost}</span></div>`, "goal-li");
    await drawRoute(r.path, myRun);
    if (myRun !== state.runId) return;
    startCourier(r.path, myRun);
  } else {
    setStatus("No route found", "");
    addLog(`<span class="n">✗</span><div><b>No route</b><span class="sub">All reachable places were explored.</span></div>`, "fail-li");
  }

  showFinal(r);
  $("runBtn").disabled = false;
}

async function drawRoute(path, myRun) {
  const layer = $("routeLayer");
  for (let i = 0; i < path.length; i++) {
    if (myRun !== state.runId) return;
    nodeG(path[i]).classList.add("onroute");
    if (i === 0) continue;
    const a = nodeById(path[i - 1]), b = nodeById(path[i]);
    const line = el("line", { x1: px(a), y1: py(a), x2: px(b), y2: py(b), class: "route-line" }, layer);
    // vertical lines have a zero-width bounding box, so a gradient would be invisible
    if (Math.abs(px(a) - px(b)) < 2) line.classList.add("grad-v");
    const len = Math.hypot(px(b) - px(a), py(b) - py(a));
    line.style.strokeDasharray = len;
    line.style.strokeDashoffset = len;
    line.getBoundingClientRect();
    line.style.transition = `stroke-dashoffset ${Math.max(250, delay() * 0.6)}ms ease`;
    line.style.strokeDashoffset = 0;
    document.querySelector(`.weight[data-key="${CSS.escape(edgeKey(path[i - 1], path[i]))}"]`).classList.add("on");
    await sleep(Math.max(250, delay() * 0.6));
  }
}

// a glowing "delivery" dot that drives along the route again and again
function startCourier(path, myRun) {
  if (path.length < 2) return;
  const layer = $("courierLayer");
  const c = el("g", { class: "courier", filter: "url(#glow)" }, layer);
  const ring = el("circle", { class: "ring", r: 14 }, c);
  el("circle", { class: "core", r: 7 }, ring.parentNode);
  const pts = path.map((id) => [px(nodeById(id)), py(nodeById(id))]);
  const segs = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    segs.push(l);
    total += l;
  }
  const speed = 0.35; // px per ms
  const loop = total / speed + 900;
  const t0 = performance.now();
  const step = (t) => {
    if (myRun !== state.runId) return;
    let d = Math.min(((t - t0) % loop) * speed, total);
    let i = 0;
    while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const k = segs[i] ? d / segs[i] : 0;
    const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k;
    const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k;
    c.setAttribute("transform", `translate(${x},${y})`);
    state.courierRaf = requestAnimationFrame(step);
  };
  state.courierRaf = requestAnimationFrame(step);
}

// ---------- compare all ----------
async function compareAll() {
  const body = $("compareBody");
  body.className = "compare-empty";
  body.innerHTML = `<span class="muted">Running all five algorithms…</span>`;
  $("compare").scrollIntoView({ behavior: "smooth", block: "start" });

  let rows;
  try {
    rows = await api("/api/compare", { start: state.start, goal: state.goal });
  } catch (err) {
    body.innerHTML = `<span class="muted">Error: ${err.message}</span>`;
    return;
  }
  $("compareSub").textContent = `From ${state.start} to ${state.goal}`;

  const found = rows.filter((r) => r.found);
  const minCost = Math.min(...found.map((r) => r.cost));
  const minExp = Math.min(...rows.map((r) => r.explored));
  const minTime = Math.min(...rows.map((r) => r.time_us));

  const table = `
    <table>
      <thead><tr><th>Algorithm</th><th>Route</th><th>Cost</th><th>Explored</th><th>Time (µs)</th><th>Optimal</th></tr></thead>
      <tbody>
        ${rows.map((r) => `
          <tr class="row" data-key="${r.key}" title="Click to replay on the map">
            <td><div class="aname"><i style="background:${ALGO_COLORS[r.key]}"></i><div>${r.name}<small>${r.family}</small></div></div></td>
            <td class="mini-path">${r.found ? r.path.map((p) => ABBR[p]).join(" → ") : "—"}</td>
            <td class="num ${r.cost === minCost ? "best" : ""}">${r.found ? r.cost : "∞"}</td>
            <td class="num ${r.explored === minExp ? "best" : ""}">${r.explored}</td>
            <td class="num ${r.time_us === minTime ? "best" : ""}">${r.time_us.toFixed(1)}</td>
            <td>${r.optimal_this_run ? '<span class="ok">✓ Yes</span>' : '<span class="bad">✗ No</span>'}</td>
          </tr>`).join("")}
      </tbody>
    </table>`;

  const chart = (title, field, fmt = (v) => v) => {
    const max = Math.max(...rows.map((r) => r[field] || 0)) || 1;
    return `<div class="chart"><h4>${title}</h4>${rows.map((r) => `
      <div class="bar-row"><span class="lbl">${r.name}</span>
        <div class="bar-track"><div class="bar" data-w="${((r[field] || 0) / max) * 100}" style="background:${ALGO_COLORS[r.key]}"></div></div>
        <span class="val">${r[field] == null ? "∞" : fmt(r[field])}</span></div>`).join("")}</div>`;
  };

  const optimal = rows.filter((r) => r.optimal_this_run).map((r) => r.name);
  const ucs = rows.find((r) => r.key === "ucs"), astar = rows.find((r) => r.key === "astar");
  let verdict = `<b>${optimal.join(", ")}</b> found the cheapest route (cost <b>${minCost}</b>).`;
  if (astar && ucs && astar.optimal_this_run && astar.explored < ucs.explored) {
    verdict += ` A* explored <b>${astar.explored}</b> places while UCS explored <b>${ucs.explored}</b>: the heuristic saved <b>${ucs.explored - astar.explored}</b> ${ucs.explored - astar.explored === 1 ? "step" : "steps"}.`;
  }
  const notOpt = rows.filter((r) => r.found && !r.optimal_this_run);
  if (notOpt.length) verdict += ` ${notOpt.map((r) => `${r.name} (cost ${r.cost})`).join(", ")} found a route, but not the cheapest one.`;

  body.className = "";
  body.innerHTML = `
    <div class="compare-grid">
      <div>${table}<div class="verdict">${verdict}</div></div>
      <div class="charts">
        ${chart("Total cost (lower is better)", "cost")}
        ${chart("Nodes explored (lower is better)", "explored")}
        ${chart("Run time µs (lower is better)", "time_us", (v) => v.toFixed(1))}
      </div>
    </div>`;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => body.querySelectorAll(".bar").forEach((b) => (b.style.width = b.dataset.w + "%")))
  );

  body.querySelectorAll("tr.row").forEach((tr) =>
    tr.addEventListener("click", () => {
      document.querySelector(`.algo[data-key="${tr.dataset.key}"]`).click();
      window.scrollTo({ top: 0, behavior: "smooth" });
      run();
    })
  );
}

// ---------- startup ----------
async function init() {
  state.graph = await api("/api/graph");
  state.start = state.graph.default_start;
  state.goal = state.graph.default_goal;

  for (const id of ["startSelect", "goalSelect"]) {
    $(id).innerHTML = state.graph.nodes.map((n) => `<option>${n.id}</option>`).join("");
  }
  $("startSelect").onchange = (e) => {
    if (e.target.value === state.goal) setRoute(e.target.value, state.start);
    else setRoute(e.target.value, state.goal);
  };
  $("goalSelect").onchange = (e) => {
    if (e.target.value === state.start) setRoute(state.goal, e.target.value);
    else setRoute(state.start, e.target.value);
  };
  $("swapBtn").onclick = () => setRoute(state.goal, state.start);
  $("speed").oninput = () => ($("speedLabel").textContent = SPEEDS[$("speed").value][1]);
  $("runBtn").onclick = run;
  $("compareBtn").onclick = compareAll;
  $("compareBtn2").onclick = compareAll;
  $("resetBtn").onclick = () => { resetMap(); clearResults(); $("pathView").innerHTML = `<span class="muted">Press “Find route” to start.</span>`; };

  drawMap();
  buildAlgoPicker();
  setRoute(state.start, state.goal);
}

init();
