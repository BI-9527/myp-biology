"""Download one free-licence photo per animal from Wikipedia into ../img/.
Runs in GitHub Actions (see .github/workflows/animal-photos.yml)."""
import json, io, pathlib, time, requests
from PIL import Image

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent / "img"; OUT.mkdir(exist_ok=True)
KEYS = json.loads((HERE / "photos.json").read_text())
S = requests.Session()
S.headers["User-Agent"] = "BI-9527 Grade2 Animals classroom page (https://github.com/BI-9527/myp-biology)"
API = "https://en.wikipedia.org/w/api.php"

def lookup(title):
    j = S.get(API, params=dict(action="query", format="json", redirects=1, prop="pageimages",
              piprop="thumbnail|original|name", pithumbsize=1280, titles=title), timeout=30).json()
    for p in j.get("query", {}).get("pages", {}).values():
        if "thumbnail" in p or "original" in p:
            return p
    return None

def credit(fname):
    j = S.get("https://commons.wikimedia.org/w/api.php", params=dict(action="query", format="json",
              prop="imageinfo", iiprop="extmetadata", titles="File:" + fname), timeout=30).json()
    for p in j.get("query", {}).get("pages", {}).values():
        md = (p.get("imageinfo") or [{}])[0].get("extmetadata", {})
        import re
        artist = re.sub("<[^>]+>", "", md.get("Artist", {}).get("value", "Unknown")).strip()
        return artist, md.get("LicenseShortName", {}).get("value", "")
    return "Unknown", ""

credits, missing = [], []
for key, titles in KEYS.items():
    done = False
    for t in titles:
        try:
            p = lookup(t)
            if not p: continue
            for url in [p.get("thumbnail", {}).get("source"), p.get("original", {}).get("source")]:
                if not url: continue
                r = S.get(url, timeout=60)
                if r.status_code != 200: time.sleep(2); continue
                im = Image.open(io.BytesIO(r.content)).convert("RGB")
                im.thumbnail((1280, 1280))
                im.save(OUT / f"{key}.jpg", "JPEG", quality=82, optimize=True, progressive=True)
                a, l = credit(p.get("pageimage", "")) if p.get("pageimage") else ("Unknown", "")
                credits.append(f"| {key} | {p.get('title')} | {a} | {l} | https://commons.wikimedia.org/wiki/File:{p.get('pageimage','')} |")
                print("OK", key, "<-", p.get("title")); done = True; break
            if done: break
        except Exception as e:
            print("ERR", key, t, e)
        time.sleep(0.5)
    if not done: missing.append(key); print("MISSING", key)

(OUT / "CREDITS.md").write_text("# Photo credits\n\nAll photos from Wikimedia Commons via Wikipedia.\n\n| key | page | author | licence | source |\n|---|---|---|---|---|\n" + "\n".join(credits) + "\n")
print("missing:", missing)
