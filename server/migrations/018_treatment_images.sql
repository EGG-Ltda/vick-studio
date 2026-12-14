-- Optional media reuses the artwork storage already used by packages.
ALTER TABLE salon_treatments
  ADD COLUMN image_id bigint REFERENCES promotion_art(id) ON DELETE SET NULL,
  ADD COLUMN image_alt varchar(255) NOT NULL DEFAULT '';
