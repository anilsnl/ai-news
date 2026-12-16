-- Feed items keep a short description from the feed (first 600 characters, tags stripped),
-- so the editorial routine can judge an item without relying on its title alone.
ALTER TABLE feed_items ADD COLUMN summary TEXT;
