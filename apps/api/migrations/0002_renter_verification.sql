CREATE TABLE pending_renters (
  token_hash TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  expires_at INTEGER NOT NULL
);
CREATE INDEX pending_renters_expiry ON pending_renters(expires_at);
CREATE TABLE renter_redemptions (token_hash TEXT PRIMARY KEY NOT NULL);
CREATE TRIGGER require_pending_renter BEFORE INSERT ON renter_redemptions
WHEN NOT EXISTS (SELECT 1 FROM pending_renters WHERE token_hash=NEW.token_hash AND expires_at>unixepoch())
BEGIN SELECT RAISE(ABORT,'link unavailable'); END;
CREATE TRIGGER consume_pending_renter AFTER INSERT ON renter_redemptions
BEGIN DELETE FROM pending_renters WHERE token_hash=NEW.token_hash;
DELETE FROM renter_redemptions WHERE token_hash=NEW.token_hash; END;
ALTER TABLE renter_homes ADD COLUMN outside_launch_area INTEGER CHECK(outside_launch_area IN (0,1));
