"""Aggregate traffic.sh --sections output before the first GoatCounter release."""
from collections import Counter, defaultdict
import json
import re
import sys

START = "2026-12-22T15:13:02"
CUTOFF = "2026-12-25T12:38:49"
days = defaultdict(Counter)
for line in sys.stdin:
    host, date, time, key, status, size = line.split()
    if not START <= date + "T" + time < CUTOFF:
        continue
    if host != "127.0.0.1" or status != "200" or not re.fullmatch(
        r"/(?:oversikt|sok|bilder|siste-endringer|om|wiki(?:/[0-9a-f]+)?)?", key
    ):
        sys.exit("Expected sanitized wiki section keys")
    days[date][key] += 1

json.dump(days, sys.stdout, sort_keys=True, separators=(",", ":"))
