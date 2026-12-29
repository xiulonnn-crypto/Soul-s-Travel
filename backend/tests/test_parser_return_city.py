"""纯回程到达页也必须结构化为已知城市，不能落入「待确认」。"""

from services.ai_parser import _extract_city_from_chunk


def test_return_arrival_page_uses_last_known_city():
    chunk = """DAY12
2026年10月06日 星期二
广州 Guangzhou
到达 广州白云国际机场T2
时间 班次
05:00 CZ344
"""

    assert _extract_city_from_chunk(chunk) == "广州"
