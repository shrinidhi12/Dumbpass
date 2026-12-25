#!/bin/sh
# City map data. Changes slowly, so run it a few times a year. Then: build_city.py, build_places.py
set -e; mkdir -p raw; C=https://data.cityofnewyork.us/resource; get() { curl -fsSL --retry 3 -G -o "raw/$1" "$2" --data-urlencode "\$limit=500000" ${3:+--data-urlencode "\$select=$3"} ${4:+--data-urlencode "\$group=$4"}; echo "$1"; }
get cl.csv $C/inkn-q76z.csv the_geom,full_street_name,l_low_hn,l_high_hn,r_low_hn,r_high_hn,rw_type,boroughcode,from_level_code,to_level_code,posted_speed,number_travel_lanes,nonped,status,trafdir
get poi.json $C/t95h-5fsr.json the_geom,feature_name,facility_type,facility_domains,boroughcode
get parks.json $C/enfh-gkve.json signname,acres,typecategory,multipolygon
get boro.json $C/gthc-hcne.geojson
get rest.json $C/43nn-pn8j.json "camis,dba,boro,latitude,longitude,max(inspection_date) as d" camis,dba,boro,latitude,longitude
curl -fsSL --retry 3 -o raw/NewYork.osm.pbf https://download.bbbike.org/osm/bbbike/NewYork/NewYork.osm.pbf
