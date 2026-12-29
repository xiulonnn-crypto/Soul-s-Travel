import json
from datetime import date
from flask import Blueprint, request, jsonify
from database import get_session
from models import Trip, Leg, TripDay, Expense, TripEvaluation, UserProfile, _parse_tags
from routes.profile import _get_or_create_profile
from services.evaluator import is_sightseeing_leg
from services.geo import compute_trip_route

trips_bp = Blueprint("trips", __name__)

PENDING_PLACEHOLDER = "[待确认]"


def _sync_visited_destinations(session):
    """汇总已完成行程的 leg，写入 UserProfile.visited_countries_cities。

    按 (trip_id, country) 分组，每次行程独立一条记录，时间取 Trip.start_date 所在年月。
    格式：{country: [{"date": "YYYY-MM", "cities": [...]}, ...]}

    与 Trip.to_dict(include_summary=True) 生成 destination_label 的语义保持一致：
    返程终点 / 纯中转（无任何游览证据）的 leg 不计入「去过的地方」，避免把仅经停
    的城市错误聚合为已去过（典型如返程当日的北京、5h 转机的文莱）。
    """
    trips = (
        session.query(Trip)
        .filter(Trip.status == "completed")
        .filter(Trip.is_deleted == False)  # noqa: E712
        .order_by(Trip.start_date)
        .all()
    )
    # {(trip_id, country): {"date": "YYYY-MM", "cities": [...]}}
    trip_country: dict = {}
    for trip in trips:
        for leg in trip.legs:
            if not is_sightseeing_leg(leg.to_dict(include_days=True)):
                continue
            if (
                not leg.country or leg.country == PENDING_PLACEHOLDER
                or not leg.city or leg.city == PENDING_PLACEHOLDER
            ):
                continue
            key = (trip.id, leg.country)
            if key not in trip_country:
                trip_country[key] = {
                    "date": f"{trip.start_date.year:04d}-{trip.start_date.month:02d}",
                    "cities": [],
                }
            if leg.city not in trip_country[key]["cities"]:
                trip_country[key]["cities"].append(leg.city)

    nested: dict = {}
    for (_, country), data in trip_country.items():
        nested.setdefault(country, []).append(data)

    profile = _get_or_create_profile(session)
    profile.visited_countries_cities = json.dumps(nested, ensure_ascii=False)
    session.commit()


def _parse_date(s, fallback=None):
    if s:
        return date.fromisoformat(s)
    if fallback:
        return fallback if isinstance(fallback, date) else date.fromisoformat(fallback)
    return None


def _is_truthy(val):
    return str(val or "").lower() in ("1", "true", "yes")


def _normalize_tags(raw):
    if raw is None:
        return []
    if isinstance(raw, str):
        try:
            parsed = json.loads(raw)
            items = parsed if isinstance(parsed, list) else raw.replace("，", ",").split(",")
        except json.JSONDecodeError:
            items = raw.replace("，", ",").split(",")
    elif isinstance(raw, list):
        items = raw
    else:
        return []
    seen = []
    for item in items:
        s = str(item).strip()
        if s and s not in seen:
            seen.append(s[:16])
        if len(seen) >= 6:
            break
    return seen


