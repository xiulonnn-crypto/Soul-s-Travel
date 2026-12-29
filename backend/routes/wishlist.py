from flask import Blueprint, jsonify, request
from database import get_session
from models import WishlistPlace
from services.continent_map import get_continent
from services.geo import resolve_coord

wishlist_bp = Blueprint("wishlist", __name__)


def _serialize_item(item, public_only=False):
    data = item.to_dict(public_only=public_only)
    coord = resolve_coord(item.city or "", item.country or "")
    data["lat"] = coord["lat"] if coord else None
    data["lng"] = coord["lng"] if coord else None
    data["coord_estimated"] = bool(coord["estimated"]) if coord else False
    return data


@wishlist_bp.route("/api/wishlist", methods=["GET"])
def list_wishlist():
    public_only = request.args.get("public_only", "").lower() in ("1", "true", "yes")
    session = get_session()
    try:
        rows = (
            session.query(WishlistPlace)
            .order_by(WishlistPlace.target_year.is_(None), WishlistPlace.target_year.asc(), WishlistPlace.id.desc())
            .all()
        )
        return jsonify([_serialize_item(row, public_only=public_only) for row in rows])
    finally:
        session.close()


@wishlist_bp.route("/api/wishlist", methods=["POST"])
def create_wishlist():
    if request.args.get("public_only", "").lower() in ("1", "true", "yes"):
        return jsonify({"error": "Public mode cannot modify wishlist"}), 403
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({"error": "Invalid JSON body"}), 400
    country = (body.get("country") or "").strip() if isinstance(body.get("country"), str) else ""
    if not country:
        return jsonify({"error": "country is required"}), 400
    city = (body.get("city") or "").strip() if isinstance(body.get("city"), str) else ""
    note = (body.get("note") or "").strip() if isinstance(body.get("note"), str) else ""
    if len(country) > 40 or len(city) > 40 or len(note) > 200:
        return jsonify({"error": "Field length exceeds limit"}), 400

    raw_year = body.get("target_year")
    target_year = None
    if raw_year is not None and raw_year != "":
        if isinstance(raw_year, (bool, float)):
            return jsonify({"error": "target_year must be an integer"}), 400
        if isinstance(raw_year, str):
            raw_str = raw_year.strip()
            if not raw_str.isdigit():
                return jsonify({"error": "target_year must be an integer"}), 400
            target_year = int(raw_str)
        elif isinstance(raw_year, int):
            target_year = raw_year
        else:
            return jsonify({"error": "target_year must be an integer"}), 400
        if not (2000 <= target_year <= 2100):
            return jsonify({"error": "target_year must be between 2000 and 2100"}), 400

    session = get_session()
    try:
        item = WishlistPlace(
            country=country,
            city=city,
            continent=get_continent(country),
            note=note,
            target_year=target_year,
        )
        session.add(item)
        session.commit()
        return jsonify(_serialize_item(item, public_only=False)), 201
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        session.close()


@wishlist_bp.route("/api/wishlist/<int:item_id>", methods=["DELETE"])
def delete_wishlist(item_id):
    if request.args.get("public_only", "").lower() in ("1", "true", "yes"):
        return jsonify({"error": "Public mode cannot modify wishlist"}), 403
    session = get_session()
    try:
        item = session.get(WishlistPlace, item_id)
        if not item:
            return jsonify({"error": "Not found"}), 404
        session.delete(item)
        session.commit()
        return jsonify({"message": "Deleted", "id": item_id})
    except Exception as e:
        session.rollback()
        return jsonify({"error": str(e)}), 500
    finally:
        session.close()
