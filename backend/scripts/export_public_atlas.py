#!/usr/bin/env python3
"""Whitelist-only, read-only exporter for Soul's Travel static Pages bundle (REQ-017).

Usage:
    python3 backend/scripts/export_public_atlas.py
    python3 backend/scripts/export_public_atlas.py --check-only
    python3 backend/scripts/export_public_atlas.py --db backend/travel.db --output frontend/public/atlas-data.json
"""

import argparse
import gzip
import json
import os
import sqlite3
import sys
import tempfile
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

from models import Trip, UserProfile, WishlistPlace, _parse_tags
from routes.evaluation import _CURRENCY_RE, _PRIVATE_TAG_RE, redact_evaluation_for_public
from routes.stats import _trip_destination_label, _trip_total_expense
from services.continent_map import get_continent
from services.evaluator import is_sightseeing_leg
from services.geo import resolve_coord, resolve_home_coord

ALLOWED_TOP_KEYS = {
    "schema_version", "generated_at", "profile", "summary_expenses", "trips", "wishlist",
}
ALLOWED_PROFILE_KEYS = {
    "display_name", "bio", "home_city", "home_country", "home_coord", "home_coord_estimated",
}
ALLOWED_SUMMARY_KEYS = {
    "total_expense", "avg_expense_per_trip", "by_year", "by_category", "hidden_single_trip_years",
}
ALLOWED_BY_YEAR_KEYS = {"year", "total", "trip_count"}
ALLOWED_BY_CATEGORY_KEYS = {"category", "total"}
ALLOWED_TRIP_KEYS = {
    "id", "title", "tagline", "tags", "is_featured", "start_date", "end_date",
    "traveler_count", "status", "destination_label", "leg_count",
    "evaluation_score", "legs", "public_evaluation",
}
ALLOWED_LEG_KEYS = {
    "id", "order_index", "city", "country", "continent", "is_sightseeing",
    "start_date", "end_date", "lat", "lng", "coord_estimated", "days",
}
ALLOWED_DAY_KEYS = {
    "id", "day_number", "date", "highlights", "activities", "transport", "accommodation",
}
ALLOWED_EVAL_KEYS = {
    "overall_score", "summary", "dimensions", "cities", "suggestions",
}
ALLOWED_WISHLIST_KEYS = {
    "id", "country", "city", "continent", "target_year", "lat", "lng", "coord_estimated",
}
FORBIDDEN_KEYS_ANYWHERE = {
    "share_token",
    "household_income",
    "annual_travel_budget",
    "family_description",
    "visited_countries_cities",
    "expenses",
    "by_trip",
    "per_day_trend",
    "by_country",
    "most_expensive",
    "cheapest_per_day",
    "is_deleted",
    "is_public",
    "cover_image",
    "created_at",
    "updated_at",
    "raw_text",
    "profile_context",
    "note",
    "budget",
}
FORBIDDEN_KEYS_ANYWHERE_LOWER = {k.lower() for k in FORBIDDEN_KEYS_ANYWHERE}
FORBIDDEN_KEYS_IN_TRIPS = {
    "total_expense",
    "avg_expense_per_trip",
    "amount",
    "currency",
    "budget",
}
FORBIDDEN_KEYS_IN_TRIPS_LOWER = {k.lower() for k in FORBIDDEN_KEYS_IN_TRIPS}
REQUIRED_REDACTED_EMPTY_DIMS = ("cost", "accommodation")


class AtlasLeakError(RuntimeError):
    """Raised when exported public atlas data violates RULE-002 privacy invariants."""

    def __init__(self, violations):
        self.violations = list(violations)
        summary = "\n  - ".join(self.violations)
        super().__init__(f"Public atlas leak check failed ({len(self.violations)}):\n  - {summary}")


