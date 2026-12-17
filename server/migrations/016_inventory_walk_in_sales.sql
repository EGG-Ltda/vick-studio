INSERT INTO transaction_types(name,description,created_at)
VALUES ('Venda avulsa de produto','Recebimento de venda registrada no estoque',now())
ON CONFLICT (name) DO NOTHING;

CREATE TABLE inventory_walk_in_sales (
  movement_id integer PRIMARY KEY REFERENCES inventory_movements(id),
  transaction_id integer NOT NULL UNIQUE REFERENCES salon_transactions(id),
  product_name text NOT NULL,
  gross_cents bigint NOT NULL CHECK (gross_cents > 0),
  supplier_cents bigint NOT NULL CHECK (supplier_cents BETWEEN 0 AND gross_cents)
);
