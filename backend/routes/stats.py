import json
from collections import Counter, defaultdict
from datetime import timedelta
from flask import Blueprint, jsonify, request
from database import get_session
from models import Trip, UserProfile
from services.continent_map import get_continent, TOTAL_WORLD_COUNTRIES
from services.evaluator import is_sightseeing_leg
from services.geo import EARTH_CIRCUMFERENCE_KM, compute_trip_route, resolve_home_coord

stats_bp = Blueprint("stats", __name__)


def _get_home_city(session):
    profile = session.query(UserProfile).first()
    city = (profile.home_city or "").strip() if profile else ""
    return city or "北京"


PENDING_PLACEHOLDER = "[待确认]"


def _parse_stats_filters():
    """Parse optional ?year=YYYY and ?public_only=1 filters."""
    raw_year = request.args.get("year")
    year = None
    if raw_year is not None and raw_year != "" and raw_year.lower() != "all":
        try:
            year = int(raw_year)
        except ValueError:
            return None, False, (jsonify({"error": "Invalid year parameter"}), 400)
    public_only = request.args.get("public_only", "").lower() in ("1", "true", "yes")
    return year, public_only, None


def _completed_trips(session, year=None, public_only=False):
    q = session.query(Trip).filter(
        Trip.status == "completed", Trip.is_deleted == False  # noqa: E712
    )
    if public_only:
        q = q.filter(Trip.is_public == True)  # noqa: E712
    trips = q.order_by(Trip.start_date).all()
    if year is not None:
        trips = [t for t in trips if t.start_date.year == year]
    return trips


def _valid_sightseeing_legs(trip):
    """返回该 trip 中所有有效游览 leg（排除纯中转 / 纯机场 / 返程终点）。"""
    return [
        leg for leg in trip.legs
        if is_sightseeing_leg(leg.to_dict(include_days=True))
    ]


def _trip_countries(trip):
    """返回 trip 去重后的有效游览国家列表（排除待确认及非游览段），顺序按 leg 顺序。"""
    seen = []
    for leg in _valid_sightseeing_legs(trip):
        if leg.country and leg.country != PENDING_PLACEHOLDER and leg.country not in seen:
            seen.append(leg.country)
    return seen


def _trip_primary_country(trip):
    """返回该 trip 的代表国家：有效游览 leg 数最多的国家。用于按国家归属花费。"""
    counter = Counter()
    for leg in _valid_sightseeing_legs(trip):
        if leg.country and leg.country != PENDING_PLACEHOLDER:
            counter[leg.country] += 1
    if not counter:
        return None
    return counter.most_common(1)[0][0]


def _trip_destination_label(trip):
    """以有效游览 leg 顺序拼出目的地标签，中国展示城市，其他国家展示国家名。"""
    seen = []
    for leg in _valid_sightseeing_legs(trip):
        if not leg.country or leg.country == PENDING_PLACEHOLDER:
            continue
        label = leg.city if leg.country == "中国" else leg.country
        if label and label != PENDING_PLACEHOLDER and label not in seen:
            seen.append(label)
    return " · ".join(seen)


def _companion_type(count):
    if not count or count <= 1:
        return "独行"
    if count == 2:
        return "结伴"
    return "家庭/多人"