def _open_readonly_session(db_path: Path):
    if not db_path.is_file():
        raise FileNotFoundError(f"Database not found: {db_path}")
    resolved = db_path.resolve()
    uri = f"file:{quote(str(resolved))}?mode=ro"

    def _creator():
        return sqlite3.connect(uri, uri=True)

    engine = create_engine("sqlite://", creator=_creator, echo=False)
    Session = sessionmaker(bind=engine)
    return engine, Session()


def _parse_json_str_list(raw):
    if not raw:
        return []
    if isinstance(raw, list):
        return [str(x) for x in raw]
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x) for x in parsed]
    except (json.JSONDecodeError, TypeError):
        pass
    return []


def collect_leak_context(session):
    """Collect DB-derived forbidden trip IDs and secret share tokens without placing them in payload."""
    forbidden_trip_ids = set()
    forbidden_tokens = set()
    for row in session.query(Trip.id, Trip.status, Trip.is_deleted, Trip.is_public, Trip.share_token).all():
        tid, status, is_deleted, is_public, share_token = row
        if is_deleted or not is_public or status != "completed":
            forbidden_trip_ids.add(tid)
        if share_token and len(str(share_token).strip()) >= 4:
            forbidden_tokens.add(str(share_token).strip())
    return forbidden_trip_ids, forbidden_tokens


def _build_summary_expenses(public_trips):
    cat_totals = defaultdict(float)
    year_totals = defaultdict(float)
    year_trip_counts = Counter()

    for t in public_trips:
        t_total = _trip_total_expense(t)
        year_totals[t.start_date.year] += t_total
        year_trip_counts[t.start_date.year] += 1
        for e in t.expenses:
            cat_totals[e.category] += e.amount

    if len(public_trips) < 2:
        return {
            "total_expense": None,
            "avg_expense_per_trip": None,
            "by_year": [],
            "by_category": [],
            "hidden_single_trip_years": len(year_trip_counts),
        }

    total_expense = round(sum(year_totals.values()), 2)
    avg_expense = round(total_expense / len(public_trips), 2)
    all_by_year = [
        {
            "year": y,
            "total": round(year_totals[y], 2),
            "trip_count": year_trip_counts[y],
        }
        for y in sorted(year_totals.keys())
    ]
    # RULE-002: suppress years with only 1 public trip so per-trip spend cannot be inferred.
    safe_years = [item for item in all_by_year if item["trip_count"] >= 2]
    by_category = [
        {"category": c, "total": round(amt, 2)}
        for c, amt in sorted(cat_totals.items(), key=lambda x: -x[1])
    ]
    return {
        "total_expense": total_expense,
        "avg_expense_per_trip": avg_expense,
        "by_year": safe_years,
        "by_category": by_category,
        "hidden_single_trip_years": len(all_by_year) - len(safe_years),
    }


