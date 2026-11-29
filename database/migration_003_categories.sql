-- Categories are people-facing names, so keep
-- them unique within each kind.
CREATE UNIQUE INDEX IF NOT EXISTS
  categories_name_kind_key
  ON categories(kind, lower(trim(name)));

-- Every new entry starts here until the user
-- chooses a different category.
INSERT OR IGNORE INTO categories (id, name, kind)
VALUES
  ('00000000-0000-4000-8000-000000000201',
   'Uncategorized', 'expense'),
  ('00000000-0000-4000-8000-000000000202',
   'Uncategorized', 'income');

-- A party address has five familiar parts.
ALTER TABLE parties ADD COLUMN address_line1 TEXT;
ALTER TABLE parties ADD COLUMN address_line2 TEXT;
ALTER TABLE parties ADD COLUMN city TEXT;
ALTER TABLE parties ADD COLUMN state TEXT;
ALTER TABLE parties ADD COLUMN zip TEXT;
UPDATE parties SET address_line1 = address
  WHERE address IS NOT NULL;
