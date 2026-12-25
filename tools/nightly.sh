#!/bin/sh
# Tonight's timetables: regular subway week, planned changes for the next 7 days, buses. Takes a few minutes.
set -e; cd "$(dirname "$0")/.."; mkdir -p raw; G=https://rrgtfsfeeds.s3.amazonaws.com
for f in gtfs_subway gtfs_supplemented gtfs_b gtfs_bx gtfs_m gtfs_q gtfs_si gtfs_busco; do curl -fsSL --retry 3 -o raw/$f.zip $G/$f.zip; rm -rf raw/$f; python3 -c "import sys,zipfile;zipfile.ZipFile('raw/'+sys.argv[1]+'.zip').extractall('raw/'+sys.argv[1])" $f; done
curl -fsSL --retry 3 -o raw/alerts.json "https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Fsubway-alerts.json"
curl -fsSL --retry 3 -G -o raw/ent.json https://data.ny.gov/resource/i9wp-a4ja.json --data-urlencode "\$limit=5000"
python3 tools/build_subway.py; python3 tools/build_changes.py; python3 tools/build_bus.py