def _export_trip(trip):
    legs_out = []
    missing_coords = []
    estimated_coords = []

    for leg in trip.legs:
        leg_dict = leg.to_dict(include_days=True)
        sightseeing = is_sightseeing_leg(leg_dict)
        coord = resolve_coord(leg.city or "", leg.country or "")
        if sightseeing:
            if not coord:
                missing_coords.append(f"{leg.country}/{leg.city}")
            elif coord["estimated"]:
                estimated_coords.append(f"{leg.country}/{leg.city}")

        days_out = [
            {
                "id": day.id,
                "day_number": day.day_number,
                "date": day.date.isoformat(),
                "highlights": day.highlights or "",
                "activities": _parse_json_str_list(day.activities),
                "transport": _parse_json_str_list(day.transport),
                "accommodation": day.accommodation or "",
            }
            for day in leg.days
        ]
        legs_out.append({
            "id": leg.id,
            "order_index": leg.order_index,
            "city": leg.city,
            "country": leg.country,
            "continent": get_continent(leg.country),
            "is_sightseeing": bool(sightseeing),
            "start_date": leg.start_date.isoformat(),
            "end_date": leg.end_date.isoformat(),
            "lat": coord["lat"] if coord else None,
            "lng": coord["lng"] if coord else None,
            "coord_estimated": bool(coord["estimated"]) if coord else False,
            "days": days_out,
        })

    public_eval = None
    eval_score = None
    if trip.evaluation is not None:
        redacted = redact_evaluation_for_public(trip.evaluation.to_dict())
        if redacted:
            eval_score = redacted["overall_score"]
            ev_data = redacted["evaluation_data"]
            public_eval = {
                "overall_score": eval_score,
                "summary": ev_data.get("summary", ""),
                "dimensions": ev_data.get("dimensions", {}),
                "cities": ev_data.get("cities", []),
                "suggestions": ev_data.get("suggestions", []),
            }

    exported = {
        "id": trip.id,
        "title": trip.title,
        "tagline": trip.tagline or "",
        "tags": _parse_tags(trip.tags),
        "is_featured": bool(trip.is_featured),
        "start_date": trip.start_date.isoformat(),
        "end_date": trip.end_date.isoformat(),
        "traveler_count": trip.traveler_count or 1,
        "status": trip.status,
        "destination_label": _trip_destination_label(trip),
        "leg_count": len(legs_out),
        "evaluation_score": eval_score,
        "legs": legs_out,
        "public_evaluation": public_eval,
    }
    return exported, missing_coords, estimated_coords


def _export_wishlist(session):
    insp = inspect(session.get_bind())
    if not insp.has_table("wishlist_places"):
        return []
    rows = (
        session.query(WishlistPlace)
        .order_by(WishlistPlace.target_year.is_(None), WishlistPlace.target_year.asc(), WishlistPlace.id.desc())
        .all()
    )
    out = []
    for row in rows:
        coord = resolve_coord(row.city or "", row.country or "")
        out.append({
            "id": row.id,
            "country": row.country,
            "city": row.city or "",
            "continent": row.continent or get_continent(row.country),
            "target_year": row.target_year,
            "lat": coord["lat"] if coord else None,
            "lng": coord["lng"] if coord else None,
            "coord_estimated": bool(coord["estimated"]) if coord else False,
        })
    return out


def build_public_atlas_payload(session, include_wishlist=True):
    """Build whitelisted, redacted public atlas dict strictly from read-only ORM queries."""
    profile = session.query(UserProfile).first()
    raw_home = (profile.home_city or "").strip() if profile else "北京"
    home_city, home_coord, home_country = resolve_home_coord(raw_home or "北京")

    public_trips = (
        session.query(Trip)
        .filter(
            Trip.status == "completed",
            Trip.is_deleted == False,  # noqa: E712
            Trip.is_public == True,  # noqa: E712
        )
        .order_by(Trip.start_date.asc(), Trip.id.asc())
        .all()
    )

    trips_out = []
    missing_coords = []
    estimated_coords = []
    for trip in public_trips:
        exp, miss, est = _export_trip(trip)
        trips_out.append(exp)
        missing_coords.extend(miss)
        estimated_coords.extend(est)

    payload = {
        "schema_version": 1,
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "profile": {
            "display_name": (profile.display_name or "Soul") if profile else "Soul",
            "bio": (profile.bio or "记录每一次远行，把世界翻成自己的书") if profile else "记录每一次远行，把世界翻成自己的书",
            "home_city": home_city,
            "home_country": home_country,
            "home_coord": [home_coord["lng"], home_coord["lat"]],
            "home_coord_estimated": bool(home_coord["estimated"]),
        },
        "summary_expenses": _build_summary_expenses(public_trips),
        "trips": trips_out,
        "wishlist": _export_wishlist(session) if include_wishlist else [],
    }
    stats = {
        "trip_count": len(trips_out),
        "wishlist_count": len(payload["wishlist"]),
        "missing_coords": sorted(set(missing_coords)),
        "estimated_coords": sorted(set(estimated_coords)),
    }
    return payload, stats


