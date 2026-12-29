import json
import sqlite3
from datetime import date
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import app
from database import Base, get_session
from models import Trip, Leg, TripDay, Expense, TripEvaluation, UserProfile, WishlistPlace
from scripts.export_public_atlas import (
    AtlasLeakError,
    assert_no_leaks,
    build_public_atlas_payload,
    collect_leak_context,
    export_atlas,
)


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as c:
        yield c


def _seed_sqlite_db(db_path):
    engine = create_engine(f"sqlite:///{db_path}")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    try:
        session.add(UserProfile(
            household_income=1888888,
            annual_travel_budget=123456,
            family_description="两口之家保密描述",
            display_name="AtlasUser",
            bio="纸面地图册",
            home_city="伦敦",
        ))
        # Public trip 1 (2024 - single-trip year -> must hide year bar in summary_expenses)
        t1 = Trip(
            title="Tokyo Spring",
            tagline="樱花慢行",
            tags=json.dumps(["美食", "城市"], ensure_ascii=False),
            is_featured=True,
            is_public=True,
            is_deleted=False,
            status="completed",
            start_date=date(2024, 4, 1),
            end_date=date(2024, 4, 5),
            traveler_count=2,
            share_token="tok_pub_12345",
        )
        t1.legs = [
            Leg(
                order_index=0, city="东京", country="日本",
                start_date=date(2024, 4, 1), end_date=date(2024, 4, 4),
                days=[TripDay(
                    day_number=1, date=date(2024, 4, 1),
                    highlights="隅田川夜樱",
                    activities=json.dumps(["浅草寺"], ensure_ascii=False),
                    transport=json.dumps(["地铁"], ensure_ascii=False),
                    accommodation="Sakura Inn",
                )],
            ),
            # Transit stop (non-sightseeing)
            Leg(
                order_index=1, city="多哈", country="卡塔尔",
                start_date=date(2024, 4, 5), end_date=date(2024, 4, 5),
                days=[TripDay(
                    day_number=5, date=date(2024, 4, 5),
                    activities="[]",
                    transport=json.dumps(["机场转机"], ensure_ascii=False),
                )],
            ),
        ]
        t1.expenses = [Expense(category="交通", amount=7777, date=date(2024, 4, 1))]
        t1.evaluation = TripEvaluation(
            overall_score=88,
            evaluation_data=json.dumps({
                "summary": "作为已探访10国的舒适型旅行者，本次总花费 ¥7,777，节奏很舒适。",
                "dimensions": {
                    "pace": {"label": "行程节奏", "score": 90, "text": "节奏很舒适", "tags": [{"text": "松弛"}]},
                    "accommodation": {"label": "住宿品质", "score": 86, "text": "舒适型酒店 ¥1,200/晚", "tags": [{"text": "实惠型优选"}]},
                    "cost": {"label": "花费性价比", "score": 84, "text": "占年度预算 6%", "tags": [{"text": "占年度预算 6%"}]},
                },
                "cities": [{"city": "东京", "country": "日本", "days": 4, "score": 89, "text": "花费 ¥3,000，体验极佳。", "tags": []}],
                "suggestions": ["控制舒适型预算"],
            }, ensure_ascii=False),
        )

        # Public trips 2 & 3 (2025 - two-trip year -> MUST appear in summary_expenses.by_year)
        t2 = Trip(
            title="Swiss Alps",
            is_public=True, is_deleted=False, status="completed",
            start_date=date(2025, 6, 1), end_date=date(2025, 6, 6), traveler_count=2,
        )
        t2.legs = [Leg(
            order_index=0, city="未知小镇X", country="瑞士",
            start_date=date(2025, 6, 1), end_date=date(2025, 6, 6),
            days=[TripDay(day_number=1, date=date(2025, 6, 1), activities=json.dumps(["雪山徒步"], ensure_ascii=False))],
        )]
        t2.expenses = [Expense(category="住宿", amount=10000, date=date(2025, 6, 1))]

        t3 = Trip(
            title="Kenya Safari",
            is_public=True, is_deleted=False, status="completed",
            start_date=date(2025, 8, 1), end_date=date(2025, 8, 7), traveler_count=2,
        )
        t3.legs = [Leg(
            order_index=0, city="内罗毕", country="肯尼亚",
            start_date=date(2025, 8, 1), end_date=date(2025, 8, 7),
            days=[TripDay(day_number=1, date=date(2025, 8, 1), activities=json.dumps(["国家公园"], ensure_ascii=False))],
        )]
        t3.expenses = [Expense(category="交通", amount=12000, date=date(2025, 8, 1))]

        # Private trip (must NOT be exported)
        t_priv = Trip(
            title="Secret Retreat",
            is_public=False, is_deleted=False, status="completed",
            start_date=date(2025, 9, 1), end_date=date(2025, 9, 4), traveler_count=1,
            share_token="tok_secret_999",
        )
        t_priv.expenses = [Expense(category="其他", amount=55555, date=date(2025, 9, 1))]

        # Soft-deleted trip (must NOT be exported)
        t_del = Trip(
            title="Deleted Trip",
            is_public=True, is_deleted=True, status="completed",
            start_date=date(2025, 10, 1), end_date=date(2025, 10, 3), traveler_count=1,
            share_token="tok_deleted_888",
        )

        # Planned trip (must NOT be exported)
        t_plan = Trip(
            title="Future Draft",
            is_public=True, is_deleted=False, status="planned",
            start_date=date(2026, 5, 1), end_date=date(2026, 5, 5), traveler_count=2,
        )

        session.add_all([t1, t2, t3, t_priv, t_del, t_plan])
        session.add(WishlistPlace(
            country="冰岛", city="雷克雅未克", continent="欧洲",
            note="私密预算 3 万看极光", target_year=2027,
        ))
        session.commit()
    finally:
        session.close()
        engine.dispose()


