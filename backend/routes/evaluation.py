import json
import re
from flask import Blueprint, jsonify, request
from database import get_session
from models import Trip, Leg, TripEvaluation
from services.evaluator import generate_evaluation
from routes.profile import _get_or_create_profile

evaluation_bp = Blueprint("evaluation", __name__)

_CURRENCY_RE = re.compile(
    r"[¥￥$€£₩฿₫₱₹]"
    r"|(?:CNY|RMB|USD|EUR|JPY|KRW|THB|GBP|AUD|HKD|SGD|CHF|CAD|NZD|MYR|VND|TWD)\s*[\d,.]+"
    r"|[\d,.]+\s*(?:CNY|RMB|USD|EUR|JPY|KRW|THB|GBP|AUD|HKD|SGD|CHF|CAD|NZD|MYR|VND|TWD)\b"
    r"|\d[\d,.]*\s*(?:元|块|万|人民币|美元|欧元|日元|英镑|澳元|泰铢|韩元|港币|新币|新加坡元|马币|越南盾|比索)",
    re.IGNORECASE,
)

_PRIVATE_TAG_RE = re.compile(
    r"占年度预算|年度预算|年预算|预算|年薪|收入|消费层级|奢华型|高端型|轻奢型|品质型|舒适型|实惠型|经济型|大众型",
)

_SUMMARY_PROFILE_RE = re.compile(
    r"作为已探访[^，。；\n]*?旅行者[，,、\s]*|"
    r"(?:奢华|高端|轻奢|品质|舒适|实惠|经济|大众)型旅行者[，,、\s]*|"
    r"(?:奢华|高端|轻奢|品质|舒适|实惠|经济|大众)型",
)


def _strip_money_sentences(text):
    if not text or not isinstance(text, str):
        return ""
    parts = re.split(r"(?<=[。！？；\n])", text)
    kept = []
    for p in parts:
        s = p.strip()
        if not s:
            continue
        if _CURRENCY_RE.search(s) or _PRIVATE_TAG_RE.search(s):
            continue
        kept.append(s)
    return "".join(kept)


def _sanitize_summary_for_public(summary, overall_score):
    cleaned = _strip_money_sentences(summary)
    cleaned = _SUMMARY_PROFILE_RE.sub("", cleaned).strip("，,、。； ")
    if not cleaned or _CURRENCY_RE.search(cleaned) or _PRIVATE_TAG_RE.search(cleaned):
        return f"综合评分 {overall_score} 分" if overall_score is not None else ""
    return cleaned


def _filter_public_tags(tags):
    out = []
    for t in (tags or []):
        if not isinstance(t, dict):
            continue
        text = str(t.get("text", ""))
        if _CURRENCY_RE.search(text) or _PRIVATE_TAG_RE.search(text):
            continue
        out.append(t)
    return out


def redact_evaluation_for_public(eval_dict):
    """Strip private financial profile context, budget shares, tier labels and currency lines (RULE-002)."""
    if not eval_dict:
        return None
    raw = eval_dict.get("evaluation_data") or {}
    dims_in = raw.get("dimensions") or {}
    dims_out = {}
    for key, dim in dims_in.items():
        if not isinstance(dim, dict):
            continue
        tags = _filter_public_tags(dim.get("tags"))
        if key in ("cost", "accommodation"):
            dims_out[key] = {
                "label": dim.get("label", key),
                "score": dim.get("score"),
                "text": "",
                "tags": tags,
            }
        else:
            dims_out[key] = {
                "label": dim.get("label", key),
                "score": dim.get("score"),
                "text": _strip_money_sentences(dim.get("text", "")),
                "tags": tags,
            }

    cities_out = []
    for city in (raw.get("cities") or []):
        if not isinstance(city, dict):
            continue
        cities_out.append({
            "city": city.get("city"),
            "country": city.get("country"),
            "days": city.get("days"),
            "score": city.get("score"),
            "text": _strip_money_sentences(city.get("text", "")),
            "tags": _filter_public_tags(city.get("tags")),
        })

    suggestions_out = [
        s for s in (raw.get("suggestions") or [])
        if isinstance(s, str) and not _CURRENCY_RE.search(s) and not _PRIVATE_TAG_RE.search(s)
    ]

    overall_score = eval_dict.get("overall_score")
    return {
        "id": eval_dict.get("id"),
        "trip_id": eval_dict.get("trip_id"),
        "overall_score": overall_score,
        "created_at": eval_dict.get("created_at"),
        "evaluation_data": {
            "summary": _sanitize_summary_for_public(raw.get("summary", ""), overall_score),
            "dimensions": dims_out,
            "cities": cities_out,
            "suggestions": suggestions_out,
        },
    }


