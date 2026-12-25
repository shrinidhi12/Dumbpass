# Dumbpass

A pocketwatch that flips open to a full map of New York. Walking, subway and bus directions, and nothing else: no feed, no browser, no notifications.

![The prototype's screens: a trip, a train, the Oops button, a subway exit, and off the route](docs/pictures/screens.png)

## Where it stands (December 25, 2026)

| Part | Status |
|---|---|
| Phone prototype (`app/`) | Works. Tested by simulation and in a browser, not yet on real trips |
| Setup portal (`app/portal.html`) | Works as a mockup. It can't talk to a watch yet |
| Route planner for the watch's chip (`watch/`) | Works on a computer. Not yet run on the chip |
| Watch software: map drawing, GPS, touch, voice | Not written yet |
| Watch hardware | Nothing ordered or built yet |

## Try it

```
cd app && python3 -m http.server 8000
```

Open http://localhost:8000 for the prototype and http://localhost:8000/portal.html for the portal. Planning happens in the browser, and nothing you type is sent anywhere.

To use it on a phone with GPS, it has to be on a secure website. In this repo, go to **Settings > Pages** and set the source to **GitHub Actions**. Then open **Actions > Update timetables and publish** and press **Run workflow**. This makes a public site and refreshes the timetables every night.

## What it does

- Plans walking, subway and bus trips, using the MTA's planned subway changes for the next 7 days.
- **Oops button:** missed the train, missed the stop, the line isn't running, wrong exit, or lost. It makes a new plan without a signal.
- Follows the route instead of trusting raw GPS, and warns when you leave it.
- Names the cross street before each turn, and the corner to look for when leaving the subway.
- Finds addresses, corners, stations, landmarks and about 75,000 shops, bars, restaurants and venues.
- Warns when its timetable is out of date.

It doesn't know about same-day delays, planned bus detours, commuter trains or ferries.

## What's here

| Folder | Contents |
|---|---|
| `app/` | The prototype, the portal and their data |
| `tools/` | Scripts that build the data from public sources |
| `watch/` | The planner in C, and the script that packs the city for the chip |
| `tests/` | `node tests/planner.js` and `python3 tests/screens.py` |
| `docs/` | [January plan](docs/plan.md), [build guide](docs/build-guide.md), [what the simulations showed](docs/simulations.md), [decisions](docs/decisions.md) |

Refresh the timetables with `sh tools/nightly.sh` (needs Python and `pip install shapely`). Rebuild the map with `sh tools/fetch_city.sh`, `python3 tools/build_city.py` and `python3 tools/build_places.py` (also needs `pip install osmium`).

## Data and credits

- Streets, addresses, parks, landmarks and restaurant inspections: [NYC Open Data](https://opendata.cityofnewyork.us/)
- Shops, bars and venues in `app/places.json`: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License](https://opendatacommons.org/licenses/odbl/), by way of [BBBike](https://download.bbbike.org/osm/)
- Timetables and planned work: [MTA](https://www.mta.info/developers). Station entrances: [New York State open data](https://data.ny.gov/)
- Typeface: Jost, under the license in `app/jost-license.txt`

This independent project isn't made or endorsed by the MTA or the City of New York. No license has been chosen for the code yet.
