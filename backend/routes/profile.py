from flask import Blueprint, jsonify, request
from database import get_session
from models import UserProfile

profile_bp = Blueprint("profile", __name__)


def _get_or_create_profile(session):
    profile = session.query(UserProfile).first()
    if profile:
        return profile
    profile = UserProfile(
        household_income=1600000,
        annual_travel_budget=100000,
        family_description="夫妻两人",
        display_name="Soul",
        bio="记录每一次远行，把世界翻成自己的书",
        home_city="北京",
        visited_countries_cities="{}",
    )
    session.add(profile)
    session.commit()
    return profile


def _is_old_visited_format(visited: dict) -> bool:
    """旧格式：{country: {city: date}}；新格式：{country: [{date, cities}]}。"""
    return any(isinstance(v, dict) for v in visited.values())


@profile_bp.route("/api/profile", methods=["GET"])
def get_profile():
    session = get_session()
    try:
        profile = _get_or_create_profile(session)
        # 检测旧格式并自动迁移为按行程聚合的新格式
        if profile.visited_countries_cities:
            import json as _json
            try:
                visited = _json.loads(profile.visited_countries_cities)
                if visited and _is_old_visited_format(visited):
                    from routes.trips import _sync_visited_destinations
                    _sync_visited_destinations(session)
                    profile = _get_or_create_profile(session)
            except (_json.JSONDecodeError, Exception):
                pass
        return jsonify(profile.to_dict())
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        session.close()


@profile_bp.route("/api/profile/public", methods=["GET"])
def get_profile_public():
    session = get_session()
    try:
        profile = _get_or_create_profile(session)
        return jsonify(profile.to_public_dict())
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        session.close()


@profile_bp.route("/api/profile", methods=["PUT"])
def update_profile():
    session = get_session()
    try:
        body = request.get_json(silent=True)
        if body is None or not isinstance(body, dict):
            return jsonify({"error": "Invalid JSON body"}), 400

        profile = _get_or_create_profile(session)

        if "household_income" in body:
            v = body["household_income"]
            if not isinstance(v, (int, float)):
                return jsonify({"error": "household_income must be a number"}), 400
            profile.household_income = float(v)

        if "annual_travel_budget" in body:
            v = body["annual_travel_budget"]
            if not isinstance(v, (int, float)):
                return jsonify({"error": "annual_travel_budget must be a number"}), 400
            profile.annual_travel_budget = float(v)

        for str_field in ("family_description", "display_name", "bio", "home_city"):
            if str_field in body:
                v = body[str_field]
                if v is not None and not isinstance(v, str):
                    return jsonify({"error": f"{str_field} must be a string"}), 400
                setattr(profile, str_field, v.strip() if isinstance(v, str) else v)

        session.commit()
        return jsonify(profile.to_dict())
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        session.close()
