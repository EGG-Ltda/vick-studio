-- Keep every employee identifier and relationship. Existing names are copied
-- without guessing identities from logins or changing historical snapshots.
ALTER TABLE employees ADD COLUMN display_name text;
UPDATE employees e SET display_name=p.name FROM persons p WHERE p.id=e.person_id;
ALTER TABLE employees ALTER COLUMN display_name SET NOT NULL;
ALTER TABLE employees ADD CONSTRAINT employee_display_name_valid CHECK(length(trim(display_name)) BETWEEN 1 AND 255);
CREATE INDEX employee_person_lookup ON employees(person_id);

-- Legacy inserts may omit the new field. Never overwrite an explicitly supplied
-- employee name, and never propagate later changes from persons to employees.
CREATE FUNCTION initialize_employee_display_name() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.display_name IS NULL THEN SELECT name INTO NEW.display_name FROM persons WHERE id=NEW.person_id; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER initialize_employee_display_name BEFORE INSERT ON employees
 FOR EACH ROW EXECUTE FUNCTION initialize_employee_display_name();
