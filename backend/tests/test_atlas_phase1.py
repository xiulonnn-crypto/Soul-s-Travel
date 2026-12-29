import json
import pytest
from app import app
from database import get_session, _migrate_add_atlas_columns
from models import TripEvaluation


TRIP_2019_SPRING = {
    "title": "Japan Spring 2019",
    "start_date": "2019-04-27",
    "end_date": "2019-05-04",
    "traveler_count": 2,
    "status": "completed",
    "tagline": "樱花季慢游",
    "tags": ["人文", "美食"],
    "is_featured": True,
    "is_public": True,
    "legs": [
        {
            "order_index": 0, "city": "东京", "country": "日本",
            "start_date": "2019-04-27", "end_date": "2019-04-30",
            "days": [{"day_number": 1, "date": "2019-04-27", "activities": ["浅草寺"], "transport": [], "accommodation": "Tokyo Hotel"}],
        },
        {
            "order_index": 1, "city": "京都", "country": "日本",
            "start_date": "2019-05-01", "end_date": "2019-05-04",
            "days": [{"day_number": 5, "date": "2019-05-01", "activities": ["清水寺"], "transport": [], "accommodation": "Kyoto Hotel"}],
        },
    ],
    "expenses": [
        {"category": "交通", "amount": 5000, "date": "2019-04-27"},
        {"category": "住宿", "amount": 8000, "date": "2019-04-28"},
    ],
}

TRIP_2025_A = {
    "title": "Japan Autumn 2025",
    "start_date": "2025-10-01",
    "end_date": "2025-10-05",
    "traveler_count": 2,
    "status": "completed",
    "is_public": True,
    "legs": [
        {
            "order_index": 0, "city": "大阪", "country": "日本",
            "start_date": "2025-10-01", "end_date": "2025-10-03",
            "days": [{"day_number": 1, "date": "2025-10-01", "activities": ["大阪城"], "transport": [], "accommodation": "Osaka Inn"}],
        },
        {
            "order_index": 1, "city": "奈良", "country": "日本",
            "start_date": "2025-10-03", "end_date": "2025-10-05",
            "days": [{"day_number": 3, "date": "2025-10-03", "activities": ["奈良公园"], "transport": [], "accommodation": "Nara Inn"}],
        },
        {
            "order_index": 2, "city": "首尔", "country": "韩国",
            "start_date": "2025-10-05", "end_date": "2025-10-05",
            "days": [{"day_number": 5, "date": "2025-10-05", "activities": ["景福宫"], "transport": [], "accommodation": "Seoul Inn"}],
        },
    ],
    "expenses": [
        {"category": "交通", "amount": 3000, "date": "2025-10-01"},
        {"category": "餐饮", "amount": 2000, "date": "2025-10-02"},
    ],
}

TRIP_2025_B = {
    "title": "Kenya Safari 2025",
    "start_date": "2025-05-01",
    "end_date": "2025-05-10",
    "traveler_count": 2,
    "status": "completed",
    "is_public": True,
    "legs": [
        {
            "order_index": 0, "city": "马赛马拉", "country": "肯尼亚",
            "start_date": "2025-05-01", "end_date": "2025-05-10",
            "days": [{"day_number": 1, "date": "2025-05-01", "activities": ["Safari"], "transport": [], "accommodation": "Camp"}],
        },
    ],
    "expenses": [
        {"category": "住宿", "amount": 30000, "date": "2025-05-01"},
    ],
}

TRIP_PRIVATE = {
    "title": "Private Secret Trip",
    "start_date": "2024-06-01",
    "end_date": "2024-06-04",
    "traveler_count": 1,
    "status": "completed",
    "is_public": False,
    "legs": [
        {
            "order_index": 0, "city": "巴黎", "country": "法国",
            "start_date": "2024-06-01", "end_date": "2024-06-04",
            "days": [{"day_number": 1, "date": "2024-06-01", "activities": ["卢浮宫"], "transport": [], "accommodation": "Paris"}],
        },
    ],
    "expenses": [{"category": "购物", "amount": 50000, "date": "2024-06-02"}],
}