def _draft_meta_for_trip(trip):
    """Deterministic local rule-based tagline & tags drafter (no external API needed)."""
    cities = []
    countries = []
    activities = []
    for leg in trip.legs:
        ld = leg.to_dict(include_days=True)
        if not is_sightseeing_leg(ld):
            continue
        if leg.country and leg.country != PENDING_PLACEHOLDER and leg.country not in countries:
            countries.append(leg.country)
        if leg.city and leg.city != PENDING_PLACEHOLDER and leg.city not in cities:
            cities.append(leg.city)
        for day in ld.get("days", []):
            activities.extend(day.get("activities") or [])

    days_incl = max((trip.end_date - trip.start_date).days + 1, 1)
    month = trip.start_date.month
    season = "春" if month in (3, 4, 5) else "夏" if month in (6, 7, 8) else "秋" if month in (9, 10, 11) else "冬"
    all_text = " ".join([trip.title or "", " ".join(cities), " ".join(countries), " ".join(activities)])

    tags = []
    tag_rules = [
        ("海岛", ["海", "岛", "湾", "潜", "沙滩", "马尔代夫", "富国岛", "宿雾", "兰卡威", "美瑞莎", "冲绳", "济州"]),
        ("自然", ["草原", "湖", "山", "保护区", "Safari", "马赛马拉", "峡湾", "冰川", "国家公园", "瀑布", "红海"]),
        ("人文", ["博物", "古", "寺", "庙", "城", "皇宫", "金字塔", "神庙", "佛塔", "卢克索", "阿斯旺", "庆州", "京都", "奈良"]),
        ("美食", ["夜市", "美食", "拉面", "海鲜", "市场", "米其林"]),
        ("都市", ["东京", "伦敦", "悉尼", "墨尔本", "新加坡", "首尔", "吉隆坡", "维也纳", "哥本哈根", "赫尔辛基", "斯德哥尔摩", "曼谷"]),
        ("极光", ["极光", "特罗姆瑟", "北欧", "挪威", "芬兰"]),
    ]
    for tag, keywords in tag_rules:
        if any(kw in all_text for kw in keywords) and tag not in tags:
            tags.append(tag)
        if len(tags) >= 3:
            break

    if (trip.traveler_count or 1) >= 4:
        if "家庭" not in tags and len(tags) < 4:
            tags.append("家庭")
    elif (trip.traveler_count or 1) == 1:
        if "独行" not in tags and len(tags) < 4:
            tags.append("独行")
    if days_incl >= 10 and "长线" not in tags and len(tags) < 4:
        tags.append("长线")
    if not tags:
        tags.append(f"{season}日漫游")

    place_str = " · ".join(countries[:3]) if countries else (trip.title or "远方")
    if len(cities) >= 2:
        route_hint = "、".join(cities[:3]) + (f" 等 {len(cities)} 城" if len(cities) > 3 else "")
        tagline = f"{trip.start_date.year} 年{season}天走过 {route_hint}，{days_incl} 日慢行{place_str}"
    elif cities:
        tagline = f"{trip.start_date.year} 年{season}天的 {cities[0]} {days_incl} 日记忆"
    else:
        tagline = f"{trip.start_date.year} 年{season}天的 {days_incl} 日{place_str}远行"

    return {"id": trip.id, "tagline": tagline[:40], "tags": tags[:3]}


@trips_bp.route("/api/trips", methods=["GET"])
def list_trips():
    session = get_session()
    try:
        q = session.query(Trip).filter(Trip.is_deleted == False)  # noqa: E712
        public_only = _is_truthy(request.args.get("public_only"))
        if public_only:
            q = q.filter(Trip.is_public == True, Trip.status == "completed")  # noqa: E712
        status = request.args.get("status")
        year = request.args.get("year")
        search = request.args.get("search")
        if status and not public_only:
            q = q.filter(Trip.status == status)
        if year:
            try:
                y_int = int(year)
            except ValueError:
                return jsonify({"error": "Invalid year parameter"}), 400
            q = q.filter(Trip.start_date >= date(y_int, 1, 1),
                         Trip.start_date <= date(y_int, 12, 31))
        if search:
            q = q.filter(Trip.title.contains(search))
        trips = q.order_by(Trip.start_date.desc()).all()
        return jsonify([
            t.to_dict(include_summary=True, redact_expense=public_only)
            for t in trips
        ])
    finally:
        session.close()


def _historical_avg_score(session, public_only=False):
    q = session.query(Trip).filter(
        Trip.is_deleted == False,  # noqa: E712
        Trip.status == "completed",
    )
    if public_only:
        q = q.filter(Trip.is_public == True)  # noqa: E712
    scores = [t.evaluation.overall_score for t in q.all() if t.evaluation is not None]
    return round(sum(scores) / len(scores), 1) if scores else None


@trips_bp.route("/api/trips/<int:trip_id>", methods=["GET"])
def get_trip(trip_id):
    session = get_session()
    try:
        trip = session.query(Trip).get(trip_id)
        public_only = _is_truthy(request.args.get("public_only"))
        if not trip or trip.is_deleted:
            return jsonify({"error": "Trip not found"}), 404
        if public_only and (not trip.is_public or trip.status != "completed"):
            return jsonify({"error": "Trip not found"}), 404
        payload = trip.to_dict(
            include_legs=True,
            include_expenses=not public_only,
            include_summary=True,
            redact_expense=public_only,
        )
        profile = session.query(UserProfile).first()
        home_city = (profile.home_city or "").strip() if profile else "北京"
        valid_legs = [
            leg for leg in trip.legs
            if is_sightseeing_leg(leg.to_dict(include_days=True))
        ]
        payload["route"] = compute_trip_route(valid_legs, home_city or "北京")
        payload["historical_avg_score"] = _historical_avg_score(session, public_only=public_only)
        return jsonify(payload)
    finally:
        session.close()


