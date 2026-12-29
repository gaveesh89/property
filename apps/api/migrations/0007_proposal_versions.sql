CREATE TABLE proposal_versions (
 offer_id TEXT NOT NULL REFERENCES landlord_offers ON DELETE CASCADE,
 version INTEGER NOT NULL,
 recorded_at INTEGER NOT NULL,
 terms_json TEXT NOT NULL CHECK(json_valid(terms_json)),
 PRIMARY KEY(offer_id,version)
);
-- statement
INSERT INTO proposal_versions SELECT id,1,unixepoch(),terms_json FROM landlord_offers WHERE terms_json IS NOT NULL;
-- statement
CREATE TRIGGER version_changed_terms AFTER UPDATE OF terms_json ON landlord_offers
WHEN OLD.terms_json IS NOT NEW.terms_json BEGIN
 INSERT INTO proposal_versions(offer_id,version,recorded_at,terms_json)
 SELECT NEW.id,coalesce((SELECT max(version) FROM proposal_versions WHERE offer_id=NEW.id),0)+1,unixepoch(),NEW.terms_json
 WHERE NEW.terms_json IS NOT NULL;
 UPDATE invitations SET revoked_at=unixepoch() WHERE revoked_at IS NULL AND offer_id IN
 (SELECT id FROM landlord_offers WHERE property_id=NEW.property_id);
END;