def _build_past_visited(session, trip_id, legs):
    """从历史行程中收集当前行程各城市已访景点。

    返回 {city: [activity, ...]}，仅包含 trip_id 以外的已完成未删除行程。
    """
    cities = [leg.get("city", "") for leg in legs if leg.get("city")]
    if not cities:
        return {}

    past_visited = {}
    past_legs = (
        session.query(Leg)
        .join(Trip, Leg.trip_id == Trip.id)
        .filter(
            Trip.id != trip_id,
            Trip.is_deleted == False,
            Trip.status == "completed",
            Leg.city.in_(cities),
        )
        .all()
    )
    for leg in past_legs:
        city = leg.city
        if city not in past_visited:
            past_visited[city] = set()
        for day in leg.days:
            acts = json.loads(day.activities) if day.activities else []
            past_visited[city].update(acts)

    return {city: list(acts) for city, acts in past_visited.items()}


@evaluation_bp.route("/api/trips/<int:trip_id>/evaluation", methods=["GET"])
def get_evaluation(trip_id):
    session = get_session()
    try:
        trip = session.query(Trip).get(trip_id)
        if not trip or trip.is_deleted:
            return jsonify({"error": "Trip not found"}), 404

        existing = session.query(TripEvaluation).filter_by(trip_id=trip_id).first()
        public_only = request.args.get("public_only", "").lower() in ("1", "true", "yes")
        if public_only and (not trip.is_public or trip.status != "completed"):
            return jsonify({"error": "Trip not found"}), 404
        if existing:
            payload = existing.to_dict()
            return jsonify(redact_evaluation_for_public(payload) if public_only else payload)
        # Read-only public GET must not trigger writes or compute private evaluation.
        if public_only:
            return jsonify(None)

        trip_dict = trip.to_dict(include_legs=True, include_expenses=True)
        profile = _get_or_create_profile(session)
        profile_dict = profile.to_dict()
        past_visited = _build_past_visited(session, trip_id, trip_dict.get("legs", []))
        result = generate_evaluation(trip_dict, profile=profile_dict, past_visited=past_visited)

        evaluation = TripEvaluation(
            trip_id=trip_id,
            overall_score=result["overall_score"],
            evaluation_data=json.dumps(result["evaluation_data"], ensure_ascii=False),
        )
        session.add(evaluation)
        session.commit()
        return jsonify(evaluation.to_dict()), 201
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        session.close()


@evaluation_bp.route("/api/trips/<int:trip_id>/evaluation", methods=["POST"])
def regenerate_evaluation(trip_id):
    public_only = request.args.get("public_only", "").lower() in ("1", "true", "yes")
    if public_only:
        return jsonify({"error": "Public mode cannot regenerate evaluation"}), 403
    session = get_session()
    try:
        trip = session.query(Trip).get(trip_id)
        if not trip or trip.is_deleted:
            return jsonify({"error": "Trip not found"}), 404

        existing = session.query(TripEvaluation).filter_by(trip_id=trip_id).first()
        if existing:
            session.delete(existing)
            session.flush()

        trip_dict = trip.to_dict(include_legs=True, include_expenses=True)
        profile = _get_or_create_profile(session)
        profile_dict = profile.to_dict()
        past_visited = _build_past_visited(session, trip_id, trip_dict.get("legs", []))
        result = generate_evaluation(trip_dict, profile=profile_dict, past_visited=past_visited)

        evaluation = TripEvaluation(
            trip_id=trip_id,
            overall_score=result["overall_score"],
            evaluation_data=json.dumps(result["evaluation_data"], ensure_ascii=False),
        )
        session.add(evaluation)
        session.commit()
        return jsonify(evaluation.to_dict()), 201
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        session.close()