@trips_bp.route("/api/trips", methods=["POST"])
def create_trip():
    session = get_session()
    try:
        data = request.json
        trip_start = _parse_date(data.get("start_date"))
        trip_end = _parse_date(data.get("end_date"))
        if not trip_start or not trip_end:
            return jsonify({"error": "请填写行程开始和结束日期"}), 400

        trip = Trip(
            title=data["title"],
            start_date=trip_start,
            end_date=trip_end,
            traveler_count=data.get("traveler_count", 1),
            description=data.get("description"),
            tagline=(data.get("tagline") or "").strip(),
            tags=json.dumps(_normalize_tags(data.get("tags")), ensure_ascii=False),
            is_featured=bool(data.get("is_featured", False)),
            is_public=bool(data.get("is_public", True)),
            cover_image=data.get("cover_image"),
            status=data.get("status", "completed"),
        )
        session.add(trip)
        session.flush()

        for leg_data in data.get("legs", []):
            leg = Leg(
                trip_id=trip.id,
                order_index=leg_data["order_index"],
                city=leg_data["city"],
                country=leg_data["country"],
                start_date=_parse_date(leg_data.get("start_date"), trip_start),
                end_date=_parse_date(leg_data.get("end_date"), trip_end),
            )
            session.add(leg)
            session.flush()

            for day_data in leg_data.get("days", []):
                day_date = _parse_date(day_data.get("date"), trip_start)
                day = TripDay(
                    leg_id=leg.id,
                    day_number=day_data["day_number"],
                    date=day_date,
                    description=day_data.get("description"),
                    highlights=day_data.get("highlights"),
                    activities=json.dumps(day_data.get("activities", []), ensure_ascii=False),
                    transport=json.dumps(day_data.get("transport", []), ensure_ascii=False),
                    accommodation=day_data.get("accommodation"),
                )
                session.add(day)

        for exp_data in data.get("expenses", []):
            expense = Expense(
                trip_id=trip.id,
                leg_id=exp_data.get("leg_id"),
                trip_day_id=exp_data.get("trip_day_id"),
                category=exp_data["category"],
                amount=exp_data["amount"],
                currency=exp_data.get("currency", "CNY"),
                description=exp_data.get("description"),
                date=_parse_date(exp_data.get("date"), trip_start),
            )
            session.add(expense)

        session.commit()
        try:
            _sync_visited_destinations(session)
        except Exception:
            session.rollback()
        return jsonify(trip.to_dict(include_legs=True, include_expenses=True)), 201
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 400
    finally:
        session.close()