def _walk_keys(obj, path, violations, forbidden_lower):
    if isinstance(obj, dict):
        for k, v in obj.items():
            cur = f"{path}.{k}" if path else str(k)
            if str(k).lower() in forbidden_lower:
                violations.append(f"forbidden key '{k}' at {cur}")
            _walk_keys(v, cur, violations, forbidden_lower)
    elif isinstance(obj, list):
        for idx, item in enumerate(obj):
            _walk_keys(item, f"{path}[{idx}]", violations, forbidden_lower)


def _walk_text_for_privacy(obj, path, violations):
    if isinstance(obj, str):
        if _CURRENCY_RE.search(obj):
            violations.append(f"currency token found in public text at {path}")
        if _PRIVATE_TAG_RE.search(obj):
            violations.append(f"private financial/tier term found in public text at {path}")
    elif isinstance(obj, dict):
        for k, v in obj.items():
            _walk_text_for_privacy(v, f"{path}.{k}", violations)
    elif isinstance(obj, list):
        for idx, item in enumerate(obj):
            _walk_text_for_privacy(item, f"{path}[{idx}]", violations)


def assert_no_leaks(payload, raw_json_text, *, forbidden_tokens=(), forbidden_trip_ids=()):
    """Enforce RULE-002 whitelist and anti-leak invariants before writing output."""
    violations = []
    if not isinstance(payload, dict):
        raise AtlasLeakError(["payload must be a JSON object"])

    extra_top = set(payload.keys()) - ALLOWED_TOP_KEYS
    if extra_top:
        violations.append(f"unexpected top-level keys: {sorted(extra_top)}")

    profile = payload.get("profile")
    if not isinstance(profile, dict):
        violations.append("profile must be an object")
        profile = {}
    else:
        extra_prof = set(profile.keys()) - ALLOWED_PROFILE_KEYS
        if extra_prof:
            violations.append(f"unexpected profile keys: {sorted(extra_prof)}")

    summary = payload.get("summary_expenses")
    if not isinstance(summary, dict):
        violations.append("summary_expenses must be an object")
        summary = {}
    else:
        extra_sum = set(summary.keys()) - ALLOWED_SUMMARY_KEYS
        if extra_sum:
            violations.append(f"unexpected summary_expenses keys: {sorted(extra_sum)}")

    _walk_keys(payload, "", violations, FORBIDDEN_KEYS_ANYWHERE_LOWER)

    trips = payload.get("trips")
    if not isinstance(trips, list):
        violations.append("trips must be a list")
        trips = []
    _walk_keys(trips, "trips", violations, FORBIDDEN_KEYS_IN_TRIPS_LOWER)

    forbidden_id_set = set(forbidden_trip_ids)
    for idx, trip in enumerate(trips):
        if not isinstance(trip, dict):
            violations.append(f"trips[{idx}] must be an object")
            continue
        extra_trip = set(trip.keys()) - ALLOWED_TRIP_KEYS
        if extra_trip:
            violations.append(f"unexpected trips[{idx}] keys: {sorted(extra_trip)}")
        tid = trip.get("id")
        if tid in forbidden_id_set:
            violations.append(f"non-public/deleted/incomplete trip id={tid} exported at trips[{idx}]")
        if trip.get("status") != "completed":
            violations.append(f"trip id={tid} has non-completed status={trip.get('status')}")

        # Check visible text fields & public evaluation for currency / tier leaks.
        for field in ("title", "tagline", "destination_label", "tags"):
            _walk_text_for_privacy(trip.get(field), f"trips[{idx}].{field}", violations)
        legs = trip.get("legs") or []
        if not isinstance(legs, list):
            violations.append(f"trips[{idx}].legs must be a list")
            legs = []
        for li, leg in enumerate(legs):
            if not isinstance(leg, dict):
                violations.append(f"trips[{idx}].legs[{li}] must be an object")
                continue
            extra_leg = set(leg.keys()) - ALLOWED_LEG_KEYS
            if extra_leg:
                violations.append(f"unexpected trips[{idx}].legs[{li}] keys: {sorted(extra_leg)}")
            days = leg.get("days") or []
            if not isinstance(days, list):
                violations.append(f"trips[{idx}].legs[{li}].days must be a list")
                days = []
            for di, day in enumerate(days):
                if not isinstance(day, dict):
                    violations.append(f"trips[{idx}].legs[{li}].days[{di}] must be an object")
                    continue
                extra_day = set(day.keys()) - ALLOWED_DAY_KEYS
                if extra_day:
                    violations.append(f"unexpected trips[{idx}].legs[{li}].days[{di}] keys: {sorted(extra_day)}")
                for field in ("highlights", "activities", "transport", "accommodation"):
                    _walk_text_for_privacy(
                        day.get(field),
                        f"trips[{idx}].legs[{li}].days[{di}].{field}",
                        violations,
                    )
        ev = trip.get("public_evaluation")
        if ev is not None:
            if not isinstance(ev, dict):
                violations.append(f"trips[{idx}].public_evaluation must be an object")
            else:
                extra_eval = set(ev.keys()) - ALLOWED_EVAL_KEYS
                if extra_eval:
                    violations.append(f"unexpected trips[{idx}].public_evaluation keys: {sorted(extra_eval)}")
                _walk_text_for_privacy(ev, f"trips[{idx}].public_evaluation", violations)
                dims = ev.get("dimensions") or {}
                if isinstance(dims, dict):
                    for dim_key in REQUIRED_REDACTED_EMPTY_DIMS:
                        dim = dims.get(dim_key)
                        if isinstance(dim, dict) and (dim.get("text") or "").strip():
                            violations.append(f"trips[{idx}].public_evaluation.dimensions.{dim_key}.text must be empty")

    # Wishlist nested whitelist & text privacy scan
    wishlist = payload.get("wishlist") or []
    if not isinstance(wishlist, list):
        violations.append("wishlist must be a list")
        wishlist = []
    for wi, item in enumerate(wishlist):
        if not isinstance(item, dict):
            violations.append(f"wishlist[{wi}] must be an object")
            continue
        extra_wl = set(item.keys()) - ALLOWED_WISHLIST_KEYS
        if extra_wl:
            violations.append(f"unexpected wishlist[{wi}] keys: {sorted(extra_wl)}")
        for field in ("country", "city", "continent"):
            _walk_text_for_privacy(item.get(field), f"wishlist[{wi}].{field}", violations)

    # RULE-002 summary aggregation safeguards
    by_year = summary.get("by_year") or []
    by_category = summary.get("by_category") or []
    if len(trips) < 2:
        if summary.get("total_expense") is not None:
            violations.append("summary_expenses.total_expense must be null when public trip count < 2")
        if summary.get("avg_expense_per_trip") is not None:
            violations.append("summary_expenses.avg_expense_per_trip must be null when public trip count < 2")
        if by_year:
            violations.append("summary_expenses.by_year must be empty when public trip count < 2")
        if by_category:
            violations.append("summary_expenses.by_category must be empty when public trip count < 2")
    for yi, item in enumerate(by_year):
        if not isinstance(item, dict):
            violations.append(f"summary_expenses.by_year[{yi}] must be an object")
            continue
        extra_y = set(item.keys()) - ALLOWED_BY_YEAR_KEYS
        if extra_y:
            violations.append(f"unexpected summary_expenses.by_year[{yi}] keys: {sorted(extra_y)}")
        if (item.get("trip_count") or 0) < 2:
            violations.append(f"summary_expenses.by_year[{yi}] exposes single-trip year {item.get('year')}")
    for ci, item in enumerate(by_category):
        if not isinstance(item, dict):
            violations.append(f"summary_expenses.by_category[{ci}] must be an object")
            continue
        extra_c = set(item.keys()) - ALLOWED_BY_CATEGORY_KEYS
        if extra_c:
            violations.append(f"unexpected summary_expenses.by_category[{ci}] keys: {sorted(extra_c)}")

    # Ensure zero DB share_token values appear anywhere in raw output text.
    for tok in forbidden_tokens:
        if tok and tok in raw_json_text:
            violations.append("detected raw share_token value in exported JSON")

    if violations:
        raise AtlasLeakError(violations)


