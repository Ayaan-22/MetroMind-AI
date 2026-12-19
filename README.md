# MetroMind AI

[![Live Demo](https://img.shields.io/badge/Live%20Demo-ayaan--22.github.io%2FMetroMind--AI-a7c7ff?style=for-the-badge&logo=github&logoColor=0b111c&labelColor=111a2a)](https://ayaan-22.github.io/MetroMind-AI/)
[![CI / CD](https://img.shields.io/github/actions/workflow/status/Ayaan-22/MetroMind-AI/deploy.yml?branch=main&style=for-the-badge&label=Build%20%26%20Deploy&logo=githubactions)](https://github.com/Ayaan-22/MetroMind-AI/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)

> 🚀 **Live Demo:** Try the interactive simulator in your browser at **[https://ayaan-22.github.io/MetroMind-AI/](https://ayaan-22.github.io/MetroMind-AI/)**

MetroMind is a browser simulator for pathfinding and reinforcement learning. Replay a search on the same map in **2D Grid Lab** and **3D City Studio**, then open either simulator to edit the map, compare algorithms, or train a Q-learning agent.

## Explore the dashboard

- **Replay a route.** Choose one of nine algorithms and select **Replay search** to watch the search unfold across a 2D grid and a live 3D model of Downtown.
- **Explore the city.** Drag to orbit, cycle through dusk, night, and day, or pause scene motion. When WebGL is unavailable, the dashboard shows a City Studio screenshot alongside the 2D replay.
- **Read the results.** The dashboard reports visited cells, route waypoints, and weighted cost. Theta* can connect distant waypoints in a single segment. The **Algorithm capabilities** table compares search strategies, path guarantees, and replanning behavior.

## Choose an edition

| Edition | What you can do | Live Demo | Standalone File | Source |
| --- | --- | --- | --- | --- |
| **2D Grid Lab** | Draw walls and weighted terrain, step through search history, and compare routes and explored cells on a flat grid. | [Launch 2D](https://ayaan-22.github.io/MetroMind-AI/metromind-2d.html) | [metromind-2d.html](metromind-2d.html) | [Grid Lab guide](2d/README.md) |
| **3D City Studio** | Orbit a procedural city, build streets and adjust elevation in **Free Build**, and inspect routes and live search metrics. | [Launch 3D](https://ayaan-22.github.io/MetroMind-AI/metromind-3d.html) | [metromind-3d.html](metromind-3d.html) | [City Studio guide](3d/README.md) |

The dashboard and both editions share ten selectable appearances: Daylight (the default), Blue Hour, Graphite, OLED Black, Forest, Sunset, Aurora, Ocean, Paper, and Mist. Open **Theme** in the header to preview a palette, or follow your system appearance. The choice is remembered in browser storage and shared by the pages served from the same origin. City lighting remains a separate control.

### Downtown rush hour

Use **Downtown traffic** on the dashboard to compare **Clear**, **Building**, and **Peak**. The two previews replay the same trip. **Open Grid Lab** and **Open City Studio** carry the selected phase into the editable simulator, where changing the phase recalculates the route. You can also load **Downtown rush hour** from Grid Lab’s **Tools** or City Studio’s **Maps**.

Central Avenue has a 50 km/h speed limit and two signalized intersections. Side streets are modeled at 30 km/h. The scenario uses 75 m blocks and adds estimated signal and queue delays to the travel cost. At peak, A* finds a longer route that arrives sooner than staying on the avenue under the same traffic conditions. Amber marks show the queue approaches. The times are simulated snapshots.

<details>
<summary><strong>Recorded demo · 2D Grid Lab</strong></summary>

[![A* explores a corridor maze and traces a route from start to goal](docs/media/grid-lab.webp)](docs/media/grid-lab.webp)

</details>

<details>
<summary><strong>Recorded demo · 3D City Studio</strong></summary>

[![City Studio orbits a completed route through Downtown at dusk with Insights open](docs/media/city-studio.webp)](docs/media/city-studio.webp)

</details>

## Run locally

Download either standalone HTML file and open it in a modern browser. Each file includes its styles and application code. City Studio requires WebGL.

To use the landing dashboard locally, clone or download the repository and open [index.html](index.html) with its adjacent assets. To serve the repository over HTTP, run this command from its root.

```powershell
python -m http.server 8000
```

Open the [landing dashboard](http://localhost:8000/), [2D Grid Lab source](http://localhost:8000/2d/), or [3D City Studio source](http://localhost:8000/3d/).

## What you can try

- **Compare all nine searches.** Run A*, Dijkstra, bidirectional search, BFS, DFS, greedy best-first, Jump Point Search, Theta*, and D* Lite against the same map.
- **Change route costs.** Paint highways (0.5×), traffic (3×), or mud (10×). City Studio also models additional uphill cost.
- **Reroute with D* Lite.** Run a route in either simulator, then block a street or change a terrain cost to watch the search repair it.
- **Train a Q-learning agent.** Follow rewards and inspect the learned policy. City Studio can also show Q-values as columns above the map.
- **Inspect and export a run.** Pause or step through search history, download run statistics as CSV, and export map layouts as JSON.

### Simulator shortcuts

| Key | Action |
| --- | --- |
| `Space` | Start or pause search |
| `X` | Compare algorithms |
| `S` / `B` | Step forward or backward |
| `R` | Reset the route |
| `G` | Focus on the map |
| `?` | Open the edition’s shortcut guide |

## Develop and rebuild

Edit [theme.css](theme.css) and [theme.js](theme.js) at the repository root to change shared styles or appearance presets. Each simulator build copies the shared files into its source tree and embeds them in the standalone HTML. Rebuild both editions after a shared theme change.

Edit [rush-hour.js](3d/js/rush-hour.js) to change the Downtown street plan or delay model. The dashboard and City Studio load it directly. Grid Lab’s build copies it into the 2D source tree and bundles it into the offline edition.

Run the City Studio build and tests from the repository root.

```powershell
node 3d/scripts/build.cjs
node 3d/scripts/build.cjs --check
node --test 3d/tests/*.test.cjs
```

Use Node.js 22 or later for the Grid Lab build and tests.

```powershell
cd 2d
npm ci
npm run build
npm run check:parity
npm test
```

See the [3D build guide](3d/README.md#edit-and-rebuild) and [2D build guide](2d/README.md#keep-both-editions-synchronized) for source layouts and test coverage.

## Roadmap

- [x] D* Lite dynamic replanning
- [x] 3D City Studio with a standalone offline build
- [ ] Multi-agent coordination and collision avoidance
- [ ] GIS data ingestion for real-world maps

See [ROADMAP.md](ROADMAP.md) for details.
