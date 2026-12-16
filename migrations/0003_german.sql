-- German (de) as a third language. Article text for de goes in article_i18n (lang = 'de');
-- only tag names need a new column. To add another language later, add tags.name_<lang> the same way.
ALTER TABLE tags ADD COLUMN name_de TEXT;
UPDATE tags SET name_de = CASE slug
  WHEN 'model' THEN 'Modelle'
  WHEN 'research' THEN 'Forschung'
  WHEN 'open-source' THEN 'Open Source'
  WHEN 'agents' THEN 'Agenten'
  WHEN 'safety' THEN 'Sicherheit'
  WHEN 'policy' THEN 'Politik und Recht'
  WHEN 'hardware' THEN 'Hardware'
  WHEN 'multimodal' THEN 'Multimodal'
  WHEN 'developer' THEN 'Entwickler'
  WHEN 'product' THEN 'Produkte'
  WHEN 'robotics' THEN 'Robotik'
  WHEN 'science' THEN 'Wissenschaft'
  WHEN 'business' THEN 'Unternehmen'
  WHEN 'education' THEN 'Bildung'
  ELSE name_en END;

-- German alt text and caption for permitted images (render.js falls back to English when empty).
ALTER TABLE article_images ADD COLUMN alt_de TEXT;
ALTER TABLE article_images ADD COLUMN caption_de TEXT;
