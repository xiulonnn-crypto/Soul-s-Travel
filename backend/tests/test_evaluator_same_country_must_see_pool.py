"""同行程、同国家：必去点匹配应合并各城 leg 的活动名（尼罗河等多城线常见）。"""
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from services.evaluator import _compute_attractions_metrics, _evaluate_city

BENCHMARKS_EG = {
    "开罗": {
        "country": "埃及",
        "avg_daily_cost_cny": 820,
        "must_see": ["吉萨金字塔"],
        "typical_stay_days": 3,
    },
    "阿斯旺": {
        "country": "埃及",
        "avg_daily_cost_cny": 690,
        "must_see": ["菲莱神庙"],
        "typical_stay_days": 2,
    },
}


def test_philae_on_cairo_leg_still_covers_aswan_must_see():
    """菲莱神庙记在开罗 leg 的 day 里时，阿斯旺必去点仍应算已覆盖。"""
    legs = [
        {
            "id": 10,
            "city": "开罗",
            "country": "埃及",
            "days": [
                {
                    "day_number": 1,
                    "activities": ["吉萨金字塔", "菲莱神庙"],
                    "transport": [],
                    "accommodation": "尼罗河游轮",
                },
            ],
        },
        {
            "id": 11,
            "city": "阿斯旺",
            "country": "埃及",
            "days": [
                {
                    "day_number": 2,
                    "activities": [],
                    "transport": [],
                    "accommodation": "尼罗河游轮",
                },
            ],
        },
    ]
    m = _compute_attractions_metrics(legs, BENCHMARKS_EG, past_visited={})
    by_city = {c["city"]: c for c in m["cities"]}
    assert "菲莱神庙" in by_city["阿斯旺"]["covered"], (
        f"阿斯旺 covered 应含菲莱神庙，实际 missed={by_city['阿斯旺']['missed']}"
    )
    assert by_city["阿斯旺"]["raw_coverage_pct"] == 100


def test_evaluate_city_aswan_missed_spots_excludes_cross_leg_philae():
    """城市评价卡片的遗漏列表应与整体景点维度一致。"""
    legs = [
        {
            "id": 20,
            "city": "开罗",
            "country": "埃及",
            "days": [
                {
                    "activities": ["菲莱神庙"],
                    "transport": [],
                    "accommodation": "H",
                },
            ],
        },
        {
            "id": 21,
            "city": "阿斯旺",
            "country": "埃及",
            "days": [
                {"activities": [], "transport": [], "accommodation": "H2"},
            ],
        },
    ]
    leg_aswan = legs[1]
    ev = _evaluate_city(leg_aswan, [], BENCHMARKS_EG, trip_legs=legs)
    assert "菲莱神庙" not in (ev.get("missed_spots") or [])


def test_different_countries_do_not_merge_visits():
    """不同国家 leg 之间不合并活动（避免误把邻国写进必去匹配）。"""
    legs = [
        {
            "city": "伦敦",
            "country": "英国",
            "days": [{"activities": ["大本钟"], "transport": [], "accommodation": "A"}],
        },
        {
            "city": "巴黎",
            "country": "法国",
            "days": [{"activities": [], "transport": [], "accommodation": "B"}],
        },
    ]
    bench = {
        "伦敦": {
            "country": "英国",
            "must_see": ["大本钟"],
            "typical_stay_days": 3,
        },
        "巴黎": {
            "country": "法国",
            "must_see": ["埃菲尔铁塔"],
            "typical_stay_days": 3,
        },
    }
    m = _compute_attractions_metrics(legs, bench, past_visited={})
    paris = next(c for c in m["cities"] if c["city"] == "巴黎")
    assert paris["missed"] == ["埃菲尔铁塔"]
