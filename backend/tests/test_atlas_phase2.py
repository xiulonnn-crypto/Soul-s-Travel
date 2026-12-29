import json
import pytest
from app import app
from database import get_session
from models import TripEvaluation
from services.geo import haversine_km, resolve_coord, compute_trip_route
from routes.evaluation import redact_evaluation_for_public


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as c:
        yield c


def _create_trip(client, payload):
    r = client.post("/api/trips", json=payload)
    assert r.status_code == 201, r.get_json()
    return r.get_json()


def _attach_eval(trip_id, overall_score, dims):
    session = get_session()
    try:
        ev = TripEvaluation(
            trip_id=trip_id,
            overall_score=overall_score,
            evaluation_data=json.dumps({
                "summary": f"作为已探访20国的舒适型旅行者，本次总花费 ¥18,000，整体表现出色。",
                "dimensions": dims,
                "cities": [],
                "suggestions": [],
            }, ensure_ascii=False),
        )
        session.add(ev)
        session.commit()
    finally:
        session.close()


def test_haversine_golden_beijing_tokyo():
    # RULE-007 golden case: Beijing (39.90, 116.40) <-> Tokyo (35.68, 139.69) ~2,095 km one-way, ~4,190 km round-trip
    one_way = haversine_km(39.90, 116.40, 35.68, 139.69)
    assert 2085 <= one_way <= 2105
    route = compute_trip_route([{"city": "东京", "country": "日本"}], home_city="北京")
    assert 4170 <= route["total_km"] <= 4215
    assert route["has_estimated"] is False
    assert len(route["segments"]) == 2
    assert len(route["points"]) == 1
    assert route["points"][0]["city"] == "东京"


def test_resolve_coord_fallback_to_country():
    hit = resolve_coord("不存在的小镇", "瑞士")
    assert hit is not None
    assert hit["estimated"] is True
    assert 45.0 <= hit["lat"] <= 48.5


def test_stats_routes_and_overview_mileage(client):
    t1 = _create_trip(client, {
        "title": "Tokyo 2019",
        "start_date": "2019-04-27",
        "end_date": "2019-05-01",
        "traveler_count": 2,
        "status": "completed",
        "is_public": True,
        "legs": [
            {
                "order_index": 0, "city": "东京", "country": "日本",
                "start_date": "2019-04-27", "end_date": "2019-05-01",
                "days": [{"day_number": 1, "date": "2019-04-27", "activities": ["浅草寺"], "transport": [], "accommodation": "Inn"}],
            },
            # Pure transit stop must be excluded from route calculation
            {
                "order_index": 1, "city": "多哈", "country": "卡塔尔",
                "start_date": "2019-05-01", "end_date": "2019-05-01",
                "days": [{"day_number": 5, "date": "2019-05-01", "activities": [], "transport": ["转机"], "accommodation": None}],
            },
        ],
        "expenses": [{"category": "交通", "amount": 6000, "date": "2019-04-27"}],
    })
    t2 = _create_trip(client, {
        "title": "Nairobi 2025",
        "start_date": "2025-05-01",
        "end_date": "2025-05-06",
        "traveler_count": 2,
        "status": "completed",
        "is_public": False,
        "legs": [
            {
                "order_index": 0, "city": "内罗毕", "country": "肯尼亚",
                "start_date": "2025-05-01", "end_date": "2025-05-06",
                "days": [{"day_number": 1, "date": "2025-05-01", "activities": ["国家公园"], "transport": [], "accommodation": "Camp"}],
            },
        ],
        "expenses": [{"category": "住宿", "amount": 12000, "date": "2025-05-01"}],
    })

    ov_all = client.get("/api/stats/overview").get_json()
    rt_all = client.get("/api/stats/routes").get_json()
    assert ov_all["total_km"] == rt_all["total_km"]
    assert ov_all["earth_laps"] == rt_all["earth_laps"]
    assert rt_all["earth_laps"] == round(rt_all["total_km"] / 40075.0, 1)
    assert rt_all["total_km"] > 15000
    assert all(pt["country"] != "卡塔尔" for pt in rt_all["city_points"])
    # Round-trip Beijing <-> Tokyo collapses into one unordered segment with count=2
    jp_segs = [s for s in rt_all["segments"] if s["to_country"] == "日本" or s["from_country"] == "日本"]
    assert len(jp_segs) == 1
    assert jp_segs[0]["count"] == 2

    # Public routes exclude private trip (t2)
    rt_pub = client.get("/api/stats/routes?public_only=1").get_json()
    assert rt_pub["trip_count"] == 1
    assert 4170 <= rt_pub["total_km"] <= 4215

    # Destinations carry first_visit_date & first_visit_ym for Passport Stamps
    dest = client.get("/api/stats/destinations").get_json()
    by_c = {d["country"]: d for d in dest["country_details"]}
    assert by_c["日本"]["first_visit_date"] == "2019-04-27"
    assert by_c["日本"]["first_visit_ym"] == "2019.04"
    assert by_c["肯尼亚"]["first_visit_ym"] == "2025.05"
    assert t1["id"] != t2["id"]


