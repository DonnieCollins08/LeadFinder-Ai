# Builds a FICTIONAL dataset (names end in "(Demo)", 555-01xx phones, .example domains) for
# marketing screenshots. Loaded only into the separate leadfinder_screens database.
import gzip, json, random
random.seed(7)
C=(41.10,-81.52)  # map position for the fictional town of "Sampleton"
names=[("Harbor Light Towing","shop","car_repair",{"service":"towing"}),("Maple & Main Diner","amenity","restaurant",{"website":"https://maplemain.example"}),("Fern Street Barbers","shop","barber",{"contact:instagram":"fernstreetbarbers"}),
("Brightwater Plumbing","craft","plumber",{"website":"http://brightwater.example"}),("Northfield Dental Studio","amenity","dentist",{"website":"https://northfield.example","email":"front@northfield.example"}),("Cedar Ridge Roofing","craft","roofer",{}),
("Lakeside Auto Care","shop","car_repair",{}),("Copper Kettle Cafe","amenity","cafe",{"contact:facebook":"copperkettle"}),("Summit Fitness Club","leisure","fitness_centre",{"website":"https://summitfit.example"}),("Greenway Lawn Pros","craft","gardener",{}),
("Riverside Electric","craft","electrician",{"start_date":"2026-05"}),("Bluebird Bakery","shop","bakery",{}),("Oak Hollow Salon","shop","hairdresser",{"website":"https://oakhollow.example"}),("Pioneer Tire & Tow","shop","tyres",{"service":"towing"}),
("Granite Peak Construction","craft","builder",{}),("Sunrise Pancake House","amenity","restaurant",{"start_date":"2026-08"}),("Elm Street Pet Clinic","amenity","veterinary",{}),("Westgate Dry Cleaners","shop","dry_cleaning",{})]
with gzip.open('/tmp/screens/OH.ndjson.gz','wt') as f:
    f.write(json.dumps({"src":"osm","kind":"place","osm_id":9000,"name":"Sampleton","place":"town","lat":C[0],"lon":C[1],"state":"OH","population":"24000"})+"\n")
    for i,(n,k,v,extra) in enumerate(names):
        tags={"name":f"{n} (Demo)",k:v,"addr:city":"Sampleton","addr:housenumber":str(100+i*7),"addr:street":random.choice(["Main St","Oak Ave","Lake Rd","Elm St"]),"addr:postcode":"44999","phone":f"+1 330 555 01{i:02d}"}
        tags.update(extra)
        f.write(json.dumps({"src":"osm","osm_type":"node","osm_id":9100+i,"lat":C[0]+random.uniform(-.12,.12),"lon":C[1]+random.uniform(-.15,.15),"version":3,"timestamp":"2026-11-0%dT00:00:00Z"%(1+i%9),"state":"OH","tags":tags})+"\n")
