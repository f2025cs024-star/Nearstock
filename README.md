# NearStock

NearStock helps households check the closest neighborhood shop's reported stock and find the closest stocked alternative. It is a C++17 data structures and algorithms project with a responsive Buyer and Seller dashboard.

## Run on Windows

Extract the portable Windows x64 ZIP using **Extract All**. In VS Code, open the extracted folder containing `NearStock.exe`, `data`, and `web`. Run the following in the PowerShell terminal, or open `NearStock.exe` from File Explorer.

```powershell
.\NearStock.exe
```

The executable starts the C++ server on a free localhost port and opens the default browser. If needed, open the URL printed in the terminal. Keep the terminal running while using the app. The portable package requires Windows 10 or 11 on x64 and works offline after extraction. No WSL, VS Code extension, or C++ compiler is required.

## Build and run from source

Open a terminal in the project folder. Use Linux, macOS, or Windows Subsystem for Linux with a C++17 compiler, GNU Make, and the zip command. The test suite and optional dataset generator use Python 3.

```sh
make run
```

Open http://127.0.0.1:3000 and choose **Buyer** or **Seller**. The C++ server runs both the API and the dashboard. The app works offline after extraction.

Use `make run PORT=3100` if port 3000 is in use. Run `make test` to check the API and the datasets with temporary state files.

To build the Windows portable ZIP on Linux, run `make windows` with a MinGW-w64 x64 compiler. Set `WINDOWS_CXX` to the path of the compiler if it has a different name. The result is `web/NearStock-Windows-x64.zip`.

## Lahore dataset & interactive maps

The default dataset covers **34 Lahore localities**, **136 selectable locations with real GPS coordinates**, **156 road links**, **102 Lahore shops**, **130 products**, and **2,735 inventory listings**. Areas include Johar Town, Gulberg III, Model Town, Ichhra, Anarkali, the Walled City, Shahdara, Lahore Cantt, Askari X, DHA phases 3, 5 and 6, Bahria Town, and Lake City. Products span groceries, dairy, produce, cleaning, personal care, baby supplies, first aid, stationery, kitchen goods, electronics, hardware, and pet supplies.

### Interactive map visualization

- **Powered by C++ DSA:** Every shortest path, road distance, turn-by-turn route step, shop ranking, and nearest-location lookup is calculated strictly in C++ (`src/nearstock.cpp`).
- **Lightweight visual map:** Displays the C++ road graph and Dijkstra routes directly on interactive OpenStreetMap / Satellite tiles (with full-screen mode, Full Lahore overview, live GPS / click-to-pin via the C++ 2D KD-Tree, and an automatic offline canvas fallback).

### Try both roles

1. Choose **Buyer** and search for **AA Batteries** from **Expo Centre** in **Johar Town**. **Al-Fatah Johar Town** is the closest listing at 250 m and reports zero. **G1 Hardware & Electric Store** is the closest in-stock alternative at 650 m.
2. Use **Switch role**, choose **Seller**, and select **Al-Fatah Johar Town**. Edit AA Batteries and save a positive quantity. In the Buyer dashboard, the shop now appears first with stock.
3. Restart the app and repeat the search. The saved stock remains available. Switch the starting point to another Lahore locality or try **Milk 1 L**, **Bread**, or **First Aid Kit**.

To run the original smaller neighborhood dataset, use `make run DATA=data`. Each dataset has its own state file. To start a separate Lahore session from the seed, use `make run STATE=data/lahore/practice.csv`. Use a single server for each state file.

## Files in this package

| Location | Purpose |
| --- | --- |
| `src/nearstock.hpp`, `src/nearstock.cpp` | Reusable C++ catalog, trie, inventory, shortest-path routing, and CSV persistence. |
| `src/main.cpp` | HTTP API and static dashboard server. |
| `web/` | Responsive dashboard, map renderer, icons, fonts, and favicon. |
| `data/lahore/area.csv` | Lahore display name, default starting point ID, and schematic map style. |
| `data/lahore/localities.csv`, `catalog.csv`, `connectors.csv` | Editable inputs for the Lahore dataset. |
| `data/lahore/nodes.csv`, `roads.csv`, `seed.csv` | Generated starting points, weighted road graph, and fictional shop inventory. |
| `data/nodes.csv`, `roads.csv`, `seed.csv` | Original Gulshan Colony sample dataset. |
| `tools/generate_lahore.py` | Regenerates the Lahore dataset from its editable inputs. |
| `tests/api_test.py` | API, routing, data coverage, and save/reload tests. |
| `third_party/` | Bundled HTTP and JSON headers and third-party licenses. |

After editing a Lahore input CSV, run `python3 tools/generate_lahore.py`. A server with an existing `state.csv` will keep using that saved snapshot. To preview the regenerated seed, run with a new `STATE` filename. The download contains the seed inventory and excludes saved seller edits.

## C++ data structures

| Component | Purpose |
| --- | --- |
| Trie | Finds normalized name prefixes and keeps digits, spaces, and punctuation in product names. |
| 2D KD-Tree | Partitions Lahore node `(lat, lng)` coordinates recursively with spherical lower-bound pruning to find the nearest road-graph node in `O(log V)` average time. |
| Hash indexes | Finds a product's inventory and provides average constant-time access to a specific shop's listing. |
| Weighted adjacency list | Represents two-way roads with positive integer weights in meters. |
| Dijkstra with a min-heap | Finds the shortest graph paths within the buyer's road-distance radius. Parent links reconstruct each route. |
| Ranking min-heap | Orders stocked alternatives by distance, price, and stable shop ID. The closest listing also reports out-of-stock or unconfirmed status. |

Trie lookup visits one branch per normalized input byte before traversing matching suggestions. On a simple road graph, Dijkstra runs in `O((V + E) log V)`. Filtering scans the selected product's `P` listings. Ranking costs up to `O(P log P)`, plus path reconstruction for returned routes. Each update saves a full CSV snapshot in time proportional to the dataset size.

The `nearstock::Market` class is independent of HTTP and the dashboard. Another C++ project can call `search(product, start, radius)`, or a separate frontend can call the HTTP API. The Seller dashboard is a demo role selector. An actual rollout would need authenticated seller accounts, verified local shop data, and a real road network.

## HTTP API

| Endpoint | Purpose |
| --- | --- |
| GET `/api/bootstrap` | Read dataset metadata, graph, shops, and product catalog. |
| GET `/api/suggestions?q=AA` | Autocomplete products. |
| GET `/api/search?product=1&node=0&radius=2000` | Return the nearest listing and up to five in-stock results with routes. |
| GET `/api/inventory?shop=1` | Read shop inventory. |
| POST `/api/shop` | Save shop details. Set `id` to zero to register. |
| GET `/api/nearest-node?lat=31.47&lng=74.27` | Find the nearest selectable road-graph node using the C++ 2D KD-Tree. |
| POST `/api/inventory` | Add or update a listing. Use `null` for unconfirmed quantity. Prices are integer paisa. |
| DELETE `/api/inventory` | Remove a listing by shop ID and product ID. |
