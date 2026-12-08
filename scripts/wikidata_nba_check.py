"""One-off check: how well does Wikidata cover NBA team history for pre-1994 players? Prints to the log."""
import json, urllib.request, urllib.parse
NAMES = ["Larry Bird", "Magic Johnson", "Kareem Abdul-Jabbar", "Julius Erving", "Charles Barkley", "Moses Malone",
         "Wilt Chamberlain", "Bill Russell", "Oscar Robertson", "Jerry West", "Elgin Baylor", "Pete Maravich",
         "Isiah Thomas", "Dominique Wilkins", "Bernard King", "Adrian Dantley", "George Gervin", "Bob McAdoo",
         "Kevin McHale", "Alex English", "World B. Free", "Spud Webb", "Manute Bol", "Bill Laimbeer",
         "Robert Parish", "Clyde Drexler", "Tom Chambers", "Mark Aguirre", "Danny Ainge", "Rick Barry"]
Q = """
SELECT ?name ?p ?teamLabel ?start ?end WHERE {
  VALUES ?name { %s }
  ?p rdfs:label ?name ; wdt:P106 wd:Q3665646 .
  ?p p:P54 ?st . ?st ps:P54 ?team . ?team wdt:P118 wd:Q155223 .
  OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} ORDER BY ?name ?start
""" % " ".join('"%s"@en' % n for n in NAMES)
url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": Q, "format": "json"})
req = urllib.request.Request(url, headers={"User-Agent": "TrivialSportsBot/1.0 (https://trivialsports.com)"})
rows = json.load(urllib.request.urlopen(req, timeout=120))["results"]["bindings"]
by = {}
for r in rows:
    by.setdefault(r["name"]["value"], []).append((r["teamLabel"]["value"], r.get("start", {}).get("value", "")[:4], r.get("end", {}).get("value", "")[:4]))
for n in NAMES:
    print(f"{n}: " + ("; ".join(f"{t} {a}-{b}" for t, a, b in by.get(n, [])) or "NOT FOUND"))

# Overall coverage: NBA players whose NBA team memberships end before 1994
Q2 = """
SELECT (COUNT(DISTINCT ?p) AS ?n) (COUNT(?st) AS ?stints) WHERE {
  ?p wdt:P106 wd:Q3665646 ; p:P54 ?st . ?st ps:P54 ?team . ?team wdt:P118 wd:Q155223 .
  ?st pq:P582 ?end . FILTER(YEAR(?end) < 1994)
}"""
url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": Q2, "format": "json"})
r = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "TrivialSportsBot/1.0"}), timeout=300))
print("pre-1994 NBA stints on Wikidata:", r["results"]["bindings"][0])