@stats_bp.route("/api/stats/overview")
def overview():
    year, public_only, err = _parse_stats_filters()
    if err:
        return err
    session = get_session()
    try:
        all_trips = _completed_trips(session, year=None, public_only=public_only)
        available_years = sorted({t.start_date.year for t in all_trips}, reverse=True)
        trips = [t for t in all_trips if year is None or t.start_date.year == year]

        total_trips = len(trips)
        total_days = sum(max((t.end_date - t.start_date).days, 0) for t in trips)
        total_days_inclusive = sum(max((t.end_date - t.start_date).days + 1, 1) for t in trips)
        countries = set()
        cities = set()
        continents = set()
        for t in trips:
            for leg in _valid_sightseeing_legs(t):
                if leg.country and leg.country != PENDING_PLACEHOLDER:
                    countries.add(leg.country)
                    continents.add(get_continent(leg.country))
                if (
                    leg.city
                    and leg.city != PENDING_PLACEHOLDER
                    and leg.country
                    and leg.country != PENDING_PLACEHOLDER
                ):
                    cities.add(leg.city)
        hide_expense_totals = public_only and (year is not None or total_trips < 2)
        total_expense = None if hide_expense_totals else round(sum(_trip_total_expense(t) for t in trips), 2)
        avg_expense = None if hide_expense_totals else (round(total_expense / total_trips, 2) if total_trips else 0)
        rated_scores = [t.evaluation.overall_score for t in trips if t.evaluation]
        avg_score = round(sum(rated_scores) / len(rated_scores), 1) if rated_scores else None

        home_city = _get_home_city(session)
        total_km = 0
        has_estimated_km = False
        for t in trips:
            rt = compute_trip_route(_valid_sightseeing_legs(t), home_city)
            total_km += rt["total_km"]
            if rt["has_estimated"]:
                has_estimated_km = True
        earth_laps = round(total_km / EARTH_CIRCUMFERENCE_KM, 1)

        first_trip_date = min((t.start_date for t in trips), default=None)
        last_trip_date = max((t.start_date for t in trips), default=None)
        world_coverage = round(len(countries) / TOTAL_WORLD_COUNTRIES * 100, 1)

        return jsonify({
            "year": year,
            "available_years": available_years,
            "total_trips": total_trips,
            "total_days": total_days,
            "total_days_inclusive": total_days_inclusive,
            "total_countries": len(countries),
            "total_cities": len(cities),
            "total_continents": len([c for c in continents if c != "其他"]),
            "total_km": total_km,
            "earth_laps": earth_laps,
            "has_estimated_km": has_estimated_km,
            "total_expense": total_expense,
            "avg_expense_per_trip": avg_expense,
            "avg_score": avg_score,
            "rated_count": len(rated_scores),
            "first_trip_date": first_trip_date.isoformat() if first_trip_date else None,
            "last_trip_date": last_trip_date.isoformat() if last_trip_date else None,
            "world_coverage": world_coverage,
        })
    finally:
        session.close()


@stats_bp.route("/api/stats/destinations")
def destinations():
    year, public_only, err = _parse_stats_filters()
    if err:
        return err
    session = get_session()
    try:
        trips = _completed_trips(session, year=year, public_only=public_only)
        country_counts = {}
        city_counts = {}
        continent_countries = defaultdict(set)
        continent_trips = Counter()
        country_cities = defaultdict(list)
        country_trip_records = defaultdict(list)
        country_first_visit = {}

        for trip in sorted(trips, key=lambda t: t.start_date, reverse=True):
            trip_countries = _trip_countries(trip)
            trip_continents_seen = set()
            trip_cities_by_country = defaultdict(list)
            for leg in _valid_sightseeing_legs(trip):
                if (
                    leg.city
                    and leg.city != PENDING_PLACEHOLDER
                    and leg.country
                    and leg.country != PENDING_PLACEHOLDER
                ):
                    city_counts[leg.city] = city_counts.get(leg.city, 0) + 1
                    if leg.city not in trip_cities_by_country[leg.country]:
                        trip_cities_by_country[leg.country].append(leg.city)
                    if leg.city not in country_cities[leg.country]:
                        country_cities[leg.country].append(leg.city)

            for country in trip_countries:
                country_counts[country] = country_counts.get(country, 0) + 1
                prev_first = country_first_visit.get(country)
                if prev_first is None or trip.start_date < prev_first:
                    country_first_visit[country] = trip.start_date
                cont = get_continent(country)
                continent_countries[cont].add(country)
                trip_continents_seen.add(cont)
                record = {
                    "id": trip.id,
                    "title": trip.title,
                    "start_date": trip.start_date.isoformat(),
                    "end_date": trip.end_date.isoformat(),
                    "tagline": trip.tagline or "",
                    "cities": trip_cities_by_country[country],
                    "evaluation_score": trip.evaluation.overall_score if trip.evaluation else None,
                }
                if not public_only:
                    record["total_expense"] = round(_trip_total_expense(trip), 2)
                country_trip_records[country].append(record)

            for cont in trip_continents_seen:
                continent_trips[cont] += 1

        by_continent = sorted(
            [
                {
                    "continent": cont,
                    "country_count": len(countries),
                    "trip_count": continent_trips[cont],
                    "countries": sorted(countries),
                }
                for cont, countries in continent_countries.items()
            ],
            key=lambda x: -x["country_count"],
        )

        country_details = [
            {
                "country": country,
                "continent": get_continent(country),
                "visit_count": count,
                "first_visit_date": country_first_visit[country].isoformat() if country in country_first_visit else None,
                "first_visit_ym": country_first_visit[country].strftime("%Y.%m") if country in country_first_visit else None,
                "cities": country_cities[country],
                "trips": country_trip_records[country],
            }
            for country, count in sorted(country_counts.items(), key=lambda x: -x[1])
        ]

        return jsonify({
            "countries": sorted(country_counts.items(), key=lambda x: -x[1]),
            "cities": sorted(city_counts.items(), key=lambda x: -x[1]),
            "by_continent": by_continent,
            "country_details": country_details,
        })
    finally:
        session.close()