def test_export_public_atlas_whitelist_and_coords(tmp_path):
    db_path = tmp_path / "test_travel.db"
    out_path = tmp_path / "dist" / "atlas-data.json"
    _seed_sqlite_db(db_path)

    # Dry-run must pass leak checks and NOT write the file
    dry_stats = export_atlas(db_path, out_path, check_only=True)
    assert dry_stats["written"] is False
    assert not out_path.exists()
    assert dry_stats["trip_count"] == 3
    assert dry_stats["wishlist_count"] == 1
    assert dry_stats["estimated_coords"] == ["瑞士/未知小镇X"]

    # Real export writes atomically
    stats = export_atlas(db_path, out_path, check_only=False)
    assert stats["written"] is True
    assert out_path.is_file()

    raw = out_path.read_text(encoding="utf-8")
    data = json.loads(raw)

    # Profile coordinates (overseas home city London -> 英国)
    assert data["profile"]["home_city"] == "伦敦"
    assert data["profile"]["home_country"] == "英国"
    assert len(data["profile"]["home_coord"]) == 2
    assert data["profile"]["home_coord_estimated"] is False

    # Only the 3 public completed non-deleted trips exported
    titles = [t["title"] for t in data["trips"]]
    assert titles == ["Tokyo Spring", "Swiss Alps", "Kenya Safari"]

    # Leg coordinates & sightseeing flags present
    tokyo_leg = data["trips"][0]["legs"][0]
    transit_leg = data["trips"][0]["legs"][1]
    assert tokyo_leg["is_sightseeing"] is True
    assert tokyo_leg["coord_estimated"] is False
    assert isinstance(tokyo_leg["lat"], float) and isinstance(tokyo_leg["lng"], float)
    assert transit_leg["is_sightseeing"] is False
    swiss_leg = data["trips"][1]["legs"][0]
    assert swiss_leg["coord_estimated"] is True

    # RULE-002 summary_expenses: single-trip year 2024 suppressed, 2025 kept, private 55555 excluded
    se = data["summary_expenses"]
    assert se["total_expense"] == 29777
    assert se["hidden_single_trip_years"] == 1
    assert se["by_year"] == [{"year": 2025, "total": 22000, "trip_count": 2}]
    assert {c["category"]: c["total"] for c in se["by_category"]} == {"交通": 19777, "住宿": 10000}

    # Wishlist exported without private note
    assert len(data["wishlist"]) == 1
    wl = data["wishlist"][0]
    assert wl["country"] == "冰岛"
    assert wl["city"] == "雷克雅未克"
    assert wl["target_year"] == 2027
    assert isinstance(wl["lat"], float)
    assert "note" not in wl

    # Explicit check that no trip object contains total_expense
    assert all("total_expense" not in t for t in data["trips"])

    # Anti-leak substring assertions
    for forbidden in (
        "share_token", "tok_pub_12345", "tok_secret_999", "tok_deleted_888",
        "1888888", "123456", "两口之家保密描述", "55555", "Secret Retreat",
        "Deleted Trip", "Future Draft", "私密预算", "¥", "7,777", "1,200",
        "3,000", "舒适型", "实惠型", "占年度预算",
    ):
        assert forbidden not in raw, f"Unexpected leak in atlas-data.json: {forbidden}"
    assert "节奏很舒适" in raw


