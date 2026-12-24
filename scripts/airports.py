"""Filter the OurAirports airports.csv export for Atlas."""
import csv
import json
import sys
from pathlib import Path

airports = []
with open(sys.argv[1], encoding="utf-8-sig", newline="") as source:
    for row in csv.DictReader(source):
        code = row["iata_code"]
        if row["scheduled_service"] != "yes" or len(code) != 3:
            continue
        if row["type"] not in ("large_airport", "medium_airport", "small_airport"):
            continue
        xy = [round(float(row[field]), 5) for field in ("longitude_deg", "latitude_deg")]
        airports.append([code, row["name"], xy, int(row["type"] == "large_airport")])
Path("public/data/airports.json").write_text(
    json.dumps(sorted(airports), ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
)
print(f"Included {len(airports)} airports")
