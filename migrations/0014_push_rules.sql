-- Notification rules (docs/PUSH.md "Sending rules", docs/EDITORIAL.md "Push alerts").
-- articles.push_alert = 1: the routine judged the story worth interrupting readers for (decision tree in
--   docs/EDITORIAL.md). At most one a day; most days none. Featuring no longer sends a notification.
-- daily_digests.push: NULL = automatic (sent when the summary has at least 3 items), 1 = send, 0 = do not send.
ALTER TABLE articles ADD COLUMN push_alert INTEGER NOT NULL DEFAULT 0;
ALTER TABLE daily_digests ADD COLUMN push INTEGER;