def test_stats_scores_privacy_and_trip_detail_route(client):
    t1 = _create_trip(client, {
        "title": "Trip A",
        "start_date": "2024-03-01",
        "end_date": "2024-03-05",
        "traveler_count": 2,
        "status": "completed",
        "is_public": True,
        "legs": [{
            "order_index": 0, "city": "东京", "country": "日本",
            "start_date": "2024-03-01", "end_date": "2024-03-05",
            "days": [{"day_number": 1, "date": "2024-03-01", "highlights": "隅田川樱花", "activities": ["浅草寺"], "transport": [], "accommodation": "Inn"}],
        }],
        "expenses": [{"category": "住宿", "amount": 9000, "date": "2024-03-01"}],
    })
    t2 = _create_trip(client, {
        "title": "Trip B",
        "start_date": "2025-10-01",
        "end_date": "2025-10-06",
        "traveler_count": 2,
        "status": "completed",
        "is_public": True,
        "legs": [{
            "order_index": 0, "city": "伦敦", "country": "英国",
            "start_date": "2025-10-01", "end_date": "2025-10-06",
            "days": [{"day_number": 1, "date": "2025-10-01", "activities": ["大英博物馆"], "transport": [], "accommodation": "Hotel"}],
        }],
        "expenses": [{"category": "住宿", "amount": 15000, "date": "2025-10-01"}],
    })

    _attach_eval(t1["id"], 80, {
        "pace": {"label": "行程节奏", "score": 82, "text": "节奏舒适", "tags": []},
        "accommodation": {"label": "住宿品质", "score": 78, "text": "舒适型酒店 ¥1,200/晚", "tags": [{"text": "实惠型优选"}]},
        "transport": {"label": "交通规划", "score": 80, "text": "直飞", "tags": []},
        "attractions": {"label": "景点覆盖", "score": 84, "text": "覆盖完整", "tags": []},
        "cost": {"label": "花费性价比", "score": 76, "text": "占年度预算 15%", "tags": [{"text": "占年度预算 15%"}]},
    })
    _attach_eval(t2["id"], 90, {
        "pace": {"label": "行程节奏", "score": 92, "text": "松弛", "tags": []},
        "accommodation": {"label": "住宿品质", "score": 88, "text": "位置佳", "tags": []},
        "transport": {"label": "交通规划", "score": 86, "text": "顺畅", "tags": []},
        "attractions": {"label": "景点覆盖", "score": 94, "text": "经典全覆盖", "tags": []},
        "cost": {"label": "花费性价比", "score": 90, "text": "超值", "tags": []},
    })

    # Private scores include full evolution
    sc_priv = client.get("/api/stats/scores").get_json()
    assert sc_priv["historical_avg"] == 85.0
    assert sc_priv["rated_count"] == 2
    assert len(sc_priv["by_trip"]) == 2
    assert len(sc_priv["by_year"]) == 2
    assert sc_priv["by_year"][0]["year"] == 2024
    assert sc_priv["by_year"][0]["pace"] == 82.0
    assert sc_priv["by_year"][1]["overall"] == 90.0

    # Public scores suppress per-trip & per-year series
    sc_pub = client.get("/api/stats/scores?public_only=1").get_json()
    assert sc_pub["historical_avg"] == 85.0
    assert sc_pub["by_trip"] == []
    assert sc_pub["by_year"] == []

    # Trip detail carries route + historical_avg_score + highlights
    detail = client.get(f"/api/trips/{t1['id']}").get_json()
    assert detail["historical_avg_score"] == 85.0
    assert detail["route"]["total_km"] > 4000
    assert detail["legs"][0]["days"][0]["highlights"] == "隅田川樱花"

    # Share endpoint MUST redact expenses, total_expense, profile tiers (实惠型/舒适型) & budget shares
    share_res = client.post(f"/api/trips/{t1['id']}/share").get_json()
    token = share_res["share_token"]
    shared = client.get(f"/api/share/{token}").get_json()
    assert "expenses" not in shared
    assert "total_expense" not in shared
    assert shared["historical_avg_score"] == 85.0
    assert shared["evaluation_score"] == 80
    assert shared["route"]["total_km"] > 4000
    serialized = json.dumps(shared, ensure_ascii=False)
    for forbidden in ("¥", "9000", "18,000", "1,200", "占年度预算", "舒适型", "实惠型", "作为已探访"):
        assert forbidden not in serialized, f"Leaked forbidden token: {forbidden}"

    # Revoking or soft-deleting makes share return 404
    client.delete(f"/api/trips/{t1['id']}")
    assert client.get(f"/api/share/{token}").status_code == 404


def test_redact_evaluation_blocks_affordable_and_comfort_tiers():
    res = redact_evaluation_for_public({
        "id": 1, "trip_id": 1, "overall_score": 82,
        "evaluation_data": {
            "summary": "舒适型旅行者体验良好，风景绝美。",
            "dimensions": {
                "pace": {"label": "节奏", "score": 82, "text": "节奏很舒适", "tags": [{"text": "实惠型"}, {"text": "慢节奏"}]},
                "cost": {"label": "性价比", "score": 80, "text": "很省钱 ¥500", "tags": [{"text": "舒适型精选"}]},
            },
            "cities": [],
            "suggestions": ["保持舒适型预算"],
        },
    })
    dumped = json.dumps(res, ensure_ascii=False)
    assert "舒适型" not in dumped
    assert "实惠型" not in dumped
    assert "¥" not in dumped
    assert "慢节奏" in dumped
    assert "节奏很舒适" in dumped
