CREATE TABLE contacts (
  id TEXT PRIMARY KEY NOT NULL,
  email_normalised TEXT NOT NULL UNIQUE CHECK(email_normalised = lower(trim(email_normalised))),
  first_name TEXT NOT NULL,
  verified_at INTEGER,
  status TEXT NOT NULL CHECK(status IN ('unverified','active','withdrawn')),
  created_at INTEGER NOT NULL
);
CREATE TABLE properties (
  id TEXT PRIMARY KEY NOT NULL,
  flat_unit TEXT, building TEXT, street TEXT, postcode TEXT NOT NULL,
  postcode_district TEXT NOT NULL, address_key TEXT,
  type TEXT CHECK(type IN ('flat','house','maisonette','other')),
  occupancy TEXT CHECK(occupancy IN ('tenanted','vacant')),
  in_launch_area INTEGER CHECK(in_launch_area IN (0,1))
);
CREATE INDEX properties_address_key ON properties(address_key) WHERE address_key IS NOT NULL;
CREATE TABLE renter_homes (
  contact_id TEXT PRIMARY KEY NOT NULL REFERENCES contacts ON DELETE CASCADE,
  property_id TEXT REFERENCES properties ON DELETE SET NULL,
  postcode TEXT NOT NULL
);
CREATE TABLE renter_interests (
  id TEXT PRIMARY KEY NOT NULL, contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
  route TEXT NOT NULL CHECK(route IN ('buy_current','rent_to_buy','new_build')),
  is_first_choice INTEGER NOT NULL CHECK(is_first_choice IN (0,1)),
  areas TEXT CHECK(areas IS NULL OR json_valid(areas)), timing TEXT, budget_band TEXT,
  current_or_other TEXT, would_move TEXT, discussed_with_landlord TEXT,
  wants_options_first INTEGER CHECK(wants_options_first IN (0,1)),
  UNIQUE(contact_id,route)
);
CREATE UNIQUE INDEX renter_first_choice ON renter_interests(contact_id) WHERE is_first_choice = 1;
CREATE TABLE landlord_offers (
  id TEXT PRIMARY KEY NOT NULL, contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties ON DELETE CASCADE,
  route TEXT NOT NULL CHECK(route IN ('sell','sell_to_tenant','later_purchase')),
  rank INTEGER NOT NULL CHECK(rank > 0),
  terms_json TEXT CHECK(terms_json IS NULL OR json_valid(terms_json)),
  terms_status TEXT NOT NULL DEFAULT 'none' CHECK(terms_status IN ('none','partial','usable','needs_help')),
  UNIQUE(contact_id, property_id, route), UNIQUE(contact_id, property_id, rank)
);
CREATE TABLE consent_events (
  id INTEGER PRIMARY KEY, contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK(purpose IN ('service','marketing','approach_landlord','introduction')),
  granted INTEGER NOT NULL CHECK(granted IN (0,1)), wording_version TEXT NOT NULL, timestamp INTEGER NOT NULL,
  scope_id TEXT
);
CREATE TRIGGER consent_no_edit BEFORE UPDATE ON consent_events
BEGIN SELECT RAISE(ABORT,'append consent events'); END;
CREATE TRIGGER consent_no_direct_delete BEFORE DELETE ON consent_events
WHEN EXISTS(SELECT 1 FROM contacts WHERE id = OLD.contact_id)
BEGIN SELECT RAISE(ABORT,'append consent events'); END;

CREATE TABLE invitations (
  token_hash TEXT PRIMARY KEY NOT NULL, offer_id TEXT NOT NULL REFERENCES landlord_offers ON DELETE CASCADE,
  expires_at INTEGER NOT NULL, revoked_at INTEGER
);
CREATE TABLE tokens (
  token_hash TEXT PRIMARY KEY NOT NULL, contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK(purpose IN ('verify','manage','admin')), expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE TABLE matches (
  id TEXT PRIMARY KEY NOT NULL, renter_id TEXT NOT NULL REFERENCES renter_homes(contact_id) ON DELETE CASCADE,
  offer_id TEXT NOT NULL REFERENCES landlord_offers ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('possible_match','needs_check','confirmed','dismissed')),
  UNIQUE(renter_id,offer_id)
);
CREATE TABLE introductions (
  id TEXT PRIMARY KEY NOT NULL, match_id TEXT NOT NULL UNIQUE REFERENCES matches ON DELETE CASCADE,
  renter_permission INTEGER NOT NULL REFERENCES consent_events ON DELETE CASCADE,
  landlord_permission INTEGER NOT NULL REFERENCES consent_events ON DELETE CASCADE,
  created_at INTEGER NOT NULL, CHECK(renter_permission <> landlord_permission)
);
-- Phase 6 will add the reviewed two-party permission workflow.
CREATE TRIGGER introductions_disabled BEFORE INSERT ON introductions
BEGIN SELECT RAISE(ABORT,'introductions disabled'); END;
CREATE TABLE follow_ups (
  id TEXT PRIMARY KEY NOT NULL, contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
  offer_id TEXT REFERENCES landlord_offers ON DELETE CASCADE, purpose TEXT NOT NULL,
  created_at INTEGER NOT NULL, completed_at INTEGER
);
CREATE TABLE outcomes (
  id TEXT PRIMARY KEY NOT NULL, introduction_id TEXT NOT NULL REFERENCES introductions ON DELETE CASCADE,
  outcome TEXT NOT NULL, stall_reason TEXT CHECK(stall_reason IN ('price','timing','finance','property_suitability','changed_mind','other')),
  recorded_at INTEGER NOT NULL
);
CREATE TABLE admin_audit (
  id INTEGER PRIMARY KEY, admin_id TEXT NOT NULL, action TEXT NOT NULL, record_id TEXT, timestamp INTEGER NOT NULL
);
CREATE TABLE rate_limits (
  bucket INTEGER NOT NULL, key_hash TEXT NOT NULL, attempts INTEGER NOT NULL,
  PRIMARY KEY(bucket,key_hash)
);
CREATE TABLE request_receipts (
  signature TEXT PRIMARY KEY NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX request_receipts_expiry ON request_receipts(expires_at);
