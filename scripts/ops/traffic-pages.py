"""Map only public, canonical wiki paths to safe GoAccess keys."""
import sys
from urllib.parse import unquote
from xml.etree import ElementTree

prefix = "https://dykkepedia.com/wiki/"
for loc in ElementTree.parse(sys.stdin.buffer).iterfind(".//{*}loc"):
    url = loc.text or ""
    if url.startswith(prefix):
        slug = unquote(url[len(prefix):])
        if slug and not any(c in slug for c in "/\t\r\n"):
            print("/wiki/" + slug, "/wiki/" + slug.encode().hex(), sep="\t")
