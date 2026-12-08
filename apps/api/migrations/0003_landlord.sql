ALTER TABLE pending_renters ADD COLUMN purpose TEXT NOT NULL DEFAULT 'renter' CHECK(purpose IN ('renter','landlord','access'));
ALTER TABLE properties ADD COLUMN registration_id TEXT;
CREATE TABLE landlord_sessions (
  secret_hash TEXT PRIMARY KEY NOT NULL, contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE, expires_at INTEGER NOT NULL
);
CREATE INDEX landlord_session_expiry ON landlord_sessions(expires_at);
CREATE UNIQUE INDEX one_open_terms_help ON follow_ups(offer_id) WHERE purpose='help_with_terms' AND completed_at IS NULL;
CREATE TABLE renter_signup_claims (
  contact_id TEXT PRIMARY KEY NOT NULL REFERENCES contacts ON DELETE CASCADE,
  claim_id TEXT NOT NULL UNIQUE
);