@stats_bp.route("/api/stats/expenses")
def expense_stats():
    year, public_only, err = _parse_stats_filters()
    if err:
        return err
    session = get_session()
    try:
        trips = _completed_trips(session, year=year, public_only=public_only)
        cat_totals = defaultdict(float)
        year_totals = defaultdict(float)
        year_trip_counts = Counter()

        for t in trips:
            t_total = _trip_total_expense(t)
            year_totals[t.start_date.year] += t_total
            year_trip_counts[t.start_date.year] += 1
            for e in t.expenses:
                cat_totals[e.category] += e.amount

        by_category = [
            {"category": c, "total": round(amt, 2)}
            for c, amt in sorted(cat_totals.items(), key=lambda x: -x[1])
        ]

        all_by_year = [
            {
                "year": y,
                "total": round(year_totals[y], 2),
                "trip_count": year_trip_counts[y],
            }
            for y in sorted(year_totals.keys())
        ]

        if public_only:
            # RULE-002: 公开态仅展示公开行程数 >= 2 的年份汇总及非单程类别明细，防止反推单程金额
            public_years = [item for item in all_by_year if item["trip_count"] >= 2]
            hidden_count = len(all_by_year) - len(public_years)
            hide_cat = len(trips) < 2
            return jsonify({
                "by_category": [] if hide_cat else by_category,
                "by_year": public_years,
                "hidden_single_trip_years": hidden_count,
            })

        by_trip = [
            {"trip_id": t.id, "title": t.title, "total": round(_trip_total_expense(t), 2)}
            for t in trips
            if _trip_total_expense(t) > 0
        ]

        per_day_trend = []
        for t in trips:
            days = max((t.end_date - t.start_date).days, 1)
            travelers = t.traveler_count or 1
            total = _trip_total_expense(t)
            per_day_trend.append({
                "trip_id": t.id,
                "title": t.title,
                "per_person_per_day": round(total / travelers / days, 2),
            })

        country_totals = defaultdict(float)
        for t in trips:
            country = _trip_primary_country(t)
            if not country:
                continue
            country_totals[country] += _trip_total_expense(t)
        by_country = sorted(
            [{"country": c, "total": round(v, 2)} for c, v in country_totals.items()],
            key=lambda x: -x["total"],
        )

        return jsonify({
            "by_category": by_category,
            "by_trip": by_trip,
            "per_day_trend": per_day_trend,
            "by_year": all_by_year,
            "by_country": by_country,
        })
    finally:
        session.close()


def _trip_total_expense(trip):
    return sum(e.amount for e in trip.expenses)


def _trip_per_person_per_day(trip):
    days = max((trip.end_date - trip.start_date).days, 1)
    travelers = trip.traveler_count or 1
    total = _trip_total_expense(trip)
    return total / travelers / days


