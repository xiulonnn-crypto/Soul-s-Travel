"""住宿评分：市场参考为「间夜」价时，应与「住宿总支出÷夜数」对比，而非人均÷间价。"""
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from services.evaluator import _compute_accommodation_metrics


def test_two_travelers_one_room_nightly_vs_room_benchmark():
    """夫妻同房：总价 900/晚、参考间价 800/晚 → 价差约 +12.5%，不应按人均 450 判成「远低于间价」。"""
    legs = [
        {
            "city": "赫尔格达",
            "country": "埃及",
            "days": [
                {
                    "accommodation": "索马湾假日",
                    "activities": ["海滩"],
                    "transport": [],
                },
            ],
        }
    ]
    expenses = [{"category": "住宿", "amount": 900.0}]
    benchmarks = {"赫尔格达": {"avg_hotel_price_cny": 800, "country": "埃及"}}
    m = _compute_accommodation_metrics(legs, expenses, benchmarks, traveler_count=2)
    assert m["avg_nightly"] == 450
    assert m["avg_room_nightly"] == 900
    assert m["traveler_count"] == 2
    # 旧逻辑会把 450/800 判进「过低」档，综合分明显偏低；修复后应贴近满分区
    assert m["score"] >= 94, f"间夜对比正确时住宿分应较高，实际 {m['score']}"
