"""Rebuild the Lahore inventory, OSRM-calibrated GPS coordinates, and real road graph for NearStock."""

import argparse
import csv
from collections import defaultdict
import json
import math
from pathlib import Path
import random
import time
import urllib.request

DATA = Path(__file__).resolve().parents[1] / "data/lahore"
CALIBRATED_FILE = DATA / "calibrated_network.json"

SPECIALTY_NAMES = {
    "Hardware": "Home & Hardware",
    "Personal care": "Personal Care",
    "Dairy & eggs": "Dairy Shop",
    "First aid": "First Aid & Care",
    "Stationery": "Stationery Shop",
    "Electronics": "Electronics",
    "Fresh produce": "Produce Shop",
    "Kitchen": "Kitchen Supplies",
    "Home cleaning": "Home Cleaning",
    "Baby care": "Baby Supplies",
    "Pet supplies": "Pet Supplies",
    "Household": "Home Supplies",
    "Groceries": "Grocery Shop",
}

OSRM_BASE = "https://router.project-osrm.org"


def haversine_meters(lat1, lng1, lat2, lng2):
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def osrm_get(path, retries=3):
    url = OSRM_BASE + path
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "NearStock-Calibrator/1.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                if data.get("code") == "Ok":
                    return data
        except Exception:
            if attempt + 1 == retries:
                raise
            time.sleep(0.6 * (attempt + 1))
    raise RuntimeError(f"OSRM request failed: {path}")


def read_table(name):
    with (DATA / name).open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


def write_rows(name, rows):
    with (DATA / name).open("w", encoding="utf-8", newline="") as file:
        csv.writer(file, lineterminator="\n").writerows(rows)


def pick_three_shops(slat, slng, valid_candidates):
    """Pick 3 distinct road-snapped shop points within 100..495 m driving distance from start."""
    # Deduplicate points that snapped to nearly identical coordinates (<35m apart)
    deduped = []
    for dist, lat, lng in sorted(valid_candidates, key=lambda item: item[0]):
        if all(haversine_meters(lat, lng, olat, olng) >= 45 for _, olat, olng in deduped):
            deduped.append((dist, lat, lng))

    # Target distance bands: corner (~120-260m), pantry (~240-390m), specialty (~340-490m)
    chosen = []
    targets = [(180, 100, 320), (310, 180, 460), (420, 250, 495)]
    for ideal, low, high in targets:
        best = None
        for cand in deduped:
            dist, lat, lng = cand
            if not (low <= dist <= high):
                continue
            if any(haversine_meters(lat, lng, clat, clng) < 70 for _, clat, clng in chosen):
                continue
            score = abs(dist - ideal)
            if best is None or score < best[0]:
                best = (score, cand)
        if best is not None:
            chosen.append(best[1])

    # Relax spacing if a dense/gated area has fewer road intersections
    for min_sep in (50, 25, 5, 0):
        if len(chosen) >= 3:
            break
        for cand in deduped:
            if len(chosen) >= 3:
                break
            _, lat, lng = cand
            if all(haversine_meters(lat, lng, clat, clng) >= min_sep for _, clat, clng in chosen):
                chosen.append(cand)

    # Sort chosen by actual driving distance from start so corner <= pantry <= specialty
    chosen.sort(key=lambda item: item[0])
    return chosen[:3]


