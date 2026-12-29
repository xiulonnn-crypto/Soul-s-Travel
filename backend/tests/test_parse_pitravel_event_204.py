"""PiTravel API：event_type=204 城际接驳应写入 transport。"""
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from services.ai_parser import parse_pitravel_api


def test_intercity_shuttle_type_204_in_transport():
    journey = {
        "name": "埃及片段",
        "start_time": 1_700_000_000_000,
        "end_time": 1_700_086_400_000,
        "user_info_list": [{"user_id": 1}],
        "day_plans": [
            {
                "day_index": 1,
                "timestamp": 1_700_000_000_000,
                "bind_political_info": [{"political_level": 3, "name": "卢克索"}],
                "events": [
                    {"event_type": 204, "name": "阿斯旺出发 至 卢克索", "transport_info": {}},
                    {"event_type": 104, "name": "卢克索神庙"},
                ],
            }
        ],
    }
    out = parse_pitravel_api({"journey": journey})
    lux = next(lg for lg in out["legs"] if lg["city"] == "卢克索")
    t = lux["days"][0].get("transport") or []
    assert any("阿斯旺" in x and "卢克索" in x for x in t), f"transport={t}"
