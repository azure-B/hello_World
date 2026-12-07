"""Build a weekly timetable forecast and estimate campus travel for a requested trip."""
import argparse
import csv
import itertools
import json
import math
import os
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "others" / "campus-movement-v1"
KST = timezone(timedelta(hours=9))
SLOT_MINUTES = 10
DOWN_RATIOS = (0.7, 0.8, 0.9)
UP_MINUTES = {"본부동": 8, "목양관": 3, "진리관": 3}
WALK_SURVEY = ("본부동", "백석홀", 7)
CAMPUS_WALK_M_PER_MIN = 50  # Same clear-weather speed as Back/src/utils/walk-speed.ts.
ROOM_PREFIXES = (
    ("본부", "본부동"), ("조형", "조형관"), ("진리", "진리관"),
    ("체육", "체육관"), ("목양", "목양관"), ("지혜", "지혜관"),
    ("예술", "예술대학동"), ("글로벌", "글로벌관"), ("음악", "음악관"),
    ("백석홀", "백석홀"), ("자유", "자유관"), ("승리", "승리관"),
)
DAYS = "월화수목금"


def read_table(url, headers, table, fields, **filters):
    rows = []
    for offset in itertools.count(step=1000):
        params = urlencode(dict(select=fields, order="id", limit=1000, offset=offset, **filters))
        request = Request(f"{url}/rest/v1/{table}?{params}", headers=headers)
        with urlopen(request, timeout=25) as response:
            page = json.load(response)
        rows.extend(page)
        if len(page) < 1000:
            break
    if len(rows) != len({row["id"] for row in rows}):
        raise ValueError(f"Duplicate IDs while reading {table}")
    return rows


def load_inputs(env_file, term):
    settings = {}
    if env_file.is_file():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            key, delimiter, value = line.partition("=")
            if delimiter and not key.lstrip().startswith("#"):
                settings[key.strip()] = value.strip().strip("'\"")
    url = os.environ.get("SUPABASE_URL") or settings.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or settings.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise ValueError("SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 필요합니다.")
    headers = {"apikey": key, "Authorization": "Bearer " + key}
    url = url.rstrip("/")
    courses = read_table(
        url, headers, "Course",
        "id,code,title,professor,room,capacity,online,meetings,day,startTime,endTime",
        id=f"like.{term}_*",
    )
    if not courses or any(not row["id"].startswith(term + "_") for row in courses):
        raise ValueError("선택한 학기의 수업을 확인할 수 없습니다.")
    buildings = read_table(url, headers, "Building", "id,name,x,y")
    edges = read_table(url, headers, "CampusEdge", "id,fromBuildingId,toBuildingId,walkingMinutes")
    return courses, buildings, edges


def clock_minute(value):
    parts = str(value or "").split(":")
    if len(parts) not in (2, 3) or not all(part.isdecimal() for part in parts):
        return None
    hour, minute = int(parts[0]), int(parts[1])
    if 0 <= hour <= 23 and 0 <= minute <= 59:
        return hour * 60 + minute
    return None


def meetings_for(course):
    meetings = course["meetings"] or []
    if isinstance(meetings, str):
        meetings = json.loads(meetings)
    if not meetings and course["day"] is not None:
        meetings = [{"day": course["day"], "start": course["startTime"], "end": course["endTime"]}]
    for meeting in meetings:
        day, start, end = meeting["day"], clock_minute(meeting["start"]), clock_minute(meeting["end"])
        if day in range(1, 6) and start is not None and end is not None and start < end:
            yield day, start, end


def unique_meetings(courses):
    groups = {}
    audit = dict(course_rows=len(courses), mapped_course_rows=0, duplicate_meetings=0, capacity_conflicts=0)
    for row in courses:
        room = "".join((row["room"] or "").split())
        building = next((name for prefix, name in ROOM_PREFIXES if room.startswith(prefix)), None)
        capacity = row["capacity"]
        times = list(meetings_for(row))
        if not building or not capacity or capacity < 0 or not times:
            continue
        audit["mapped_course_rows"] += 1
        for day, start, end in times:
            key = (row["code"] or row["id"], row["title"], row["professor"], room, day, start, end)
            if key in groups:
                previous = groups[key]
                audit["duplicate_meetings"] += 1
                audit["capacity_conflicts"] += int(previous[4] != capacity)
                capacity_for_meeting = max(previous[4], capacity)
                online_flag = previous[5] or bool(row["online"])
            else:
                capacity_for_meeting = capacity
                online_flag = bool(row["online"])
            groups[key] = (building, day, start, end, capacity_for_meeting, online_flag)
    audit["unique_meetings"] = len(groups)
    return list(groups.values()), audit