def test_export_less_than_two_public_trips_hides_expense_summary(tmp_path):
    db_path = tmp_path / "single.db"
    out_path = tmp_path / "atlas-data.json"
    engine = create_engine(f"sqlite:///{db_path}")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    s = Session()
    try:
        t = Trip(
            title="Only One",
            is_public=True, is_deleted=False, status="completed",
            start_date=date(2025, 4, 1), end_date=date(2025, 4, 3), traveler_count=1,
        )
        t.expenses = [Expense(category="餐饮", amount=1200, date=date(2025, 4, 1))]
        s.add(t)
        s.commit()
    finally:
        s.close()
        engine.dispose()

    export_atlas(db_path, out_path)
    data = json.loads(out_path.read_text(encoding="utf-8"))
    assert data["summary_expenses"]["total_expense"] is None
    assert data["summary_expenses"]["avg_expense_per_trip"] is None
    assert data["summary_expenses"]["by_year"] == []
    assert data["summary_expenses"]["by_category"] == []


def test_export_legacy_db_without_wishlist_table(tmp_path):
    db_path = tmp_path / "legacy.db"
    out_path = tmp_path / "atlas-data.json"
    _seed_sqlite_db(db_path)
    con = sqlite3.connect(db_path)
    con.execute("DROP TABLE wishlist_places")
    con.commit()
    con.close()

    stats = export_atlas(db_path, out_path)
    assert stats["wishlist_count"] == 0
    assert json.loads(out_path.read_text(encoding="utf-8"))["wishlist"] == []


def test_assert_no_leaks_rejects_injected_violations():
    session = get_session()
    try:
        session.add(Trip(
            title="Safe Trip",
            is_public=True, is_deleted=False, status="completed",
            start_date=date(2025, 1, 1), end_date=date(2025, 1, 3), traveler_count=1,
            share_token="tok_live_987",
        ))
        session.commit()
        forbidden_ids, forbidden_tokens = collect_leak_context(session)
        base_payload, _ = build_public_atlas_payload(session)
    finally:
        session.close()

    # 1) share_token value leak
    with pytest.raises(AtlasLeakError, match="share_token"):
        assert_no_leaks(base_payload, json.dumps(base_payload) + " tok_live_987", forbidden_tokens=forbidden_tokens)

    # 2) total_expense inside trips[]
    bad_trip = json.loads(json.dumps(base_payload))
    bad_trip["trips"][0]["total_expense"] = 999
    with pytest.raises(AtlasLeakError, match="total_expense"):
        assert_no_leaks(bad_trip, json.dumps(bad_trip))

    # 3) household_income inside profile
    bad_prof = json.loads(json.dumps(base_payload))
    bad_prof["profile"]["household_income"] = 1000000
    with pytest.raises(AtlasLeakError, match="household_income"):
        assert_no_leaks(bad_prof, json.dumps(bad_prof))

    # 4) single-trip year exposed in summary_expenses.by_year
    bad_sum = json.loads(json.dumps(base_payload))
    bad_sum["summary_expenses"]["by_year"] = [{"year": 2025, "total": 500, "trip_count": 1}]
    with pytest.raises(AtlasLeakError, match="single-trip year"):
        assert_no_leaks(bad_sum, json.dumps(bad_sum))

    # 5) forbidden trip id exported
    with pytest.raises(AtlasLeakError, match="non-public"):
        assert_no_leaks(base_payload, json.dumps(base_payload), forbidden_trip_ids={base_payload["trips"][0]["id"]})

    # 6) currency string leaked in trip day accommodation
    bad_text = json.loads(json.dumps(base_payload))
    bad_text["trips"][0]["legs"] = [{"days": [{"accommodation": "Hotel ¥999"}]}]
    with pytest.raises(AtlasLeakError, match="currency"):
        assert_no_leaks(bad_text, json.dumps(bad_text, ensure_ascii=False))

    # 7) non-empty cost.text in public_evaluation
    bad_eval = json.loads(json.dumps(base_payload))
    bad_eval["trips"][0]["public_evaluation"] = {"dimensions": {"cost": {"text": "性价比高"}}}
    with pytest.raises(AtlasLeakError, match="cost.text"):
        assert_no_leaks(bad_eval, json.dumps(bad_eval, ensure_ascii=False))

    # 8) wishlist note leak & unknown nested key & non-dict trip entry & RMB currency
    bad_wl = json.loads(json.dumps(base_payload))
    bad_wl["wishlist"] = [{"id": 1, "country": "冰岛", "city": "", "continent": "欧洲", "target_year": 2027, "lat": 64.1, "lng": -21.9, "coord_estimated": False, "note": "secret"}]
    with pytest.raises(AtlasLeakError, match="note"):
        assert_no_leaks(bad_wl, json.dumps(bad_wl, ensure_ascii=False))

    bad_nested = json.loads(json.dumps(base_payload))
    bad_nested["trips"][0]["unexpected_private_field"] = "oops"
    with pytest.raises(AtlasLeakError, match="unexpected trips"):
        assert_no_leaks(bad_nested, json.dumps(bad_nested, ensure_ascii=False))

    bad_type = json.loads(json.dumps(base_payload))
    bad_type["trips"] = ["not-a-dict"]
    with pytest.raises(AtlasLeakError, match="must be an object"):
        assert_no_leaks(bad_type, json.dumps(bad_type, ensure_ascii=False))

    bad_rmb = json.loads(json.dumps(base_payload))
    bad_rmb["trips"][0]["tagline"] = "花费 RMB 5000"
    with pytest.raises(AtlasLeakError, match="currency"):
        assert_no_leaks(bad_rmb, json.dumps(bad_rmb, ensure_ascii=False))

    assert isinstance(forbidden_ids, set)