def _highlight_card(trip, value_label, value):
    return {
        "trip_id": trip.id,
        "title": trip.title,
        "destination_label": _trip_destination_label(trip),
        "start_date": trip.start_date.isoformat(),
        "value_label": value_label,
        "value": value,
    }


@stats_bp.route("/api/stats/highlights")
def highlights():
    """旅行之最：最早 / 最长 / 评分最高 / 最多城市 / 最常复访国；私有态含最贵 / 最省 / 评分最低。"""
    year, public_only, err = _parse_stats_filters()
    if err:
        return err
    session = get_session()
    try:
        trips = _completed_trips(session, year=year, public_only=public_only)
        result = {
            "earliest": None,
            "longest": None,
            "most_expensive": None,
            "cheapest_per_day": None,
            "highest_rated": None,
            "lowest_rated": None,
            "most_cities": None,
            "most_visited_country": None,
        }
        if not trips:
            return jsonify(result)

        earliest = min(trips, key=lambda t: t.start_date)
        result["earliest"] = _highlight_card(
            earliest, "出发日期", earliest.start_date.isoformat()
        )

        longest = max(trips, key=lambda t: (t.end_date - t.start_date).days)
        longest_days = (longest.end_date - longest.start_date).days
        result["longest"] = _highlight_card(longest, "晚", f"{longest_days} 晚")

        def _city_count(t):
            seen_c = set()
            for leg in _valid_sightseeing_legs(t):
                if leg.city and leg.city != PENDING_PLACEHOLDER and leg.country and leg.country != PENDING_PLACEHOLDER:
                    seen_c.add(leg.city)
            return len(seen_c)

        most_cities_trip = max(trips, key=_city_count)
        mc_count = _city_count(most_cities_trip)
        if mc_count > 0:
            result["most_cities"] = _highlight_card(
                most_cities_trip, "城市数", f"{mc_count} 城"
            )

        country_counter = Counter()
        for t in trips:
            for c in _trip_countries(t):
                country_counter[c] += 1
        if country_counter:
            top_country, top_visits = country_counter.most_common(1)[0]
            if top_visits > 1:
                mv_title = "重访是真爱"
            elif year is not None:
                mv_title = "年度到访国"
            else:
                mv_title = "到访国家"
            result["most_visited_country"] = {
                "trip_id": None,
                "country": top_country,
                "title": mv_title,
                "destination_label": "点击查看该国足迹抽屉",
                "start_date": None,
                "value_label": "到访次数",
                "value": f"{top_country} · {top_visits}次",
            }

        if not public_only:
            trips_with_expense = [t for t in trips if _trip_total_expense(t) > 0]
            if trips_with_expense:
                most_exp = max(trips_with_expense, key=_trip_total_expense)
                result["most_expensive"] = _highlight_card(
                    most_exp, "总花费", f"¥{round(_trip_total_expense(most_exp)):,}"
                )
                # 排除异常低（人均日 <50 元）避免错账干扰
                valid_cheap = [t for t in trips_with_expense if _trip_per_person_per_day(t) >= 50]
                if valid_cheap:
                    cheap = min(valid_cheap, key=_trip_per_person_per_day)
                    result["cheapest_per_day"] = _highlight_card(
                        cheap, "人均日花费", f"¥{round(_trip_per_person_per_day(cheap))}"
                    )

        rated = [t for t in trips if t.evaluation is not None]
        if rated:
            highest = max(rated, key=lambda t: t.evaluation.overall_score)
            lowest = min(rated, key=lambda t: t.evaluation.overall_score)
            result["highest_rated"] = _highlight_card(
                highest, "评分", f"{highest.evaluation.overall_score} 分"
            )
            if lowest.id != highest.id:
                result["lowest_rated"] = _highlight_card(
                    lowest, "评分", f"{lowest.evaluation.overall_score} 分"
                )

        return jsonify(result)
    finally:
        session.close()


