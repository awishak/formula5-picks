# Works out one line colour for each team from its logo and writes
# src/teamColors.json, keyed by team id. Read only against the database.
# The colour is the logo's most common strong colour, lifted until it clears
# 4.5:1 on the deck's dark ground, so a line in that colour can be seen.
#   python3 scripts/team-colors.py <VITE_SUPABASE_URL> <VITE_SUPABASE_ANON_KEY> <folder for the logos>
import sys, json, os, struct, subprocess, colorsys, urllib.request
from collections import Counter

# No image library on this laptop: sips (built into macOS) writes a small BMP
# and the pixels are read out of it by hand.
def pixels(path):
    bmp = path + ".bmp"
    subprocess.run(["sips", "-s", "format", "bmp", "-z", "96", "96", path, "--out", bmp], check=True, capture_output=True)
    d = open(bmp, "rb").read()
    off, = struct.unpack_from("<I", d, 10)
    w, h = struct.unpack_from("<ii", d, 18)
    bpp, = struct.unpack_from("<H", d, 28)
    n = bpp // 8
    row = (w * n + 3) // 4 * 4
    for y in range(abs(h)):
        for x in range(w):
            i = off + y * row + x * n
            b, g, r = d[i], d[i + 1], d[i + 2]
            yield r, g, b, (d[i + 3] if n == 4 else 255)

URL, KEY, DIR = sys.argv[1], sys.argv[2], sys.argv[3]
BG = (7, 7, 12)

def lum(c):
    f = lambda v: (v / 255) / 12.92 if v / 255 <= 0.03928 else (((v / 255) + 0.055) / 1.055) ** 2.4
    r, g, b = (f(v) for v in c)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)
def lift(c):
    h, l, s = colorsys.rgb_to_hls(*(v / 255 for v in c))
    while contrast(tuple(round(v * 255) for v in colorsys.hls_to_rgb(h, l, s)), BG) < 4.5 and l < 0.95:
        l += 0.02
    return tuple(round(v * 255) for v in colorsys.hls_to_rgb(h, l, s))

req = urllib.request.Request(URL + "/rest/v1/teams?select=id,name,logo_url", headers={"apikey": KEY, "Authorization": "Bearer " + KEY})
teams = json.load(urllib.request.urlopen(req))
out = {}
for t in sorted(teams, key=lambda t: t["name"]):
    path = os.path.join(DIR, t["id"] + ".img")
    if not os.path.exists(path):
        open(path, "wb").write(urllib.request.urlopen(t["logo_url"]).read())
    score = Counter()
    for r, g, b, a in pixels(path):
        if a < 200: continue
        h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if s < 0.3 or l < 0.15 or l > 0.9: continue
        # Bucket by hue, weight by how strong the colour is.
        score[(round(h * 24) % 24, round(l * 5), round(s * 4))] += s
    if not score:
        out[t["id"]] = None
        print(t["name"], "no strong colour")
        continue
    # The winning hue is the one with the most weight over all its shades.
    hues = Counter()
    for (hb, lb, sb), w in score.items(): hues[hb] += w
    top = hues.most_common(2)
    hb = top[0][0]
    (_, lb, sb), _w = max(((k, w) for k, w in score.items() if k[0] == hb), key=lambda x: x[1])
    c = tuple(round(v * 255) for v in colorsys.hls_to_rgb(hb / 24, lb / 5, max(sb / 4, 0.5)))
    c = lift(c)
    hexc = "#%02x%02x%02x" % c
    second = top[1][0] if len(top) > 1 else None
    out[t["id"]] = hexc
    print(f'{t["name"]:32s} {hexc}  hue {hb} (next {second})')
json.dump(out, open(os.path.join(os.path.dirname(__file__), "..", "src", "teamColors.json"), "w"), indent=1)
