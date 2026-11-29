-- Each kind needs one category new entries start in.
ALTER TABLE categories ADD COLUMN is_default
  INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1));
UPDATE categories SET is_default = 1
  WHERE id IN (
    '00000000-0000-4000-8000-000000000201',
    '00000000-0000-4000-8000-000000000202'
  );
CREATE UNIQUE INDEX IF NOT EXISTS
  one_default_category_per_kind
  ON categories(kind) WHERE is_default = 1;