def export_atlas(db_path: Path, output_path: Path, *, check_only=False, pretty=False, include_wishlist=True):
    engine, session = _open_readonly_session(db_path)
    try:
        forbidden_trip_ids, forbidden_tokens = collect_leak_context(session)
        payload, stats = build_public_atlas_payload(session, include_wishlist=include_wishlist)
    finally:
        session.close()
        engine.dispose()

    raw_text = json.dumps(
        payload,
        ensure_ascii=False,
        allow_nan=False,
        indent=2 if pretty else None,
        separators=None if pretty else (",", ":"),
    )
    assert_no_leaks(
        payload,
        raw_text,
        forbidden_tokens=forbidden_tokens,
        forbidden_trip_ids=forbidden_trip_ids,
    )

    raw_bytes = raw_text.encode("utf-8")
    gzip_bytes = gzip.compress(raw_bytes, compresslevel=6)
    stats["bytes"] = len(raw_bytes)
    stats["gzip_bytes"] = len(gzip_bytes)
    stats["hidden_single_trip_years"] = payload["summary_expenses"]["hidden_single_trip_years"]
    stats["written"] = False

    if not check_only:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(prefix=".atlas-export-", suffix=".tmp", dir=str(output_path.parent))
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(raw_bytes)
            os.chmod(tmp_name, 0o644)
            os.replace(tmp_name, output_path)
        except Exception:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)
            raise
        stats["written"] = True

    return stats