@pytest.fixture
def seeded_client():
    app.config["TESTING"] = True
    with app.test_client() as c:
        t1 = c.post("/api/trips", json=TRIP_2019_SPRING).get_json()
        t2 = c.post("/api/trips", json=TRIP_2025_A).get_json()
        t3 = c.post("/api/trips", json=TRIP_2025_B).get_json()
        t4 = c.post("/api/trips", json=TRIP_PRIVATE).get_json()
        yield c, [t1, t2, t3, t4]


def test_profile_public_excludes_financial_fields(seeded_client):
    client, _ = seeded_client
    client.put("/api/profile", json={
        "display_name": "Atlas User",
        "bio": "Hello Atlas",
        "home_city": "上海",
        "household_income": 2000000,
        "annual_travel_budget": 120000,
        "family_description": "一家三口",
    })
    pub = client.get("/api/profile/public").get_json()
    assert pub == {
        "display_name": "Atlas User",
        "bio": "Hello Atlas",
        "home_city": "上海",
    }
    assert "household_income" not in pub
    assert "annual_travel_budget" not in pub
    assert "family_description" not in pub


def test_rhythm_matrix_cross_month_golden_case(seeded_client):
    client, _ = seeded_client
    data = client.get("/api/stats/rhythm?public_only=1").get_json()
    cell_map = {(c["year"], c["month"]): c for c in data["cells"]}
    # 2019-04-27 ~ 2019-05-04: Apr has 27,28,29,30 (4d); May has 1,2,3,4 (4d)
    assert cell_map[(2019, 4)]["days"] == 4
    assert cell_map[(2019, 5)]["days"] == 4
    assert cell_map[(2019, 4)]["trips"][0]["title"] == "Japan Spring 2019"
    assert cell_map[(2019, 4)]["trips"][0]["days_in_month"] == 4
    # Private trip (2024-06) must be hidden when public_only=1
    assert (2024, 6) not in cell_map
    # 2019(8) + 2025-05(10) + 2025-10(5) = 23 inclusive days
    assert data["total_days_inclusive"] == 23


def test_year_filter_and_invalid_year(seeded_client):
    client, _ = seeded_client
    assert client.get("/api/stats/overview?year=bad").status_code == 400

    ov = client.get("/api/stats/overview?year=2025").get_json()
    assert ov["total_trips"] == 2
    assert ov["total_countries"] == 3  # 日本, 韩国, 肯尼亚
    assert ov["total_cities"] == 4     # 大阪, 奈良, 首尔, 马赛马拉
    assert ov["total_days"] == 13      # (2025-10-05 - 2025-10-01)=4 + (2025-05-10 - 2025-05-01)=9
    assert ov["total_days_inclusive"] == 15
    assert ov["total_expense"] == 35000
    assert ov["available_years"] == [2025, 2024, 2019]

    dest = client.get("/api/stats/destinations?year=2025").get_json()
    assert dict(dest["countries"]) == {"日本": 1, "韩国": 1, "肯尼亚": 1}

    exp = client.get("/api/stats/expenses?year=2025").get_json()
    assert [x["year"] for x in exp["by_year"]] == [2025]
    assert exp["by_year"][0]["total"] == 35000


