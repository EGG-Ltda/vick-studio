-- Public identification authorizes new bookings, never access to a customer account.
ALTER TABLE customer_accounts ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE customer_sessions ADD COLUMN purpose text NOT NULL DEFAULT 'booking'
  CHECK(purpose IN ('booking','verified'));
-- Existing personal data, credentials and history are preserved. Existing sessions
-- are deliberately limited too, so switching flows cannot retain account access.
UPDATE customer_sessions SET expires_at=LEAST(expires_at,now()+interval '30 minutes');
CREATE TABLE customer_booking_requests (
 account_id integer NOT NULL REFERENCES customer_accounts(id),
 kind text NOT NULL, request_key uuid NOT NULL, session_hash text NOT NULL,
 PRIMARY KEY(account_id,kind,request_key)
);
-- An old idempotency key must not expose an earlier reservation through a new identification.
INSERT INTO customer_booking_requests SELECT booking_account_id,'booking',request_key,'' FROM salon_schedules WHERE booking_account_id IS NOT NULL AND request_key IS NOT NULL ON CONFLICT DO NOTHING;
INSERT INTO customer_booking_requests SELECT account_id,'group',request_key,'' FROM booking_groups ON CONFLICT DO NOTHING;
INSERT INTO customer_booking_requests SELECT account_id,'package',request_key,'' FROM package_purchases ON CONFLICT DO NOTHING;
INSERT INTO customer_booking_requests SELECT account_id,'package-reservation',request_key,'' FROM package_reservations ON CONFLICT DO NOTHING;
