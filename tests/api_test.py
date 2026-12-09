"""Run the live C++ HTTP API with a fresh sample dataset."""

import contextlib
import json
import math
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def server_binary():
    for candidate in (ROOT / "build/nearstock", ROOT / "build/nearstock.exe", ROOT / "NearStock.exe"):
        if candidate.exists():
            return str(candidate)
    raise FileNotFoundError("Could not find a compiled NearStock binary.")


@contextlib.contextmanager
def server(snapshot, data="data"):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    process = subprocess.Popen(
        [server_binary(), "127.0.0.1", str(port), str(snapshot), data],
        cwd=ROOT, stdout=subprocess.DEVNULL,
    )

    def request(path, params=None, method="GET", body=None):
        address = f"http://127.0.0.1:{port}/api/{path}"
        if params:
            address += "?" + urlencode(params)
        options = {"method": method}
        if body is not None:
            options.update(data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
        with urlopen(Request(address, **options), timeout=5) as response:
            return json.load(response)

    try:
        for _ in range(50):
            try:
                request("bootstrap")
                break
            except URLError:
                if process.poll() is not None:
                    raise RuntimeError("The C++ server stopped during startup.")
                time.sleep(0.04)
        else:
            raise RuntimeError("The C++ server did not start.")
        yield request
    finally:
        process.terminate()
        process.wait(timeout=5)


def search(request, product=1, node=0, radius=2000):
    return request("search", {"product": product, "node": node, "radius": radius})


with tempfile.TemporaryDirectory() as directory:
    snapshot = Path(directory) / "state.csv"
    with server(snapshot) as api:
        catalog = api("bootstrap")
        assert len(catalog["shops"]) >= 15
        assert [item["name"] for item in api("suggestions", {"q": "AA"})] == ["AA Batteries", "AAA Batteries"]
        assert api("suggestions", {"q": " USB-c "})[0]["name"] == "USB-C Cable"

        batteries = search(api)
        assert batteries["nearest"]["shop"]["id"] == 1
        assert batteries["nearest"]["listing"]["quantity"] == 0
        assert batteries["nearest"]["distance"] == 250
        first = batteries["available"][0]
        assert first["shop"]["id"] == 2 and first["distance"] == 650
        assert first["path"] == [0, 1, 2, 3]
        assert sum(step["meters"] for step in first["steps"]) == 650
        assert all(match["shop"]["id"] != 16 for match in batteries["available"])
        assert search(api, radius=500)["available"] == []
        assert search(api, radius=100)["nearest"] is None
        milk = search(api, product=2, node=6)
        assert milk["nearest"]["distance"] == 0 and milk["nearest"]["listing"]["quantity"] is None
        assert all(match["listing"]["quantity"] > 0 for match in milk["available"])

        stock = {"shop": 1, "product": 1, "quantity": 5, "price": 34000}
        try:
            api("inventory", method="POST", body={**stock, "quantity": -2})
            raise AssertionError("Negative quantities should be rejected.")
        except HTTPError as error:
            assert error.code == 400
        api("inventory", method="POST", body=stock)
        assert search(api)["available"][0]["shop"]["id"] == 1

        shop = api("shop", method="POST", body={"id": 0, "node": 1, "owner": "Demo Seller",
            "name": 'Maple, "Annex"', "phone": "0300-000-0017", "category": "General store"})
        api("inventory", method="POST", body={**stock, "shop": shop["id"], "price": 31000})
        tied = search(api)["available"]
        assert [match["shop"]["id"] for match in tied[:2]] == [shop["id"], 1]
        created = api("inventory", method="POST", body={"shop": shop["id"], "product": 0,
            "name": "USB-C Adapter 2 Pack", "category": "Electronics", "quantity": 3, "price": 52500})
        assert api("suggestions", {"q": "usb-c adapter"})[0]["id"] == created["product"]

    with server(snapshot) as api:
        first = search(api)["available"][0]
        assert first["shop"]["name"] == 'Maple, "Annex"'
        assert first["listing"]["updated"]
        assert search(api, product=created["product"])["available"][0]["listing"]["quantity"] == 3
        api("inventory", method="DELETE", body={"shop": shop["id"], "product": 1})
        assert search(api)["available"][0]["shop"]["id"] == 1

print("NearStock API passed search, route, stock, validation, ranking and restart checks.")


with tempfile.TemporaryDirectory() as directory:
    snapshot = Path(directory) / "lahore-state.csv"
    with server(snapshot, "data/lahore") as api:
        city = api("bootstrap")
        assert city["neighborhood"] == "Lahore" and city["mapStyle"] == "city"
        locations = {node["id"]: node for node in city["nodes"]}
        assert len({node["area"] for node in locations.values()}) == 34
        assert len(locations) == 238 and len(city["shops"]) == 102 and len(city["products"]) >= 180
        assert all(31.3 <= node["lat"] <= 31.7 and 74.1 <= node["lng"] <= 74.55 for node in locations.values())

        # Verify multi-keyword, Roman Urdu, and common daily-product search
        assert api("suggestions", {"q": "soap"})[0]["name"] == "Soap"
        assert api("suggestions", {"q": "sabun"})[0]["name"] == "Soap"
        assert api("suggestions", {"q": "piyaz"})[0]["name"] == "Onion"
        assert api("suggestions", {"q": "pyaz"})[0]["name"] == "Onion"
        assert api("suggestions", {"q": "aloo"})[0]["name"] == "Potato"
        assert api("suggestions", {"q": "doodh"})[0]["name"] == "Milk"
        assert api("suggestions", {"q": "atta"})[0]["name"] == "Flour"
        assert api("suggestions", {"q": "tamatar"})[0]["name"] == "Tomato"

        # Verify C++ 2D KD-Tree nearest-node spatial search against brute-force Haversine
        def haversine(lat1, lng1, lat2, lng2):
            p1, p2 = math.radians(lat1), math.radians(lat2)
            dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
            a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
            return 2 * 6371000.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))

        for q_lat, q_lng in [(31.4697, 74.2728), (31.5115, 74.3420), (31.4740, 74.3770), (31.5820, 74.3210), (31.3690, 74.1850)]:
            kd = api("nearest-node", {"lat": q_lat, "lng": q_lng})
            expected_id = min(locations, key=lambda nid: (haversine(q_lat, q_lng, locations[nid]["lat"], locations[nid]["lng"]), nid))
            assert kd["node"]["id"] == expected_id
        try:
            api("nearest-node", {"lat": 95.0, "lng": 74.3})
            raise AssertionError("Out-of-range latitude should be rejected.")
        except HTTPError as error:
            assert error.code == 400
        start = city["defaultNode"]
        assert (locations[start]["name"], locations[start]["area"]) == ("Expo Centre", "Johar Town")

        roads = {node: set() for node in locations}
        for road in city["roads"]:
            roads[road["from"]].add(road["to"])
            roads[road["to"]].add(road["from"])
        reachable = {start}
        pending = [start]
        while pending:
            for neighbor in roads[pending.pop()] - reachable:
                reachable.add(neighbor)
                pending.append(neighbor)
        assert reachable == locations.keys()

        batteries = search(api, node=start)
        assert batteries["nearest"]["shop"]["name"] == "Johar Town General Store"
        assert batteries["nearest"]["listing"]["quantity"] == 0
        assert batteries["nearest"]["distance"] <= 500
        alternative = batteries["available"][0]
        assert alternative["shop"]["name"] == "G1 Hardware & Electric Store"
        assert alternative["distance"] <= 500 and alternative["listing"]["quantity"] == 12

        # Verify Liberty (Gulberg III) has shops within 500m for AA Batteries, Soap, Onion, Potato
        liberty = next(node["id"] for node in locations.values() if node["name"] == "Liberty Market")
        by_name = {p["name"]: p["id"] for p in city["products"]}
        for item_name in ("AA Batteries", "Soap", "Onion", "Potato", "Milk"):
            res = search(api, product=by_name[item_name], node=liberty, radius=500)
            assert res["available"], f"{item_name} should be available within 500m of Liberty Market"
            assert res["available"][0]["distance"] <= 500

        # Verify every single one of the 34 areas has Soap, Milk, Onion, Potato in stock within 500m
        area_starts = [idx * 7 for idx in range(34)]
        for area_start in area_starts:
            for item_name in ("Milk", "Soap", "Onion", "Potato"):
                res = search(api, product=by_name[item_name], node=area_start, radius=500)
                assert res["available"], f"{item_name} not available within 500m of {locations[area_start]['area']}"

        across_town = next(node["id"] for node in locations.values() if node["area"] == "Shahdara")
        response = search(api, node=across_town, radius=10000)
        assert response["nearest"]["path"][0] == across_town
        assert locations[response["nearest"]["shop"]["node"]]["area"] == "Shahdara"
        assert api("suggestions", {"q": "baby diapers"})[0]["category"] == "Baby care"

        stock_rows = [
            item for shop in city["shops"]
            for item in api("inventory", {"shop": shop["id"]})["rows"]
        ]
        assert len(stock_rows) >= 7000
        available_products = {item["product"]["id"] for item in stock_rows if (item["listing"]["quantity"] or 0) > 0}
        assert available_products == {product["id"] for product in city["products"]}

        api("inventory", method="POST", body={"shop": 1, "product": 1, "quantity": 8, "price": 34000})
        assert search(api, node=start)["available"][0]["shop"]["id"] == 1
    with server(snapshot, "data/lahore") as api:
        assert search(api)["available"][0]["listing"]["quantity"] == 8
        assert api("suggestions", {"q": "piyaz"})[0]["name"] == "Onion"

print("Lahore dataset passed coverage, graph connectivity, neighborhood routing, and restart checks.")