@stats_bp.route("/api/stats/timeline")
def timeline():
    """时间与同行画像：月份分布 + 旅伴类型。"""
    year, public_only, err = _parse_stats_filters()
    if err:
        return err
    session = get_session()
    try:
        trips = _completed_trips(session, year=year, public_only=public_only)
        by_month = [{"month": m, "trip_count": 0} for m in range(1, 13)]
        companion = Counter()
        for t in trips:
            by_month[t.start_date.month - 1]["trip_count"] += 1
            companion[_companion_type(t.traveler_count)] += 1

        companion_order = ["独行", "结伴", "家庭/多人"]
        by_companion = [
            {"type": t, "count": companion.get(t, 0)} for t in companion_order
        ]

        return jsonify({
            "by_month": by_month,
            "by_companion": by_companion,
        })
    finally:
        session.close()


@stats_bp.route("/api/stats/rhythm")
def rhythm_matrix():
    """跨年旅行节律热力矩阵（RULE-005）：按自然日含首尾拆分到 (year, month)。"""
    _, public_only, err = _parse_stats_filters()
    if err:
        return err
    session = get_session()
    try:
        trips = _completed_trips(session, year=None, public_only=public_only)
        if not trips:
            return jsonify({
                "years": [],
                "min_year": None,
                "max_year": None,
                "cells": [],
                "total_days_inclusive": 0,
            })

        cell_days = Counter()
        cell_trips = defaultdict(dict)  # {(y, m): {trip_id: {...}}}
        total_days = 0

        for trip in trips:
            if not trip.start_date or not trip.end_date or trip.end_date < trip.start_date:
                continue
            dest_label = _trip_destination_label(trip)
            per_month = Counter()
            cur = trip.start_date
            while cur <= trip.end_date:
                key = (cur.year, cur.month)
                cell_days[key] += 1
                per_month[key] += 1
                total_days += 1
                cur += timedelta(days=1)
            for key, days_in_month in per_month.items():
                cell_trips[key][trip.id] = {
                    "id": trip.id,
                    "title": trip.title,
                    "destination_label": dest_label,
                    "days_in_month": days_in_month,
                    "start_date": trip.start_date.isoformat(),
                    "end_date": trip.end_date.isoformat(),
                }

        if not cell_days:
            return jsonify({
                "years": [],
                "min_year": None,
                "max_year": None,
                "cells": [],
                "total_days_inclusive": 0,
            })

        min_year = min(y for y, _ in cell_days.keys())
        max_year = max(y for y, _ in cell_days.keys())
        years = list(range(max_year, min_year - 1, -1))
        cells = []
        for (y, m), days in sorted(cell_days.items()):
            cells.append({
                "year": y,
                "month": m,
                "days": days,
                "trips": list(cell_trips[(y, m)].values()),
            })

        return jsonify({
            "years": years,
            "min_year": min_year,
            "max_year": max_year,
            "cells": cells,
            "total_days_inclusive": total_days,
        })
    finally:
        session.close()


@stats_bp.route("/api/stats/routes")
def route_stats():
    """航线弧线与累计跨越里程（RULE-007）。"""
    year, public_only, err = _parse_stats_filters()
    if err:
        return err
    session = get_session()
    try:
        home_city = _get_home_city(session)
        resolved_home, home_coord, home_country = resolve_home_coord(home_city)
        trips = _completed_trips(session, year=year, public_only=public_only)

        total_km = 0
        has_estimated = bool(home_coord["estimated"])
        seg_map = {}
        city_map = {}

        for trip in trips:
            rt = compute_trip_route(_valid_sightseeing_legs(trip), resolved_home)
            total_km += rt["total_km"]
            if rt["has_estimated"]:
                has_estimated = True

            for pt in rt["points"]:
                ck = (pt["city"], pt["country"])
                if ck not in city_map:
                    city_map[ck] = {
                        "city": pt["city"],
                        "country": pt["country"],
                        "continent": get_continent(pt["country"]),
                        "lat": pt["lat"],
                        "lng": pt["lng"],
                        "visits": 0,
                        "estimated": pt["estimated"],
                    }
                city_map[ck]["visits"] += 1

            for seg in rt["segments"]:
                a_key = (seg["from_city"], seg["from_country"])
                b_key = (seg["to_city"], seg["to_country"])
                pair_key = (a_key, b_key) if a_key <= b_key else (b_key, a_key)
                if pair_key not in seg_map:
                    seg_map[pair_key] = {
                        "from_city": seg["from_city"],
                        "to_city": seg["to_city"],
                        "from_country": seg["from_country"],
                        "to_country": seg["to_country"],
                        "from_coord": seg["from_coord"],
                        "to_coord": seg["to_coord"],
                        "km": seg["km"],
                        "is_international": seg["is_international"],
                        "estimated": seg["estimated"],
                        "count": 0,
                        "trip_ids": [],
                    }
                entry = seg_map[pair_key]
                entry["count"] += 1
                if trip.id not in entry["trip_ids"]:
                    entry["trip_ids"].append(trip.id)

        earth_laps = round(total_km / EARTH_CIRCUMFERENCE_KM, 1)
        return jsonify({
            "year": year,
            "home_city": resolved_home,
            "home_country": home_country,
            "home_coord": [home_coord["lng"], home_coord["lat"]],
            "total_km": total_km,
            "earth_laps": earth_laps,
            "has_estimated": has_estimated,
            "trip_count": len(trips),
            "segments": sorted(seg_map.values(), key=lambda x: (-x["count"], -x["km"])),
            "city_points": sorted(city_map.values(), key=lambda x: -x["visits"]),
        })
    finally:
        session.close()


