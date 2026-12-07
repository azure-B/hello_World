# -*- coding: utf-8 -*-
"""설문 xlsx → Back/data/survey-seed.json"""
import json
import re
from datetime import datetime, timedelta
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]
XLSX = ROOT / "백석대 캠퍼스 이동·식사 소요 시간 설문 (추첨 5명 커피 기프티콘).xlsx"
OUT = Path(__file__).resolve().parents[1] / "data" / "survey-seed.json"
# 단일 데모 계정(이승빈) — User.id
DEMO_USER_ID = "mocked_user_id"

BUILDINGS = {
    "hq": "bldg-hq",
    "hall": "bldg-hall",
    "mogyang": "bldg-mogyang",
    "truth": "bldg-truth",
}


def num(v):
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(",", ".")
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    return float(m.group()) if m else None


def parse_dt(v):
    if isinstance(v, datetime):
        return v
    s = str(v).strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            pass
    raise ValueError(s)


def iso(dt: datetime) -> str:
    return dt.replace(microsecond=0).isoformat() + "+09:00"


def main():
    wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
    ws = wb[wb.sheetnames[0]]
    rows = list(ws.iter_rows(values_only=True))
    data = rows[1:]

    movements = []
    meals = []

    for r in data:
        if r[1] is None:
            continue
        pid = int(float(r[1]))
        when = parse_dt(r[0])
        js_weekday = (when.weekday() + 1) % 7
        slot_hour = when.hour
        user_id = DEMO_USER_ID
        arrived = when

        specs = [
            (BUILDINGS["hq"], BUILDINGS["hall"], None, None, num(r[2])),
            (BUILDINGS["mogyang"], BUILDINGS["mogyang"], 1, 5, num(r[3])),
            (BUILDINGS["mogyang"], BUILDINGS["mogyang"], 5, 1, num(r[4])),
            (BUILDINGS["truth"], BUILDINGS["truth"], 1, 5, num(r[5])),
            (BUILDINGS["truth"], BUILDINGS["truth"], 5, 1, num(r[6])),
            (BUILDINGS["hq"], BUILDINGS["hq"], 1, 5, num(r[7])),
            (BUILDINGS["hq"], BUILDINGS["hq"], 5, 1, num(r[8])),
        ]
        for origin, dest, ofloor, dfloor, dur in specs:
            if dur is None or dur < 0:
                continue
            started = arrived - timedelta(minutes=dur)
            movements.append(
                {
                    "user_id": user_id,
                    "origin_building_id": origin,
                    "dest_building_id": dest,
                    "origin_floor": ofloor,
                    "dest_floor": dfloor,
                    "started_at": iso(started),
                    "arrived_at": iso(arrived),
                    "duration_min": round(dur, 2),
                    "weekday": js_weekday,
                    "slot_hour": slot_hour,
                    "weather": None,
                    "source": "manual",
                }
            )

        meal = num(r[9])
        if meal is not None and meal >= 0:
            meals.append(
                {
                    "user_id": user_id,
                    "place_id": "survey-personal-meal",
                    "waited_min": None,
                    "ate_min": round(meal, 2),
                    "total_min": round(meal, 2),
                    "arrived_at_hour": slot_hour,
                    "weekday": js_weekday,
                    "gap_min": None,
                }
            )

    out = {
        "source": XLSX.name,
        "participants": len({m["user_id"] for m in movements} | {m["user_id"] for m in meals}),
        "movement_count": len(movements),
        "meal_count": len(meals),
        "movements": movements,
        "meals": meals,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"participants={out['participants']} movements={out['movement_count']} meals={out['meal_count']}")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