def bins_between(start, end):
    start = max(0, start)
    end = min(24 * 60, end)
    if start >= end:
        return range(0)
    return range(start // SLOT_MINUTES * SLOT_MINUTES, end, SLOT_MINUTES)


def terciles(values):
    positive = sorted(value for value in values if value > 0)
    if not positive:
        return [0, 0]
    return [positive[math.ceil(len(positive) * q / 3) - 1] for q in (1, 2)]


def grade(value, cuts):
    if value <= cuts[0]:
        return 0
    return 1 if value <= cuts[1] else 2


def campus_crowd(courses):
    meetings, audit = unique_meetings(courses)
    if not meetings:
        raise ValueError("혼잡도를 계산할 강의실과 시간표가 없습니다.")
    slots = defaultdict(lambda: [0, 0, 0, 0])
    for building, day, start, end, capacity, online in meetings:
        # The two directions can overlap. Each uses its own capacity and grade.
        for direction, span in enumerate(((start - SLOT_MINUTES, start), (end, end + SLOT_MINUTES))):
            for minute in bins_between(*span):
                values = slots[building, day, minute]
                values[direction] += capacity
                if online:
                    values[direction + 2] += capacity
    buildings = sorted({m[0] for m in meetings})
    thresholds = {}
    for building in buildings:
        capacities = [value for key, value in slots.items() if key[0] == building]
        thresholds[building] = [terciles(value[index] for value in capacities) for index in (0, 1)]
    return slots, thresholds, audit


def straight_line_m(origin, destination):
    if None in (origin["x"], origin["y"], destination["x"], destination["y"]):
        return None
    lat1, lon1, lat2, lon2 = map(math.radians, (origin["x"], origin["y"], destination["x"], destination["y"]))
    a = math.sin((lat2-lat1)/2)**2 + math.cos(lat1)*math.cos(lat2)*math.sin((lon2-lon1)/2)**2
    return round(2 * 6371000 * math.asin(math.sqrt(min(1, a))))


def building_routes(buildings, edges):
    directed = {}
    for edge in edges:
        minutes = edge["walkingMinutes"]
        if isinstance(minutes, (int, float)) and minutes > 0:
            key = edge["fromBuildingId"], edge["toBuildingId"]
            if key in directed and directed[key] != minutes:
                raise ValueError(f"Conflicting walking minutes for {key}")
            directed[key] = minutes
    routes = []
    for origin, dest in itertools.permutations(buildings, 2):
        names = origin["name"], dest["name"]
        forward = origin["id"], dest["id"]
        distance = straight_line_m(origin, dest)
        if names == WALK_SURVEY[:2]:
            minutes, source = WALK_SURVEY[2], "survey_median"
        elif forward in directed or forward[::-1] in directed:
            minutes, source = directed.get(forward, directed.get(forward[::-1])), "campus_edge"
        elif distance is not None:
            minutes, source = max(1, round(distance / CAMPUS_WALK_M_PER_MIN)), "straight_line_speed"
        else:
            minutes, source = None, "unavailable"
        routes.append(dict(zip(
            ("origin", "destination", "straight_line_m", "walking_minutes", "walking_source"),
            (*names, distance, minutes, source),
        )))
    return routes


def fmt_minute(minute):
    return f"{minute // 60:02}:{minute % 60:02}"


def write_csv(path, headers, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(headers)
        writer.writerows(rows)


def export_model(courses, buildings, edges, term, output):
    slots, thresholds, audit = campus_crowd(courses)
    routes = building_routes(buildings, edges)
    output.mkdir(parents=True, exist_ok=True)
    csv_rows = []
    for building, cuts in thresholds.items():
        for day in range(1, 6):
            for minute in range(0, 24 * 60, SLOT_MINUTES):
                incoming, outgoing, online_in, online_out = slots.get((building, day, minute), (0, 0, 0, 0))
                csv_rows.append((building, DAYS[day-1], fmt_minute(minute), incoming, outgoing,
                                 online_in, online_out, grade(incoming, cuts[0]), grade(outgoing, cuts[1])))
    write_csv(output / "weekly-crowd.csv", (
        "building", "weekday", "start_kst", "incoming_seats", "outgoing_seats",
        "incoming_with_online_flag", "outgoing_with_online_flag", "incoming_level", "outgoing_level",
    ), csv_rows)
    write_csv(output / "building-routes.csv", list(routes[0]), (list(route.values()) for route in routes))
    model = {"term": term, "slot_minutes": SLOT_MINUTES, "audit": audit,
             "thresholds": thresholds, "routes": routes,
             "active_slots": [[*key, *counts] for key, counts in sorted(slots.items())]}
    (output / "model.json").write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return dict(**audit, buildings=len(thresholds), slots=len(csv_rows), walking_routes=len(routes))


def elevator_leg(building, from_floor, to_floor, outgoing_level):
    if from_floor == to_floor:
        return {"minutes": 0, "floors": 0, "reason": "same_floor"}
    floors = abs((from_floor if from_floor > 0 else from_floor + 1)
                 - (to_floor if to_floor > 0 else to_floor + 1))
    if building not in UP_MINUTES or {from_floor, to_floor} != {1, 5}:
        return {"minutes": None, "floors": floors, "reason": "no_survey_basis"}
    if from_floor == 1:
        return {"minutes": UP_MINUTES[building], "floors": floors, "reason": "survey_median"}
    ratio = DOWN_RATIOS[1 if outgoing_level is None else outgoing_level]
    return {"minutes": round(UP_MINUTES[building]*ratio, 2), "floors": floors,
            "reason": "assumed_down_ratio", "outgoing_level": outgoing_level, "ratio": ratio}


def estimate(model, origin, from_floor, destination, to_floor, departure):
    if departure.tzinfo is None or not from_floor or not to_floor:
        raise ValueError("출발 시각에 시간대가 필요하며 층은 0이 될 수 없습니다.")
    buildings = model["thresholds"].keys() | {route["origin"] for route in model["routes"]}
    if origin not in buildings or destination not in buildings:
        raise ValueError("시간표 또는 건물 좌표에 없는 건물입니다.")
    local = departure.astimezone(KST)
    day = local.isoweekday()
    minute = local.hour * 60 + local.minute
    bin_start = minute // SLOT_MINUTES * SLOT_MINUTES
    known = day <= 5 and origin in model["thresholds"]
    outgoing = next((row[4] for row in model["active_slots"] if row[:3] == [origin, day, bin_start]), 0) if known else None
    level = grade(outgoing, model["thresholds"][origin][1]) if known else None
    if origin == destination:
        walking = {"walking_minutes": 0, "straight_line_m": 0, "walking_source": "same_building"}
        origin_lift = elevator_leg(origin, from_floor, to_floor, level)
        destination_lift = elevator_leg(destination, to_floor, to_floor, None)
    else:
        walking = next((row for row in model["routes"] if (row["origin"], row["destination"]) == (origin, destination)),
                       {"walking_minutes": None, "straight_line_m": None, "walking_source": "unavailable"})
        origin_lift = elevator_leg(origin, from_floor, 1, level)
        destination_lift = elevator_leg(destination, 1, to_floor, None)
    parts = [origin_lift["minutes"], walking["walking_minutes"], destination_lift["minutes"]]
    return {"departure_kst": local.isoformat(), "outgoing_level": level, "outgoing_seats": outgoing,
            "origin_elevator": origin_lift, "walking": walking, "destination_elevator": destination_lift,
            "vertical_m": None, "total_minutes": round(sum(parts), 2) if None not in parts else None}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    commands = parser.add_subparsers(dest="command", required=True)
    refresh = commands.add_parser("refresh")
    refresh.add_argument("--term", default="2026_2")
    refresh.add_argument("--env-file", type=Path, default=ROOT.parent / ".env")
    route = commands.add_parser("estimate")
    route.add_argument("origin")
    route.add_argument("from_floor", type=int)
    route.add_argument("destination")
    route.add_argument("to_floor", type=int)
    route.add_argument("departure", type=datetime.fromisoformat)
    args = parser.parse_args()
    if args.command == "refresh":
        result = export_model(*load_inputs(args.env_file, args.term), args.term, args.output)
    else:
        model = json.loads((args.output / "model.json").read_text(encoding="utf-8"))
        result = estimate(model, args.origin, args.from_floor, args.destination, args.to_floor, args.departure)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
