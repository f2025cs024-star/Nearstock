# NearStock Lahore — Live Local Shop Stock Finder

**Live Demo:** [https://nearstock-sigma.vercel.app](https://nearstock-sigma.vercel.app/)

NearStock is a hyperlocal live stock-finder web application for **Lahore, Pakistan**. It helps residents check real-time product availability, compare PKR prices across nearby neighborhood stores within **500 m**, and follow accurate street-by-street directions — while giving local shopkeepers a live **Seller Hub** to register their store and manage inventory across devices.

---

## Live Features

- **34 Lahore Neighborhoods & 238 Sub-Area Landmarks:** Verified road-calibrated coverage across Lahore with **102+ neighborhood stores** and **214+ everyday products** (groceries, fresh produce, dairy, meat & poultry, personal care, home cleaning, household, kitchen, first aid, baby care, electronics, hardware, stationery, and pet supplies).
- **Accurate Street Distances & Google Maps Routing:** Real road-following routes and driving times matching Google Maps, with one-tap turn-by-turn navigation.
- **Smart Multi-Keyword Search:** Instant prefix autocomplete, synonym matching, and typo tolerance powered by a custom **Trie** index.
- **Live Seller Hub with Cloud Sync:** Local shopkeepers can pin their store on an interactive mini-map, register new shops, add/edit products, and restock items — synced globally via Upstash Redis on Vercel.
- **Responsive Mobile & Desktop UI:** Liquid Glass design, dark/light themes, GSAP scroll choreography, native mobile bottom tab bar, and installable PWA support.

---

## Explore Live Stock by Lahore Neighborhood

Browse live neighborhood shops and daily essentials directly on [NearStock Lahore](https://nearstock-sigma.vercel.app/):

| Neighborhood | Live Stock Page | Neighborhood | Live Stock Page |
| --- | --- | --- | --- |
| **Johar Town** | [Shops in Johar Town](https://nearstock-sigma.vercel.app/area/johar-town) | **Gulberg III** | [Shops in Gulberg III](https://nearstock-sigma.vercel.app/area/gulberg-iii) |
| **Model Town** | [Shops in Model Town](https://nearstock-sigma.vercel.app/area/model-town) | **Garden Town** | [Shops in Garden Town](https://nearstock-sigma.vercel.app/area/garden-town) |
| **DHA Phase 3** | [Shops in DHA Phase 3](https://nearstock-sigma.vercel.app/area/dha-phase-3) | **DHA Phase 5** | [Shops in DHA Phase 5](https://nearstock-sigma.vercel.app/area/dha-phase-5) |
| **DHA Phase 6** | [Shops in DHA Phase 6](https://nearstock-sigma.vercel.app/area/dha-phase-6) | **Lahore Cantt** | [Shops in Lahore Cantt](https://nearstock-sigma.vercel.app/area/lahore-cantt) |
| **Faisal Town** | [Shops in Faisal Town](https://nearstock-sigma.vercel.app/area/faisal-town) | **WAPDA Town** | [Shops in WAPDA Town](https://nearstock-sigma.vercel.app/area/wapda-town) |
| **Allama Iqbal Town** | [Shops in Allama Iqbal Town](https://nearstock-sigma.vercel.app/area/allama-iqbal-town) | **Bahria Town** | [Shops in Bahria Town](https://nearstock-sigma.vercel.app/area/bahria-town) |

View the full live map and all 34 neighborhoods at **[nearstock-sigma.vercel.app](https://nearstock-sigma.vercel.app/)**.

---

## Data Structures & Algorithms Architecture

NearStock implements its core search, spatial lookup, registry, and routing engine in both **C++17** (`src/nearstock.hpp`, `src/nearstock.cpp`) and a mirrored **Node.js Serverless API** (`api/index.js`) for Vercel deployment:

| Data Structure | Purpose | Complexity |
| --- | --- | --- |
| **Self-Balancing AVL Tree** | Spatial index over `(lat, lng)` coordinates with LL/RR/LR/RL rotations and spherical latitude-band pruning to snap GPS/map pins to the nearest Lahore landmark. | `O(log V)` |
| **Singly Linked List (`LinkedList<T>`)** | Dynamic O(1) tail-insert registry for shop registration (`shopRegistry`) and product catalog management (`productRegistry`). | `O(1)` append |
| **Trie (Prefix Tree)** | Instant prefix autocomplete, multi-keyword synonym matching, and 1-edit-distance typo fallback across 214+ products. | `O(L)` lookup |
| **Weighted Adjacency List + Dijkstra Min-Heap** | Computes shortest road paths within the buyer's search radius across 238 landmarks and 428 road links. | `O((V + E) log V)` |
| **Ranking Min-Heap** | Ranks stocked stores by road distance, PKR price, and availability status with automatic nearest-stocked fallback. | `O(P log P)` |

---

## Project Structure

| Path | Description |
| --- | --- |
| `src/nearstock.hpp`, `src/nearstock.cpp` | C++17 AVL Tree, Linked List registries, Trie, Dijkstra router, and CSV persistence. |
| `src/main.cpp` | Local C++17 HTTP API & static dashboard server. |
| `api/index.js` | Vercel Serverless API mirroring all C++ DSA modules, Upstash Redis persistence, dynamic sitemap, and 34 SSR area SEO pages. |
| `web/` | Responsive Liquid Glass frontend (`index.html`, `styles.css`, `app.js`, `map.js`, `motion.js`, `icons.js`, `manifest.json`). |
| `data/lahore/` | Calibrated 34-area Lahore dataset (`localities.csv`, `catalog.csv`, `nodes.csv`, `roads.csv`, `seed.csv`). |
| `tools/generate_lahore.py` | Regenerates the road-calibrated Lahore dataset from CSV inputs. |
| `tests/api_test.py` | Automated API, routing, and persistence test suite. |

---

## Run Locally

### Windows (C++17 Server)
```powershell
.\build\NearStock.exe
```

### Build from Source (Linux / macOS / WSL / MinGW-w64)
```sh
make run
```
Open `http://127.0.0.1:3000` (or use `make run PORT=3100`). Run `python tests/api_test.py` to execute the full test suite.

---

## HTTP API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/bootstrap` | Load Lahore areas, 238 landmarks, 428 roads, shops, and 214+ products. |
| `GET /api/suggestions?q=milk` | Autocomplete products via the Trie index. |
| `GET /api/search?product=1&node=0&radius=2000` | Rank nearest stocked shops and compute shortest routes. |
| `GET /api/nearest-node?lat=31.47&lng=74.27` | Snap any GPS coordinate to the nearest Lahore landmark via the AVL Tree. |
| `GET /api/inventory?shop=1` | Fetch live inventory for a specific shop. |
| `POST /api/shop` | Register a new shop (`id: 0`) or update existing shop details in the Linked List registry. |
| `POST /api/inventory` | Add or update product stock quantity and PKR price. |
| `DELETE /api/inventory` | Remove a product listing from a shop. |
