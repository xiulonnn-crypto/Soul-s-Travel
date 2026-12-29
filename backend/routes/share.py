import uuid
from flask import Blueprint, jsonify
from database import get_session
from models import Trip, UserProfile
from routes.evaluation import redact_evaluation_for_public
from services.evaluator import is_sightseeing_leg
from services.geo import compute_trip_route

share_bp = Blueprint("share", __name__)


@share_bp.route("/api/trips/<int:trip_id>/share", methods=["POST"])
def create_share(trip_id):
    session = get_session()
    try:
        trip = session.query(Trip).get(trip_id)
        if not trip or trip.is_deleted:
            return jsonify({"error": "Trip not found"}), 404
        if not trip.share_token:
            trip.share_token = uuid.uuid4().hex[:12]
            session.commit()
        return jsonify({"share_token": trip.share_token})
    finally:
        session.close()


@share_bp.route("/api/trips/<int:trip_id>/share", methods=["DELETE"])
def revoke_share(trip_id):
    session = get_session()
    try:
        trip = session.query(Trip).get(trip_id)
        if not trip or trip.is_deleted:
            return jsonify({"error": "Trip not found"}), 404
        trip.share_token = None
        session.commit()
        return jsonify({"message": "Share revoked"})
    finally:
        session.close()


@share_bp.route("/api/share/<token>")
def get_shared_trip(token):
    session = get_session()
    try:
        trip = session.query(Trip).filter(
            Trip.share_token == token,
            Trip.is_deleted == False,  # noqa: E712
        ).first()
        if not trip:
            return jsonify({"error": "Not found"}), 404
        # RULE-002: share_token 为用户主动创建的单程只读分享凭证（不随 Pages 公开目录开关自动失效）；
        # 此处强制剥离全部费用明细、单程金额及敏感评价上下文，删除或撤销分享后立即 404。
        payload = trip.to_dict(
            include_legs=True,
            include_expenses=False,
            include_summary=True,
            redact_expense=True,
        )
        profile = session.query(UserProfile).first()
        home_city = (profile.home_city or "").strip() if profile else "北京"
        valid_legs = [
            leg for leg in trip.legs
            if is_sightseeing_leg(leg.to_dict(include_days=True))
        ]
        payload["route"] = compute_trip_route(valid_legs, home_city or "北京")
        if trip.evaluation:
            redacted = redact_evaluation_for_public(trip.evaluation.to_dict())
            payload["public_evaluation"] = redacted["evaluation_data"] if redacted else None
            payload["evaluation_score"] = redacted["overall_score"] if redacted else None
        else:
            payload["public_evaluation"] = None

        public_scores = [
            t.evaluation.overall_score
            for t in session.query(Trip).filter(
                Trip.is_deleted == False,  # noqa: E712
                Trip.status == "completed",
                Trip.is_public == True,  # noqa: E712
            ).all()
            if t.evaluation is not None
        ]
        payload["historical_avg_score"] = (
            round(sum(public_scores) / len(public_scores), 1) if public_scores else None
        )
        payload["display_name"] = (profile.display_name or "Soul") if profile else "Soul"
        return jsonify(payload)
    finally:
        session.close()