@trips_bp.route("/api/trips/<int:trip_id>", methods=["PUT"])
def update_trip(trip_id):
    session = get_session()
    try:
        trip = session.query(Trip).get(trip_id)
        if not trip:
            return jsonify({"error": "Trip not found"}), 404

        data = request.json
        structural_changed = False
        for field in ["title", "description", "cover_image", "status"]:
            if field in data:
                if field in ("title", "status") and getattr(trip, field) != data[field]:
                    structural_changed = True
                setattr(trip, field, data[field])
        if "tagline" in data:
            trip.tagline = (data["tagline"] or "").strip()
        if "tags" in data:
            trip.tags = json.dumps(_normalize_tags(data["tags"]), ensure_ascii=False)
        if "is_featured" in data:
            trip.is_featured = bool(data["is_featured"])
        if "is_public" in data:
            trip.is_public = bool(data["is_public"])
        if "start_date" in data and data["start_date"]:
            new_start = _parse_date(data["start_date"])
            if new_start != trip.start_date:
                structural_changed = True
            trip.start_date = new_start
        if "end_date" in data and data["end_date"]:
            new_end = _parse_date(data["end_date"])
            if new_end != trip.end_date:
                structural_changed = True
            trip.end_date = new_end
        if "traveler_count" in data:
            if data["traveler_count"] != trip.traveler_count:
                structural_changed = True
            trip.traveler_count = data["traveler_count"]

        trip_start = trip.start_date
        trip_end = trip.end_date

        if "legs" in data:
            existing_legs_snap = [
                {
                    "order_index": leg.order_index,
                    "city": leg.city,
                    "country": leg.country,
                    "start_date": leg.start_date.isoformat(),
                    "end_date": leg.end_date.isoformat(),
                    "days": [
                        {
                            "day_number": day.day_number,
                            "date": day.date.isoformat(),
                            "description": day.description,
                            "highlights": day.highlights,
                            "activities": json.loads(day.activities) if day.activities else [],
                            "transport": json.loads(day.transport) if day.transport else [],
                            "accommodation": day.accommodation,
                        }
                        for day in leg.days
                    ],
                }
                for leg in trip.legs
            ]
            incoming_legs_snap = [
                {
                    "order_index": leg_data["order_index"],
                    "city": leg_data["city"],
                    "country": leg_data["country"],
                    "start_date": _parse_date(leg_data.get("start_date"), trip_start).isoformat(),
                    "end_date": _parse_date(leg_data.get("end_date"), trip_end).isoformat(),
                    "days": [
                        {
                            "day_number": day_data["day_number"],
                            "date": _parse_date(day_data.get("date"), trip_start).isoformat(),
                            "description": day_data.get("description"),
                            "highlights": day_data.get("highlights"),
                            "activities": day_data.get("activities") or [],
                            "transport": day_data.get("transport") or [],
                            "accommodation": day_data.get("accommodation"),
                        }
                        for day_data in leg_data.get("days", [])
                    ],
                }
                for leg_data in data["legs"]
            ]
            if incoming_legs_snap != existing_legs_snap:
                structural_changed = True
                for leg in trip.legs:
                    session.delete(leg)
                session.flush()

                for leg_data in data["legs"]:
                    leg = Leg(
                        trip_id=trip.id,
                        order_index=leg_data["order_index"],
                        city=leg_data["city"],
                        country=leg_data["country"],
                        start_date=_parse_date(leg_data.get("start_date"), trip_start),
                        end_date=_parse_date(leg_data.get("end_date"), trip_end),
                    )
                    session.add(leg)
                    session.flush()

                    for day_data in leg_data.get("days", []):
                        day_date = _parse_date(day_data.get("date"), trip_start)
                        day = TripDay(
                            leg_id=leg.id,
                            day_number=day_data["day_number"],
                            date=day_date,
                            description=day_data.get("description"),
                            highlights=day_data.get("highlights"),
                            activities=json.dumps(day_data.get("activities", []), ensure_ascii=False),
                            transport=json.dumps(day_data.get("transport", []), ensure_ascii=False),
                            accommodation=day_data.get("accommodation"),
                        )
                        session.add(day)

        if "expenses" in data:
            existing_exp_snap = [
                {
                    "category": e.category,
                    "amount": float(e.amount),
                    "currency": e.currency or "CNY",
                    "description": e.description,
                    "date": e.date.isoformat(),
                    "leg_id": e.leg_id,
                    "trip_day_id": e.trip_day_id,
                }
                for e in trip.expenses
            ]
            incoming_exp_snap = [
                {
                    "category": exp_data["category"],
                    "amount": float(exp_data["amount"]),
                    "currency": exp_data.get("currency", "CNY"),
                    "description": exp_data.get("description"),
                    "date": _parse_date(exp_data.get("date"), trip_start).isoformat(),
                    "leg_id": exp_data.get("leg_id"),
                    "trip_day_id": exp_data.get("trip_day_id"),
                }
                for exp_data in data["expenses"]
            ]
            if incoming_exp_snap != existing_exp_snap:
                structural_changed = True
                for exp in trip.expenses:
                    session.delete(exp)
                session.flush()

                for exp_data in data["expenses"]:
                    expense = Expense(
                        trip_id=trip.id,
                        leg_id=exp_data.get("leg_id"),
                        trip_day_id=exp_data.get("trip_day_id"),
                        category=exp_data["category"],
                        amount=exp_data["amount"],
                        currency=exp_data.get("currency", "CNY"),
                        description=exp_data.get("description"),
                        date=_parse_date(exp_data.get("date"), trip_start),
                    )
                    session.add(expense)

        # 仅当行程结构数据变更时才使评价缓存失效，纯展示元信息变更保留评价缓存
        if structural_changed:
            for ev in session.query(TripEvaluation).filter_by(trip_id=trip.id).all():
                session.delete(ev)

        session.commit()
        if structural_changed:
            try:
                _sync_visited_destinations(session)
            except Exception:
                session.rollback()
        return jsonify(trip.to_dict(include_legs=True, include_expenses=True, include_summary=True))
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 400
    finally:
        session.close()