def test_public_mode_redaction_and_private_trip_exclusion(seeded_client):
    client, trips = seeded_client
    t_private = trips[3]

    # /api/trips?public_only=1 excludes private trip & total_expense
    pub_trips = client.get("/api/trips?public_only=1").get_json()
    assert len(pub_trips) == 3
    assert all(t["id"] != t_private["id"] for t in pub_trips)
    assert all("total_expense" not in t for t in pub_trips)

    # /api/trips/<private_id>?public_only=1 -> 404
    assert client.get(f"/api/trips/{t_private['id']}?public_only=1").status_code == 404

    # /api/trips/<public_id>?public_only=1 omits expenses & total_expense
    pub_detail = client.get(f"/api/trips/{trips[0]['id']}?public_only=1").get_json()
    assert "expenses" not in pub_detail
    assert "total_expense" not in pub_detail
    assert pub_detail["legs"][0]["is_sightseeing"] is True

    # /api/stats/expenses?public_only=1 hides single-trip year (2019 has 1 trip), keeps 2025 (2 trips)
    pub_exp = client.get("/api/stats/expenses?public_only=1").get_json()
    assert "by_trip" not in pub_exp
    assert "per_day_trend" not in pub_exp
    assert "by_country" not in pub_exp
    assert pub_exp["by_year"] == [{"year": 2025, "total": 35000.0, "trip_count": 2}]
    assert pub_exp["hidden_single_trip_years"] == 1
    assert sum(x["total"] for x in pub_exp["by_category"]) == 48000.0  # excludes private 50k

    # /api/stats/highlights?public_only=1 hides most_expensive/cheapest_per_day, includes non-money highlights
    pub_hl = client.get("/api/stats/highlights?public_only=1").get_json()
    assert pub_hl["most_expensive"] is None
    assert pub_hl["cheapest_per_day"] is None
    assert pub_hl["most_cities"]["title"] == "Japan Autumn 2025"
    assert pub_hl["most_cities"]["value"] == "3 城"
    assert pub_hl["most_visited_country"]["country"] == "日本"
    assert pub_hl["most_visited_country"]["value"] == "日本 · 2次"

    # /api/stats/overview & expenses with single-trip year + public_only=1 must suppress totals & category breakdown
    pub_ov_single = client.get("/api/stats/overview?year=2019&public_only=1").get_json()
    assert pub_ov_single["total_expense"] is None
    assert pub_ov_single["avg_expense_per_trip"] is None
    pub_exp_single = client.get("/api/stats/expenses?year=2019&public_only=1").get_json()
    assert pub_exp_single["by_category"] == []
    assert pub_exp_single["by_year"] == []
    assert pub_exp_single["hidden_single_trip_years"] == 1

    # Invalid year on /api/trips returns 400
    assert client.get("/api/trips?year=bad").status_code == 400

    # POST /api/trips/<id>/evaluation?public_only=1 rejected with 403
    assert client.post(f"/api/trips/{trips[0]['id']}/evaluation?public_only=1").status_code == 403

    # /api/stats/destinations?public_only=1 country_details omits total_expense & private France
    pub_dest = client.get("/api/stats/destinations?public_only=1").get_json()
    cd_map = {d["country"]: d for d in pub_dest["country_details"]}
    assert "法国" not in cd_map
    assert cd_map["日本"]["visit_count"] == 2
    assert all("total_expense" not in tr for tr in cd_map["日本"]["trips"])


