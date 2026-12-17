-- From the repository root with the sqlite3 CLI and a public data release:
-- sqlite3 -readonly -header -csv data/dykkepedia.sqlite < scripts/data/places.sql
-- Use data/edits.sqlite instead for a local installation with its own edits.
WITH latest AS (
  SELECT slug, entry_json
  FROM revisions
  WHERE id IN (
    SELECT max(id) FROM revisions
    WHERE slug NOT LIKE 'Diskusjon:%'
    GROUP BY slug
  )
), places AS (
  -- A new revision replaces the whole entry, including cleared coordinates.
  SELECT page.key AS slug,
         page.value ->> '$.doc.title' AS title,
         page.value ->> '$.doc.kind' AS kind,
         page.value ->> '$.doc.fields.lat' AS lat,
         page.value ->> '$.doc.fields.lon' AS lon
  FROM json_each(CAST(readfile('content/docs.json') AS TEXT)) AS page
  WHERE NOT EXISTS (SELECT 1 FROM latest WHERE latest.slug = page.key)
  UNION ALL
  SELECT slug, entry_json ->> '$.title', entry_json ->> '$.kind',
         entry_json ->> '$.lat', entry_json ->> '$.lon'
  FROM latest
  WHERE entry_json IS NOT NULL
)
SELECT slug, title, kind, lat, lon
FROM places
WHERE kind IN ('wreck', 'dive_site')
ORDER BY slug;