@trips_bp.route("/api/trips/<int:trip_id>", methods=["DELETE"])
def delete_trip(trip_id):
    session = get_session()
    try:
        trip = session.query(Trip).get(trip_id)
        if not trip:
            return jsonify({"error": "Trip not found"}), 404
        trip.is_deleted = True
        session.commit()
        return jsonify({"deleted": trip_id})
    finally:
        session.close()


@trips_bp.route("/api/trips/<int:trip_id>/meta", methods=["PATCH"])
def patch_trip_meta(trip_id):
    session = get_session()
    try:
        trip = session.query(Trip).get(trip_id)
        if not trip or trip.is_deleted:
            return jsonify({"error": "Trip not found"}), 404
        data = request.get_json(silent=True) or {}
        if "tagline" in data:
            trip.tagline = (data["tagline"] or "").strip()
        if "tags" in data:
            trip.tags = json.dumps(_normalize_tags(data["tags"]), ensure_ascii=False)
        if "is_featured" in data:
            trip.is_featured = bool(data["is_featured"])
        if "is_public" in data:
            trip.is_public = bool(data["is_public"])
        session.commit()
        return jsonify(trip.to_dict(include_summary=True))
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 400
    finally:
        session.close()


@trips_bp.route("/api/trips/batch-meta", methods=["POST"])
def batch_update_trip_meta():
    session = get_session()
    try:
        data = request.get_json(silent=True) or {}
        items = data.get("items")
        if not isinstance(items, list):
            return jsonify({"error": "items must be a list"}), 400
        updated = []
        for item in items:
            if not isinstance(item, dict) or "id" not in item:
                continue
            trip = session.query(Trip).get(item["id"])
            if not trip or trip.is_deleted:
                continue
            if "tagline" in item:
                trip.tagline = (item["tagline"] or "").strip()
            if "tags" in item:
                trip.tags = json.dumps(_normalize_tags(item["tags"]), ensure_ascii=False)
            if "is_featured" in item:
                trip.is_featured = bool(item["is_featured"])
            if "is_public" in item:
                trip.is_public = bool(item["is_public"])
            updated.append(trip)
        session.commit()
        return jsonify({"updated": [t.to_dict(include_summary=True) for t in updated]})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 400
    finally:
        session.close()


@trips_bp.route("/api/trips/draft-meta", methods=["POST"])
def draft_trip_meta():
    session = get_session()
    try:
        data = request.get_json(silent=True) or {}
        only_empty = bool(data.get("only_empty", False))
        trips = (
            session.query(Trip)
            .filter(Trip.is_deleted == False, Trip.status == "completed")  # noqa: E712
            .order_by(Trip.start_date.desc())
            .all()
        )
        drafts = []
        for trip in trips:
            if only_empty and (trip.tagline or "").strip() and _parse_tags(trip.tags):
                continue
            drafts.append(_draft_meta_for_trip(trip))
        return jsonify({"drafts": drafts})
    finally:
        session.close()


@trips_bp.route("/api/trip-days/<int:day_id>/activities", methods=["PATCH"])
def patch_trip_day_activities(day_id):
    session = get_session()
    try:
        data = request.json or {}
        if "activity" not in data:
            return jsonify({"error": "activity is required"}), 400

        day = session.query(TripDay).get(day_id)
        if not day:
            return jsonify({"error": "Trip day not found"}), 404

        try:
            activities = json.loads(day.activities) if day.activities else []
        except json.JSONDecodeError:
            activities = []
        if not isinstance(activities, list):
            activities = []

        activity = data["activity"]
        if activity not in activities:
            activities.append(activity)

        day.activities = json.dumps(activities, ensure_ascii=False)
        session.commit()
        return jsonify(day.to_dict())
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 400
    finally:
        session.close()