def test_meta_update_preserves_evaluation_and_redacts_eval(seeded_client):
    client, trips = seeded_client
    t1 = trips[0]

    # Seed evaluation cache containing currency values
    session = get_session()
    try:
        ev = TripEvaluation(
            trip_id=t1["id"],
            overall_score=88,
            evaluation_data=json.dumps({
                "summary": "作为已探访 20 国 56 城的品质型旅行者，本次整体节奏舒缓。总花费 ¥13,000 合理。",
                "profile_context": {"tier_label": "高消费"},
                "dimensions": {
                    "cost": {"label": "花费性价比", "score": 90, "text": "人均日约 ¥812", "tags": [{"type": "positive", "text": "控制得当"}, {"type": "info", "text": "省下 100 USD"}, {"type": "warning", "text": "占年度预算 52%"}]},
                    "accommodation": {"label": "住宿品质", "score": 85, "text": "每晚 5000 JPY", "tags": [{"type": "positive", "text": "位置优越"}]},
                    "pace": {"label": "行程节奏", "score": 90, "text": "每天 2 个景点。门票 ₩50000。", "tags": []},
                },
                "cities": [{"city": "东京", "country": "日本", "days": 4, "score": 90, "text": "很好玩。花掉 5000元。", "tags": []}],
                "suggestions": ["多留一天给箱根", "预算可提升到 ¥20,000"],
            }, ensure_ascii=False),
        )
        session.add(ev)
        session.commit()
    finally:
        session.close()

    # PATCH meta should NOT delete evaluation cache
    resp = client.patch(f"/api/trips/{t1['id']}/meta", json={
        "tagline": "春樱再访日本",
        "tags": ["樱花", "人文", "樱花"],
        "is_featured": True,
    })
    assert resp.status_code == 200
    assert resp.get_json()["tags"] == ["樱花", "人文"]

    ev_pub = client.get(f"/api/trips/{t1['id']}/evaluation?public_only=1").get_json()
    assert ev_pub["overall_score"] == 88
    ed = ev_pub["evaluation_data"]
    assert "profile_context" not in ed
    assert "¥" not in json.dumps(ed, ensure_ascii=False)
    assert "5000元" not in json.dumps(ed, ensure_ascii=False)
    assert "占年度预算" not in json.dumps(ed, ensure_ascii=False)
    assert "品质型" not in json.dumps(ed, ensure_ascii=False)
    assert "100 USD" not in json.dumps(ed, ensure_ascii=False)
    assert "₩50000" not in json.dumps(ed, ensure_ascii=False)
    assert "作为已探访" not in ed["summary"]
    assert ed["dimensions"]["cost"]["text"] == ""
    assert ed["dimensions"]["cost"]["tags"] == [{"type": "positive", "text": "控制得当"}]
    assert ed["suggestions"] == ["多留一天给箱根"]

    # GET public_only=1 on uncached trip must NOT create TripEvaluation row
    t2 = trips[1]
    assert client.get(f"/api/trips/{t2['id']}/evaluation?public_only=1").get_json() is None
    session = get_session()
    try:
        assert session.query(TripEvaluation).filter_by(trip_id=t2["id"]).first() is None
    finally:
        session.close()

    # PUT with unchanged legs/expenses & only metadata change must preserve evaluation cache
    full_t1 = client.get(f"/api/trips/{t1['id']}").get_json()
    put_resp = client.put(f"/api/trips/{t1['id']}", json={
        "title": full_t1["title"],
        "start_date": full_t1["start_date"],
        "end_date": full_t1["end_date"],
        "traveler_count": full_t1["traveler_count"],
        "tagline": "编辑页改回忆不丢评价",
        "legs": full_t1["legs"],
        "expenses": full_t1["expenses"],
    })
    assert put_resp.status_code == 200
    assert client.get(f"/api/trips/{t1['id']}/evaluation?public_only=1").get_json()["overall_score"] == 88

    # Draft meta tolerates malformed tags JSON without 500
    from models import Trip as TripModel
    session = get_session()
    try:
        row = session.get(TripModel, t2["id"])
        row.tags = "not-json-tags"
        session.commit()
    finally:
        session.close()
    drafts = client.post("/api/trips/draft-meta", json={"only_empty": True}).get_json()["drafts"]
    assert all(d["id"] != t1["id"] for d in drafts)
    assert any(d["id"] == t2["id"] for d in drafts)
    assert len(drafts) >= 2

    batch = client.post("/api/trips/batch-meta", json={
        "items": [{"id": drafts[0]["id"], "tagline": drafts[0]["tagline"], "tags": drafts[0]["tags"], "is_featured": True}]
    }).get_json()
    assert len(batch["updated"]) == 1
    assert batch["updated"][0]["is_featured"] is True

    # Migration is idempotent
    _migrate_add_atlas_columns()
