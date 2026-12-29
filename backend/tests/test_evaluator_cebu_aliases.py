"""宿雾景点覆盖别名：OCR 英文/繁体活动名不得误报为遗漏。"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from services.evaluator import _compute_attractions_metrics, _load_benchmarks


TRIP18_CEBU_LEGS = [{
    "city": "宿雾市",
    "country": "菲律宾",
    "days": [{
        "day_number": 4,
        "date": "2026-06-20",
        "activities": [
            "Oslobwhale sharkviewing",
            "Tumalog Falls",
            "宿雾墨寶潘吧潜水中心/MoalBoalDiveBar",
        ],
        "transport": [],
    }],
}]


def _cebu_city_result():
    metrics = _compute_attractions_metrics(TRIP18_CEBU_LEGS, _load_benchmarks())
    return next(city for city in metrics["cities"] if city["city"] == "宿雾市")


def test_trip18_ocr_activity_aliases_cover_cebu_must_see():
    """6.20 的三个实际活动应覆盖鲸鲨、沙丁鱼与托马洛格瀑布。"""
    city = _cebu_city_result()

    assert {"奥斯洛鲸鲨", "墨宝沙丁鱼", "托马洛格瀑布"}.issubset(city["covered"]), (
        f"已去景点不应被漏报；covered={city['covered']}, missed={city['missed']}"
    )
    assert not {"奥斯洛鲸鲨", "墨宝沙丁鱼", "托马洛格瀑布"}.intersection(city["missed"])


def test_cebu_aliases_keep_unvisited_spots_missed():
    """别名不能放宽成泛匹配，未去的历史城区景点仍应保留为遗漏。"""
    city = _cebu_city_result()
    assert "麦哲伦十字架" in city["missed"]
    assert "圣佩德罗堡" in city["missed"]


def test_trip19_melbourne_road_and_apostles_are_not_missed():
    """行程 19 里「大洋路」与 OCR 名「十二门徒石柱」均应命中墨尔本必去点。"""
    legs = [{
        "city": "墨尔本",
        "country": "澳大利亚",
        "days": [{
            "day_number": 9,
            "date": "2026-10-03",
            "activities": ["大洋路", "十二门徒石柱"],
            "transport": [],
        }],
    }]

    metrics = _compute_attractions_metrics(legs, _load_benchmarks())
    melbourne = next(city for city in metrics["cities"] if city["city"] == "墨尔本")

    assert "大洋路" in melbourne["covered"]
    assert "十二使徒岩" in melbourne["covered"]
    assert "大洋路" not in melbourne["missed"]
    assert "十二使徒岩" not in melbourne["missed"]