def main(argv=None):
    parser = argparse.ArgumentParser(description="Export redacted Soul's Travel public atlas JSON (read-only).")
    parser.add_argument("--db", type=Path, default=BACKEND_DIR / "travel.db", help="Path to SQLite travel.db")
    parser.add_argument(
        "--output",
        type=Path,
        default=REPO_ROOT / "frontend" / "public" / "atlas-data.json",
        help="Destination path for atlas-data.json",
    )
    parser.add_argument("--check-only", "--dry-run", action="store_true", dest="check_only", help="Validate without writing file")
    parser.add_argument("--pretty", action="store_true", help="Pretty-print JSON output")
    parser.add_argument("--no-wishlist", action="store_true", help="Exclude wishlist places from export")
    args = parser.parse_args(argv)

    try:
        stats = export_atlas(
            args.db,
            args.output,
            check_only=args.check_only,
            pretty=args.pretty,
            include_wishlist=not args.no_wishlist,
        )
    except (FileNotFoundError, AtlasLeakError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    action = "CHECKED (dry-run)" if args.check_only else f"EXPORTED -> {args.output}"
    print(f"[OK] {action}")
    print(f"  trips={stats['trip_count']}, wishlist={stats['wishlist_count']}")
    print(f"  size={stats['bytes']:,} bytes ({stats['bytes'] / 1024:.1f} KB), gzip={stats['gzip_bytes']:,} bytes ({stats['gzip_bytes'] / 1024:.1f} KB)")
    if stats["missing_coords"]:
        print(f"  WARNING missing coords: {stats['missing_coords']}")
    if stats["estimated_coords"]:
        print(f"  INFO estimated coords: {stats['estimated_coords']}")
    if stats.get("hidden_single_trip_years") == 1:
        print("  WARNING: exactly 1 single-trip year was hidden from by_year; total_expense minus sum(by_year) could infer that year's trip total")
    if stats["bytes"] > 150 * 1024:
        print("  WARNING: atlas-data.json exceeds 150 KB target budget")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
