"""Local offline coordinate lookup & great-circle distance computation (RULE-007)."""

import json
import math
from functools import lru_cache
from pathlib import Path

EARTH_RADIUS_KM = 6371.0
EARTH_CIRCUMFERENCE_KM = 40075.0
PENDING_PLACEHOLDER = "[待确认]"
_DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "city_coords.json"


@lru_cache(maxsize=1)
def _load_coords():
    with open(_DATA_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return great-circle distance in kilometers between two WGS84 points."""
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_KM * c


def resolve_coord(city: str, country: str = ""):
    """Resolve city/country to {lat, lng, estimated}, falling back to country centroid."""
    data = _load_coords()
    cities = data.get("cities", {})
    countries = data.get("countries", {})

    c_name = (city or "").strip()
    co_name = (country or "").strip()

    if c_name and c_name != PENDING_PLACEHOLDER:
        hit = cities.get(c_name)
        if not hit and c_name.endswith("市") and len(c_name) > 2:
            hit = cities.get(c_name[:-1])
        if hit:
            return {"lat": hit["lat"], "lng": hit["lng"], "estimated": False}

    if co_name and co_name != PENDING_PLACEHOLDER:
        hit = countries.get(co_name)
        if hit:
            return {"lat": hit["lat"], "lng": hit["lng"], "estimated": True}

    return None


def resolve_home_coord(home_city: str = "北京"):
    """Resolve traveler home city coordinate & country, defaulting to Beijing."""
    data = _load_coords()
    city = (home_city or "").strip() or "北京"
    hit = resolve_coord(city, "中国")
    raw_city = data.get("cities", {}).get(city)
    if not raw_city and city.endswith("市") and len(city) > 2:
        raw_city = data.get("cities", {}).get(city[:-1])
    country = raw_city.get("country", "中国") if raw_city else "中国"
    if hit:
        return city, hit, country
    return "北京", {"lat": 39.9042, "lng": 116.4074, "estimated": True}, "中国"


def compute_trip_route(sightseeing_legs, home_city: str = "北京"):
    """Compute home -> valid sightseeing legs -> home great-circle route chain (RULE-007).

    `sightseeing_legs`: iterable of objects/dicts with `city` and `country` attributes/keys.
    """
    home_name, home_coord, home_country = resolve_home_coord(home_city)
    stops = []
    has_estimated = bool(home_coord["estimated"])

    for leg in sightseeing_legs:
        city = leg.get("city") if isinstance(leg, dict) else getattr(leg, "city", None)
        country = leg.get("country") if isinstance(leg, dict) else getattr(leg, "country", None)
        if not city or city == PENDING_PLACEHOLDER:
            if not country or country == PENDING_PLACEHOLDER:
                continue
        coord = resolve_coord(city, country)
        if not coord:
            continue
        if coord["estimated"]:
            has_estimated = True
        stop = {
            "city": city if (city and city != PENDING_PLACEHOLDER) else country,
            "country": country if (country and country != PENDING_PLACEHOLDER) else "",
            "lat": coord["lat"],
            "lng": coord["lng"],
            "estimated": coord["estimated"],
            "is_home": False,
        }
        # Deduplicate consecutive identical stops (e.g. multiple legs in the same city).
        if stops and stops[-1]["city"] == stop["city"] and stops[-1]["country"] == stop["country"]:
            continue
        stops.append(stop)

    if not stops:
        return {
            "home_city": home_name,
            "home_coord": [home_coord["lng"], home_coord["lat"]],
            "total_km": 0,
            "has_estimated": False,
            "points": [],
            "segments": [],
        }

    home_node = {
        "city": home_name,
        "country": home_country,
        "lat": home_coord["lat"],
        "lng": home_coord["lng"],
        "estimated": home_coord["estimated"],
        "is_home": True,
    }
    chain = [home_node] + stops + [home_node]
    segments = []
    total_km_raw = 0.0
    for idx in range(len(chain) - 1):
        a = chain[idx]
        b = chain[idx + 1]
        if a["city"] == b["city"] and a["country"] == b["country"]:
            continue
        dist = haversine_km(a["lat"], a["lng"], b["lat"], b["lng"])
        if dist < 1.0:
            continue
        total_km_raw += dist
        segments.append({
            "from_city": a["city"],
            "to_city": b["city"],
            "from_country": a["country"],
            "to_country": b["country"],
            "from_coord": [a["lng"], a["lat"]],
            "to_coord": [b["lng"], b["lat"]],
            "km": round(dist),
            "is_international": bool(a["country"] and b["country"] and a["country"] != b["country"]),
            "estimated": bool(a["estimated"] or b["estimated"]),
        })

    return {
        "home_city": home_name,
        "home_coord": [home_coord["lng"], home_coord["lat"]],
        "total_km": round(total_km_raw),
        "has_estimated": has_estimated,
        "points": stops,
        "segments": segments,
    }
