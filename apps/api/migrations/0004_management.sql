ALTER TABLE landlord_sessions ADD COLUMN scope TEXT NOT NULL DEFAULT 'landlord' CHECK(scope IN ('landlord','renter'));
CREATE TABLE manage_guards (key TEXT NOT NULL PRIMARY KEY);
CREATE TABLE deletion_counts (id INTEGER PRIMARY KEY CHECK(id=1),total INTEGER NOT NULL);
CREATE TABLE anonymous_consent (purpose TEXT NOT NULL,wording_version TEXT NOT NULL,granted INTEGER NOT NULL,total INTEGER NOT NULL,PRIMARY KEY(purpose,wording_version,granted));
CREATE TRIGGER count_removed_contact BEFORE DELETE ON contacts BEGIN
  INSERT INTO deletion_counts VALUES(1,1) ON CONFLICT(id) DO UPDATE SET total=total+1;
  INSERT INTO anonymous_consent SELECT purpose,wording_version,granted,count(*) FROM consent_events WHERE contact_id=OLD.id GROUP BY purpose,wording_version,granted
  ON CONFLICT(purpose,wording_version,granted) DO UPDATE SET total=total+excluded.total;
END;
CREATE TRIGGER remove_unused_renter_property AFTER DELETE ON renter_homes BEGIN
  DELETE FROM properties WHERE id=OLD.property_id AND NOT EXISTS(SELECT 1 FROM renter_homes WHERE property_id=OLD.property_id) AND NOT EXISTS(SELECT 1 FROM landlord_offers WHERE property_id=OLD.property_id);
END;
CREATE TRIGGER remove_unused_offered_property AFTER DELETE ON landlord_offers BEGIN
  DELETE FROM properties WHERE id=OLD.property_id AND NOT EXISTS(SELECT 1 FROM renter_homes WHERE property_id=OLD.property_id) AND NOT EXISTS(SELECT 1 FROM landlord_offers WHERE property_id=OLD.property_id);
END;
ALTER TABLE properties ADD COLUMN owner_address_key TEXT;
UPDATE properties SET owner_address_key=id WHERE id IN (SELECT property_id FROM landlord_offers);
CREATE UNIQUE INDEX property_owner_address ON properties(owner_address_key);