def test_wishlist_api_and_overseas_home_country(client):
    # Validation errors
    assert client.post("/api/wishlist", json={"country": "  "}).status_code == 400
    assert client.post("/api/wishlist", json={"country": "冰岛", "target_year": True}).status_code == 400
    assert client.post("/api/wishlist", json={"country": "冰岛", "target_year": 2027.9}).status_code == 400
    assert client.post("/api/wishlist", json={"country": "冰岛", "target_year": "2027.5"}).status_code == 400
    assert client.post("/api/wishlist", json={"country": "冰岛", "target_year": 1999}).status_code == 400
    assert client.post("/api/wishlist", json={"country": "冰岛", "target_year": 2101}).status_code == 400
    assert client.post("/api/wishlist", json={"country": "冰" * 41}).status_code == 400
    assert client.post("/api/wishlist?public_only=1", json={"country": "冰岛"}).status_code == 403

    # Create
    r = client.post("/api/wishlist", json={
        "country": "冰岛",
        "city": "雷克雅未克",
        "target_year": 2027,
        "note": "极光环岛",
    })
    assert r.status_code == 201
    created = r.get_json()
    assert created["country"] == "冰岛"
    assert created["continent"] == "欧洲"
    assert created["note"] == "极光环岛"
    assert isinstance(created["lat"], float) and isinstance(created["lng"], float)

    # Private GET includes note; public GET strips note & created_at
    priv = client.get("/api/wishlist").get_json()
    assert len(priv) == 1 and priv[0]["note"] == "极光环岛"
    pub = client.get("/api/wishlist?public_only=1").get_json()
    assert len(pub) == 1 and "note" not in pub[0] and "created_at" not in pub[0]

    # Public DELETE blocked
    assert client.delete(f"/api/wishlist/{created['id']}?public_only=1").status_code == 403
    assert client.delete(f"/api/wishlist/{created['id']}").status_code == 200
    assert client.delete(f"/api/wishlist/{created['id']}").status_code == 404

    # /api/stats/routes exposes home_country for overseas home city
    assert client.put("/api/profile", json={"home_city": "伦敦"}).status_code == 200
    rt = client.get("/api/stats/routes").get_json()
    assert rt["home_city"] == "伦敦"
    assert rt["home_country"] == "英国"
