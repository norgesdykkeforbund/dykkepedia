-- MediaWiki 1.39, MariaDB. Run only after enabling read-only mode.
-- Send mariadb --batch --raw --skip-column-names output straight to
-- legacy-import.ts over SSH. Even the hex-encoded fields are private.
-- Use the installation's actual table prefix for all three tables.
-- COUNT over this one statement lets the importer reject interrupted pipes.
SELECT COUNT(*) OVER (), u.user_id, HEX(u.user_name), HEX(u.user_email),
       CASE WHEN u.user_email_authenticated REGEXP '^[1-9][0-9]{13}$' THEN 1 ELSE 0 END
FROM `user` AS u
WHERE u.user_id > 0
  AND u.user_email <> ''
  AND u.user_name NOT IN ('Maintenance script', 'MediaWiki default')
  AND NOT EXISTS (SELECT 1 FROM user_groups g
                  WHERE g.ug_user = u.user_id AND g.ug_group = 'bot')
  AND NOT EXISTS (SELECT 1 FROM ipblocks b WHERE b.ipb_user = u.user_id)
ORDER BY u.user_id;