def calibrate_network():
    """Query OSRM once per locality to snap nodes to real roads and verify <= 500 m driving distances."""
    localities = read_table("localities.csv")
    connectors = read_table("connectors.csv")

    network = {"localities": {}, "connectors": {}}

    for idx, loc in enumerate(localities):
        area = loc["area"]
        base_lat, base_lng = float(loc["lat"]), float(loc["lng"])
        snapped = osrm_get(f"/nearest/v1/driving/{base_lng},{base_lat}")
        slng, slat = snapped["waypoints"][0]["location"]
        slat, slng = round(slat, 6), round(slng, 6)

        # Sample candidate points in 4 rings around the snapped start
        cands = []
        for radius_m in (130, 210, 300, 400):
            for deg in range(0, 360, 36):
                rad = math.radians(deg)
                dlat = (radius_m * math.cos(rad)) / 111320.0
                dlng = (radius_m * math.sin(rad)) / (111320.0 * math.cos(math.radians(slat)))
                cands.append((round(slat + dlat, 6), round(slng + dlng, 6)))

        coords = f"{slng},{slat};" + ";".join(f"{lng},{lat}" for lat, lng in cands)
        tbl = osrm_get(f"/table/v1/driving/{coords}?sources=0&annotations=distance")
        dists = tbl["distances"][0][1:]
        dests = tbl["destinations"][1:]

        valid = []
        for d, dest in zip(dists, dests):
            if d is None:
                continue
            d_int = int(round(d))
            dlng, dlat = dest["location"]
            if 90 <= d_int <= 495:
                valid.append((d_int, round(dlat, 6), round(dlng, 6)))

        # If fewer than 3 found within 495m (e.g. near a divided highway), try tighter rings around start
        if len(valid) < 3:
            extra = []
            for radius_m in (70, 110, 160, 240, 340):
                for deg in range(18, 360, 36):
                    rad = math.radians(deg)
                    dlat = (radius_m * math.cos(rad)) / 111320.0
                    dlng = (radius_m * math.sin(rad)) / (111320.0 * math.cos(math.radians(slat)))
                    extra.append((round(slat + dlat, 6), round(slng + dlng, 6)))
            coords2 = f"{slng},{slat};" + ";".join(f"{lng},{lat}" for lat, lng in extra)
            tbl2 = osrm_get(f"/table/v1/driving/{coords2}?sources=0&annotations=distance")
            for d, dest in zip(tbl2["distances"][0][1:], tbl2["destinations"][1:]):
                if d is not None:
                    d_int = int(round(d))
                    dlng, dlat = dest["location"]
                    if 60 <= d_int <= 495:
                        valid.append((d_int, round(dlat, 6), round(dlng, 6)))

        chosen = pick_three_shops(slat, slng, valid)
        if len(chosen) < 3:
            raise RuntimeError(f"Could not find 3 road-snapped shops <= 500m in {area} (found {len(chosen)})")

        # Compute full 4x4 driving distance matrix among [start, corner, junction, market]
        pts = [(slat, slng)] + [(lat, lng) for _, lat, lng in chosen]
        mcoords = ";".join(f"{lng},{lat}" for lat, lng in pts)
        mat = osrm_get(f"/table/v1/driving/{mcoords}?annotations=distance")["distances"]

        def edge_m(i, j):
            d_ij = mat[i][j]
            d_ji = mat[j][i]
            if i == 0:
                val = d_ij if d_ij is not None else d_ji
            else:
                vals = [v for v in (d_ij, d_ji) if v is not None]
                val = min(vals) if vals else haversine_meters(*pts[i], *pts[j]) * 1.25
            return max(50, int(round(val)))

        network["localities"][area] = {
            "points": [{"lat": lat, "lng": lng} for lat, lng in pts],
            "edges": {
                "0-1": edge_m(0, 1),
                "0-2": edge_m(0, 2),
                "0-3": edge_m(0, 3),
                "1-2": edge_m(1, 2),
                "2-3": edge_m(2, 3),
            },
        }
        print(f"[{idx + 1:2d}/{len(localities)}] {area:20s}: start->shops = "
              f"{edge_m(0,1)}m, {edge_m(0,2)}m, {edge_m(0,3)}m")
        time.sleep(0.12)

    # Compute exact inter-locality driving distances in ONE single 34x34 OSRM table request
    areas = [loc["area"] for loc in localities]
    area_idx = {a: i for i, a in enumerate(areas)}
    all_starts = ";".join(
        f"{network['localities'][a]['points'][0]['lng']},{network['localities'][a]['points'][0]['lat']}"
        for a in areas
    )
    city_mat = osrm_get(f"/table/v1/driving/{all_starts}?annotations=distance")["distances"]
    for conn in connectors:
        src, dst = conn["from"], conn["to"]
        i, j = area_idx[src], area_idx[dst]
        vals = [v for v in (city_mat[i][j], city_mat[j][i]) if v is not None]
        if vals:
            dist_m = max(300, int(round(sum(vals) / len(vals))))
        else:
            p1 = network["localities"][src]["points"][0]
            p2 = network["localities"][dst]["points"][0]
            dist_m = max(400, int(round(haversine_meters(p1["lat"], p1["lng"], p2["lat"], p2["lng"]) * 1.25)))
        network["connectors"][f"{src}->{dst}"] = dist_m

    with CALIBRATED_FILE.open("w", encoding="utf-8") as fh:
        json.dump(network, fh, indent=2)
    print(f"Saved calibrated road network to {CALIBRATED_FILE}")
    return network


