#!/usr/bin/env python3
"""Extract business points of interest from an OpenStreetMap .osm.pbf extract.

Usage: python extract_osm_pois.py <input.osm.pbf> <output.ndjson.gz> <state_code>

Only real OSM features that carry a name and a business-type tag are kept.
Nothing is invented: every field written comes straight from OSM tags.
Data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import gzip
import json
import sys

import osmium

BUSINESS_KEYS = ("shop", "craft", "office", "healthcare")
AMENITY_KEEP = {
    "restaurant", "cafe", "fast_food", "bar", "pub", "biergarten", "ice_cream", "food_court",
    "dentist", "doctors", "clinic", "veterinary", "pharmacy", "car_wash", "car_rental",
    "fuel", "bank", "childcare", "kindergarten", "driving_school", "language_school",
    "music_school", "nightclub", "cinema", "theatre", "events_venue", "studio",
    "vehicle_inspection", "boat_rental", "bicycle_rental", "funeral_hall", "crematorium",
    "dojo", "animal_boarding", "animal_training", "internet_cafe", "marketplace",
    "money_transfer", "payment_centre", "post_office", "printer", "self_storage",
    "social_facility", "spa", "towing", "car_repair",
}
LEISURE_KEEP = {"fitness_centre", "sports_centre", "bowling_alley", "golf_course", "dance",
                "escape_game", "amusement_arcade", "marina", "water_park", "trampoline_park",
                "miniature_golf", "horse_riding", "sauna", "tanning_salon"}
TOURISM_KEEP = {"hotel", "motel", "guest_house", "hostel", "camp_site", "caravan_site", "chalet"}
KEEP_TAG_PREFIXES = ("addr:", "contact:", "phone", "email", "website", "url", "opening_hours",
                     "brand", "operator", "check_date", "start_date", "opening_date",
                     "disused", "was:", "description", "cuisine", "facebook", "instagram",
                     "twitter", "service", "takeaway", "delivery", "reservation", "name")
PLACE_KINDS = {"city", "town", "village", "hamlet", "suburb", "neighbourhood"}
CATEGORY_KEYS = ("shop", "craft", "office", "healthcare", "amenity", "leisure", "tourism",
                 "emergency", "man_made")


def is_business(tags):
    if "name" not in tags:
        return False
    if any(k in tags for k in BUSINESS_KEYS):
        return tags.get("shop") not in ("vacant", "no")
    if tags.get("amenity") in AMENITY_KEEP:
        return True
    if tags.get("leisure") in LEISURE_KEEP:
        return True
    if tags.get("tourism") in TOURISM_KEEP:
        return True
    return False


def keep_tags(tags):
    out = {}
    for k, v in tags:
        if k in CATEGORY_KEYS or k.startswith(KEEP_TAG_PREFIXES):
            out[k] = v
    return out


class Handler(osmium.SimpleHandler):
    def __init__(self, out, state):
        super().__init__()
        self.out = out
        self.state = state
        self.count = 0
        self.places = 0

    def _emit(self, otype, obj, lat, lon):
        rec = {
            "src": "osm", "osm_type": otype, "osm_id": obj.id, "lat": round(lat, 7),
            "lon": round(lon, 7), "version": obj.version,
            "timestamp": obj.timestamp.isoformat() if obj.timestamp else None,
            "state": self.state, "tags": keep_tags(obj.tags),
        }
        self.out.write(json.dumps(rec, separators=(",", ":"), ensure_ascii=False) + "\n")
        self.count += 1

    def node(self, n):
        if not n.location.valid():
            return
        if is_business(n.tags):
            self._emit("node", n, n.location.lat, n.location.lon)
        elif n.tags.get("place") in PLACE_KINDS and "name" in n.tags:
            # Populated places form the local gazetteer used for "City, ST" searches,
            # so production never depends on a public geocoding server.
            rec = {"src": "osm", "kind": "place", "osm_id": n.id, "name": n.tags["name"],
                   "place": n.tags["place"], "lat": round(n.location.lat, 7),
                   "lon": round(n.location.lon, 7), "state": self.state,
                   "population": n.tags.get("population")}
            self.out.write(json.dumps(rec, separators=(",", ":"), ensure_ascii=False) + "\n")
            self.places += 1

    def way(self, w):
        if not is_business(w.tags):
            return
        lats, lons = [], []
        for nd in w.nodes:
            if nd.location.valid():
                lats.append(nd.location.lat)
                lons.append(nd.location.lon)
        if lats:
            # Centroid of the outline vertices; good enough for building-sized features.
            self._emit("way", w, sum(lats) / len(lats), sum(lons) / len(lons))


def main():
    src, dst, state = sys.argv[1], sys.argv[2], sys.argv[3]
    with gzip.open(dst, "wt", encoding="utf-8") as out:
        h = Handler(out, state)
        h.apply_file(src, locations=True, idx="flex_mem")
    print(f"{state}: wrote {h.count} business features and {h.places} places to {dst}")


if __name__ == "__main__":
    main()