_SCORE_DIMS = ("pace", "accommodation", "transport", "attractions", "cost")


def _extract_dim_scores(evaluation):
    out = {}
    if not evaluation or not evaluation.evaluation_data:
        return out
    try:
        parsed = json.loads(evaluation.evaluation_data)
    except (json.JSONDecodeError, TypeError):
        return out
    dims = parsed.get("dimensions") or {}
    for key in _SCORE_DIMS:
        dim = dims.get(key)
        if isinstance(dim, dict) and isinstance(dim.get("score"), (int, float)):
            out[key] = float(dim["score"])
    return out


@stats_bp.route("/api/stats/scores")
def score_evolution():
    """历年五维评分进化折线（REQ-015：详细折线仅私有工作台返回）。"""
    year, public_only, err = _parse_stats_filters()
    if err:
        return err
    session = get_session()
    try:
        all_trips = _completed_trips(session, year=None, public_only=public_only)
        all_rated = [t.evaluation.overall_score for t in all_trips if t.evaluation is not None]
        historical_avg = round(sum(all_rated) / len(all_rated), 1) if all_rated else None

        if public_only:
            return jsonify({
                "historical_avg": historical_avg,
                "rated_count": len(all_rated),
                "by_trip": [],
                "by_year": [],
            })

        trips = [t for t in all_trips if year is None or t.start_date.year == year]
        by_trip = []
        year_buckets = defaultdict(lambda: defaultdict(list))

        for t in sorted(trips, key=lambda x: x.start_date):
            if t.evaluation is None:
                continue
            dim_scores = _extract_dim_scores(t.evaluation)
            row = {
                "trip_id": t.id,
                "title": t.title,
                "start_date": t.start_date.isoformat(),
                "year": t.start_date.year,
                "overall": t.evaluation.overall_score,
            }
            year_buckets[t.start_date.year]["overall"].append(float(t.evaluation.overall_score))
            for key in _SCORE_DIMS:
                if key in dim_scores:
                    row[key] = round(dim_scores[key], 1)
                    year_buckets[t.start_date.year][key].append(dim_scores[key])
            by_trip.append(row)

        by_year = []
        for yr in sorted(year_buckets.keys()):
            bucket = year_buckets[yr]
            item = {
                "year": yr,
                "trip_count": len(bucket["overall"]),
                "overall": round(sum(bucket["overall"]) / len(bucket["overall"]), 1),
            }
            for key in _SCORE_DIMS:
                vals = bucket.get(key)
                if vals:
                    item[key] = round(sum(vals) / len(vals), 1)
            by_year.append(item)

        return jsonify({
            "historical_avg": historical_avg,
            "rated_count": len(all_rated),
            "by_trip": by_trip,
            "by_year": by_year,
        })
    finally:
        session.close()