def load_calibrated_network():
    if not CALIBRATED_FILE.exists():
        return calibrate_network()
    with CALIBRATED_FILE.open(encoding="utf-8") as fh:
        return json.load(fh)


def generate(recalibrate=False):
    localities = read_table("localities.csv")
    catalog = read_table("catalog.csv")
    network = calibrate_network() if recalibrate else load_calibrated_network()
    rng = random.Random(20261209)

    products = {item["name"]: index for index, item in enumerate(catalog, 1)}
    by_category = defaultdict(list)
    for item in catalog:
        item["id"] = products[item["name"]]
        by_category[item["category"]].append(item["id"])

    nodes, roads, shops = [], [], []
    listings = {}
    centers = {}

    def stock(shop, product, quantity=None, force_in_stock=False):
        price = int(catalog[product - 1]["pricePKR"])
        price = max(5, round(price * rng.uniform(0.90, 1.12) / 5) * 5)
        if quantity is None:
            if force_in_stock:
                quantity = rng.randint(4, 38)
            else:
                draw = rng.random()
                quantity = -1 if draw < 0.015 else 0 if draw < 0.08 else rng.randint(2, 42)
        reported = "" if quantity < 0 else f"2026-12-09T{rng.randint(8, 15):02d}:{rng.randint(0, 59):02d}:00Z"
        listings[shop, product] = [quantity, price * 100, reported]

    # Strict, realistic category mapping per shop type across all 34 Lahore neighborhoods:
    # - Shop 1 (General Store / Superstore): everyday groceries, household, cleaning, personal care,
    #   kitchen, baby care, OTC first aid, basic stationery/pet/batteries, and common dairy/produce staples.
    # - Shop 2 (Fresh Fruit & Mart / Superstore): fresh produce, meat & poultry, dairy & eggs, and groceries.
    # - Shop 3 (Specialty Shop): STRICTLY carries only its own authentic specialty department(s)
    #   (e.g. Hardware & Electric NEVER sells medicines, food, or pet food; Pet Shops NEVER sell hardware or medicines).
    common_grocery_staples = {
        products[name] for name in (
            "Milk", "Bread", "Eggs", "Soap", "Onion", "Potato", "Tomato",
            "Rice", "Flour", "Sugar", "Salt", "Cooking Oil", "Black Tea",
            "Drinking Water", "Toothpaste", "Shampoo",
            "Laundry Detergent", "Dishwashing Liquid",
        ) if name in products
    }
    electrical_household = {
        products[name] for name in (
            "AA Batteries", "AAA Batteries", "LED Bulb", "Extension Cord", "Flashlight", "Torch",
        ) if name in products
    }

    specialty_allowed_categories = {
        "Hardware": ["Hardware", "Electronics"],
        "Electronics": ["Electronics"],
        "First aid": ["First aid", "Personal care", "Baby care"],
        "Personal care": ["Personal care", "First aid", "Baby care"],
        "Baby care": ["Baby care", "Personal care", "First aid"],
        "Stationery": ["Stationery"],
        "Pet supplies": ["Pet supplies"],
        "Fresh produce": ["Fresh produce"],
        "Dairy & eggs": ["Dairy & eggs"],
        "Kitchen": ["Kitchen", "Household", "Home cleaning"],
        "Home cleaning": ["Home cleaning", "Household"],
        "Household": ["Household", "Kitchen", "Home cleaning"],
        "Groceries": ["Groceries", "Dairy & eggs", "Home cleaning", "Personal care", "Household", "Kitchen"],
    }

    corner_categories = [
        "Groceries", "Household", "Home cleaning", "Personal care",
        "Kitchen", "Baby care", "First aid", "Stationery", "Pet supplies",
        "Electronics", "Hardware",
    ]
    pantry_categories = ["Fresh produce", "Meat & poultry", "Dairy & eggs", "Groceries"]

    corner_base = {pid for cat in corner_categories for pid in by_category[cat]} | common_grocery_staples
    pantry_base = {pid for cat in pantry_categories for pid in by_category[cat]} | common_grocery_staples

    for index, locality in enumerate(localities):
        area = locality["area"]
        x, y = int(locality["x"]), int(locality["y"])
        start = index * 7
        centers[area] = start

        loc_net = network["localities"][area]
        pts = loc_net["points"]
        edges = loc_net["edges"]

        # Place 3 extra sub-areas cleanly around each locality (~180-310m from center) so all sub-areas
        # remain well within 500m of that neighborhood's local stocked shops.
        s0_lat, s0_lng = pts[0]["lat"], pts[0]["lng"]
        sub_coords = [
            (round(s0_lat - 0.0017, 6), round(s0_lng - 0.0016, 6)),
            (round(s0_lat + 0.0019, 6), round(s0_lng - 0.0015, 6)),
            (round(s0_lat + 0.0016, 6), round(s0_lng + 0.0021, 6)),
        ]
        sub_names = [
            locality.get("sub1") or (area + " Block A"),
            locality.get("sub2") or (area + " Block B"),
            locality.get("sub3") or (area + " Block C"),
        ]

        nodes.extend([
            [start, locality["start"], x - 11, y + 5, 1, area, pts[0]["lat"], pts[0]["lng"]],
            [start + 1, locality["corner"], x - 2, y + 5, 1, area, pts[1]["lat"], pts[1]["lng"]],
            [start + 2, locality["junction"], x + 9, y + 5, 1, area, pts[2]["lat"], pts[2]["lng"]],
            [start + 3, locality["market"], x + 9, y - 8, 1, area, pts[3]["lat"], pts[3]["lng"]],
            [start + 4, sub_names[0], max(10, x - 16), min(450, y + 12), 1, area, sub_coords[0][0], sub_coords[0][1]],
            [start + 5, sub_names[1], max(10, x - 14), max(10, y - 10), 1, area, sub_coords[1][0], sub_coords[1][1]],
            [start + 6, sub_names[2], min(790, x + 15), max(10, y - 12), 1, area, sub_coords[2][0], sub_coords[2][1]],
        ])

        # Connect area start directly to all 3 nearby <=500m shops with real OSRM road distances,
        # plus local cross-links and sub-area feeders so every sub-area reaches local shops within 500m.
        roads.extend([
            [start, start + 1, edges["0-1"], locality["corner"]],
            [start, start + 2, edges["0-2"], locality["junction"]],
            [start, start + 3, edges["0-3"], locality["market"] + " Road"],
            [start + 1, start + 2, edges["1-2"], locality["junction"] + " Link"],
            [start + 2, start + 3, edges["2-3"], locality["market"] + " Access"],
            [start + 4, start, 210, sub_names[0] + " Road"],
            [start + 4, start + 1, 240, sub_names[0] + " Link"],
            [start + 5, start, 230, sub_names[1] + " Road"],
            [start + 5, start + 2, 270, sub_names[1] + " Link"],
            [start + 6, start, 250, sub_names[2] + " Road"],
            [start + 6, start + 3, 220, sub_names[2] + " Link"],
        ])

        corner = index * 3 + 1
        pantry = corner + 1
        specialty = corner + 2
        category = locality["specialty"]
        corner_name = locality.get("corner_shop") or (area + " Corner Mart")
        pantry_name = locality.get("pantry_shop") or (area + " Daily Needs")
        specialty_name = locality.get("specialty_shop") or (area + " " + SPECIALTY_NAMES[category])

        # Assign realistic varied even-minute acceptance timers (2, 4, 6, 8, or 10 min) per demo store
        even_timers = rng.sample([2, 4, 6, 8, 10], 3)
        shops.extend([
            ["shop", corner, start + 1, corner_name, "Demo Seller", "0300-000-0000", "General store", even_timers[0]],
            ["shop", pantry, start + 2, pantry_name, "Demo Seller", "0300-000-0000", "Fresh Fruit & Mart", even_timers[1]],
            ["shop", specialty, start + 3, specialty_name, "Demo Seller", "0300-000-0000", category, even_timers[2]],
        ])

        # Stock each of the 3 shops strictly with categories that fit that shop type!
        corner_items = set(corner_base)
        pantry_items = set(pantry_base)
        spec_cats = specialty_allowed_categories.get(category, [category])
        specialty_items = {pid for cat in spec_cats for pid in by_category[cat]}
        if category in ("Hardware", "Electronics"):
            specialty_items |= electrical_household

        for store, items in ((corner, corner_items), (pantry, pantry_items), (specialty, specialty_items)):
            for pid in sorted(items):
                stock(store, pid)

        # Guarantee every product is in stock at >= 1 REALISTIC local store within 500 m of this area!
        # Never force an unrelated item into a specialty store or fruit mart.
        store_allowed = {
            corner: corner_items,
            pantry: pantry_items,
            specialty: specialty_items,
        }
        area_stores = (specialty, pantry, corner)
        for item in catalog:
            pid = item["id"]
            has_in_stock = any(
                (s, pid) in listings and listings[(s, pid)][0] > 0
                for s in area_stores
            )
            if not has_in_stock:
                eligible = [s for s in area_stores if pid in store_allowed[s]]
                target_store = eligible[0] if eligible else corner
                stock(target_store, pid, force_in_stock=True)

    for connector in read_table("connectors.csv"):
        src, dst = connector["from"], connector["to"]
        key = f"{src}->{dst}"
        meters = network["connectors"][key]
        roads.append([centers[src], centers[dst], meters, connector["road"]])

    # Demo highlights in Johar Town (default start):
    # - Shop 1 (Johar Town General Store): out of stock on AA Batteries so buyer sees fallback to G1 Hardware & Electric Store!
    # - Shop 2 (Johar Town Fresh Fruit & Mart): fresh produce, milk, bread, eggs (NO batteries, NO medicines).
    # - Shop 3 (G1 Hardware & Electric Store): strictly Hardware + Electronics + AA Batteries/LED Bulbs (NO food, NO medicines).
    stock(1, products["AA Batteries"], 0)
    stock(3, products["AA Batteries"], 12)
    stock(1, products["Milk"], 18)
    stock(2, products["Milk"], 24)
    stock(1, products["Bread"], 14)
    stock(1, products["Soap"], 22)
    stock(2, products["Onion"], 30)
    stock(2, products["Potato"], 35)
    stock(1, products["First Aid Kit"], 6)
    if "Paracetamol" in products:
        stock(1, products["Paracetamol"], 16)

    # Strict cross-area integrity audit: ensure NO specialty shop carries unrelated categories!
    shop_cat_by_id = {row[1]: row[6] for row in shops}
    for (shop_id, pid) in listings:
        scat = shop_cat_by_id[shop_id]
        pcat = catalog[pid - 1]["category"]
        if scat in specialty_allowed_categories:
            allowed = set(specialty_allowed_categories[scat])
            if scat in ("Hardware", "Electronics") and pid in electrical_household:
                continue
            if pcat not in allowed:
                raise ValueError(f"Mismatch: shop {shop_id} ({scat}) should not stock {catalog[pid-1]['name']} ({pcat})")

    for item in catalog:
        product = item["id"]
        stores = [shop for (shop, listing), entry in listings.items() if listing == product and entry[0] > 0]
        if not stores:
            raise ValueError(f"No in-stock sample listing for {item['name']}")

    records = [["type", "id", "field_1", "field_2", "field_3", "field_4", "field_5"]]
    records.extend([
        ["product", item["id"], item["name"], item["category"], item.get("keywords", "")]
        for item in catalog
    ])
    records.extend(shops)
    records.extend(["stock", product, shop, *details] for (shop, product), details in sorted(listings.items()))
    write_rows("nodes.csv", nodes)
    write_rows("roads.csv", roads)
    write_rows("seed.csv", records)

    # Remove stale state.csv so server loads the freshly regenerated seed.csv
    state_file = DATA / "state.csv"
    if state_file.exists():
        state_file.unlink()

    print(f"{len(localities)} localities, {len(nodes)} nodes, {len(roads)} roads, "
          f"{len(shops)} shops, {len(catalog)} products, {len(listings)} stock listings")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--calibrate", action="store_true", help="Re-query OSRM for road-snapped coordinates & distances")
    args = parser.parse_args()
    generate(recalibrate=args.calibrate)
