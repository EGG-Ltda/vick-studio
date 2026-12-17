-- Private bytes are separate from publicly served package/service artwork.
CREATE TABLE customer_photos (
  customer_id integer PRIMARY KEY REFERENCES customers(id) ON DELETE CASCADE,
  mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  data bytea NOT NULL CHECK (octet_length(data) BETWEEN 12 AND 3145728),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by integer NOT NULL REFERENCES app_users(id)
);
-- Never expose private photos through database APIs using public/anonymous roles.
-- The backend accesses this table using the same database owner as migrations.
ALTER TABLE customer_photos ENABLE ROW LEVEL SECURITY;
