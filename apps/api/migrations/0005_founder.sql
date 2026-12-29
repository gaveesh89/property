CREATE TABLE founder_links (proof_hash TEXT PRIMARY KEY, admin_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
-- statement
CREATE TABLE founder_sessions (secret_hash TEXT PRIMARY KEY, admin_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
-- statement
CREATE UNIQUE INDEX open_approach ON follow_ups(contact_id) WHERE purpose='approach_landlord' AND completed_at IS NULL;
-- statement
CREATE VIEW active_contacts AS SELECT * FROM contacts WHERE status='active' AND verified_at IS NOT NULL;
-- statement
CREATE VIEW founder_addresses AS
SELECT id, upper(replace(postcode,' ','')) postal,lower(trim(building)) building_key,lower(trim(street)) street_key,unit raw_unit,
CASE WHEN length(unit) BETWEEN 1 AND 12 AND unit NOT GLOB '*[^a-z0-9]*'
 AND (unit GLOB '*[0-9]*' OR length(unit)=1) THEN unit END unit_key
FROM (SELECT p.*, CASE WHEN lower(trim(flat_unit)) LIKE 'flat %' OR lower(trim(flat_unit)) LIKE 'unit %' THEN lower(trim(substr(trim(flat_unit),6))) WHEN lower(trim(flat_unit)) LIKE 'apt %' THEN lower(trim(substr(trim(flat_unit),5))) ELSE lower(trim(flat_unit)) END unit FROM properties p)
WHERE length(trim(building))>0 AND length(trim(street))>0;
-- statement
CREATE VIEW exact_address_keys AS SELECT id,json_array(postal,building_key,street_key,unit_key) AS key FROM founder_addresses WHERE unit_key IS NOT NULL;
-- statement
CREATE TRIGGER property_key_insert AFTER INSERT ON properties BEGIN
 UPDATE properties SET address_key=(SELECT key FROM exact_address_keys WHERE id=NEW.id) WHERE id=NEW.id;
END;
-- statement
CREATE TRIGGER property_key_update AFTER UPDATE OF postcode,building,street,flat_unit ON properties BEGIN
 UPDATE properties SET address_key=(SELECT key FROM exact_address_keys WHERE id=NEW.id) WHERE id=NEW.id;
END;
-- statement
UPDATE properties SET address_key=(SELECT key FROM exact_address_keys WHERE exact_address_keys.id=properties.id);
-- statement
CREATE VIEW founder_candidates AS
SELECT h.contact_id renter_id,o.id offer_id,
CASE WHEN ra.unit_key IS NULL OR la.unit_key IS NULL THEN 'needs_check' ELSE 'possible_match' END flag
FROM renter_homes h JOIN active_contacts r ON r.id=h.contact_id JOIN founder_addresses ra ON ra.id=h.property_id
JOIN founder_addresses la ON ra.postal=la.postal AND ra.building_key=la.building_key AND ra.street_key=la.street_key
JOIN landlord_offers o ON o.property_id=la.id AND o.rank=1 JOIN active_contacts l ON l.id=o.contact_id
WHERE r.id<>l.id AND (ra.unit_key=la.unit_key OR ra.unit_key IS NULL OR la.unit_key IS NULL)
AND (nullif(ra.raw_unit,'') IS NULL OR nullif(la.raw_unit,'') IS NULL OR ra.raw_unit=la.raw_unit)
AND EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=r.id AND (i.route='buy_current' OR (i.route='rent_to_buy' AND i.current_or_other IN ('current','either'))));
-- statement
-- An accepted introduction outlives edits to the two registrations. Its two
-- consent references retain deletion cascades when a person deletes their details.
CREATE TABLE introductions_next (
 id TEXT PRIMARY KEY NOT NULL, match_id TEXT NOT NULL UNIQUE,
 renter_permission INTEGER NOT NULL REFERENCES consent_events ON DELETE CASCADE,
 landlord_permission INTEGER NOT NULL REFERENCES consent_events ON DELETE CASCADE,
 created_at INTEGER NOT NULL, CHECK(renter_permission<>landlord_permission)
);
-- statement
INSERT INTO introductions_next SELECT * FROM introductions;
-- statement
CREATE TABLE outcomes_backup AS SELECT * FROM outcomes;
-- statement
DROP TABLE outcomes;
-- statement
DROP TABLE introductions;
-- statement
ALTER TABLE introductions_next RENAME TO introductions;
-- statement
CREATE TABLE outcomes (
 id TEXT PRIMARY KEY NOT NULL, introduction_id TEXT NOT NULL REFERENCES introductions ON DELETE CASCADE,
 outcome TEXT NOT NULL, stall_reason TEXT CHECK(stall_reason IN ('price','timing','finance','property_suitability','changed_mind','other')),
 recorded_at INTEGER NOT NULL
);
-- statement
INSERT INTO outcomes SELECT * FROM outcomes_backup;
-- statement
DROP TABLE outcomes_backup;
-- statement
CREATE VIEW founder_transactions AS
SELECT m.id,m.status,r.id renter_id,l.id landlord_id,r.first_name renter,l.first_name landlord,
 r.email_normalised renter_email,l.email_normalised landlord_email,
 (SELECT group_concat(route,', ') FROM renter_interests WHERE contact_id=r.id) renter_wishes,
 (SELECT group_concat(route,', ') FROM landlord_offers WHERE property_id=o.property_id AND contact_id=l.id) landlord_wishes,
 p.id property_id,trim(coalesce(p.flat_unit,'')||' '||p.building||' '||p.street||', '||p.postcode) property,
 trim(coalesce(rp.flat_unit,'')||' '||rp.building||' '||rp.street||', '||rp.postcode) renter_address,
 (SELECT e.id FROM consent_events e WHERE e.contact_id=r.id AND e.purpose='introduction' AND e.scope_id=m.id ORDER BY e.id DESC LIMIT 1) renter_event,
 (SELECT e.id FROM consent_events e WHERE e.contact_id=l.id AND e.purpose='introduction' AND e.scope_id=m.id ORDER BY e.id DESC LIMIT 1) landlord_event,
 n.id introduction_id
FROM matches m JOIN founder_candidates f ON f.renter_id=m.renter_id AND f.offer_id=m.offer_id
JOIN active_contacts r ON r.id=m.renter_id JOIN renter_homes h ON h.contact_id=r.id JOIN properties rp ON rp.id=h.property_id
JOIN landlord_offers o ON o.id=m.offer_id JOIN active_contacts l ON l.id=o.contact_id JOIN properties p ON p.id=o.property_id LEFT JOIN introductions n ON n.match_id=m.id
UNION ALL
SELECT n.match_id,'introduced',r.id,l.id,r.first_name,l.first_name,r.email_normalised,l.email_normalised,
 NULL,NULL,NULL,NULL,NULL,n.renter_permission,n.landlord_permission,n.id
FROM introductions n JOIN consent_events a ON a.id=n.renter_permission JOIN active_contacts r ON r.id=a.contact_id
JOIN consent_events b ON b.id=n.landlord_permission JOIN active_contacts l ON l.id=b.contact_id
WHERE NOT EXISTS(SELECT 1 FROM matches m JOIN founder_candidates f ON f.renter_id=m.renter_id AND f.offer_id=m.offer_id WHERE m.id=n.match_id);
-- statement
CREATE TABLE introduction_gate(match_id TEXT PRIMARY KEY);
-- statement
CREATE TRIGGER introductions_disabled BEFORE INSERT ON introductions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM introduction_gate WHERE match_id=NEW.match_id) THEN RAISE(ABORT,'introductions disabled') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM founder_transactions t JOIN consent_events a ON a.id=t.renter_event AND a.granted=1 JOIN consent_events b ON b.id=t.landlord_event AND b.granted=1
 WHERE t.id=NEW.match_id AND t.status='confirmed' AND a.id=NEW.renter_permission AND b.id=NEW.landlord_permission) THEN RAISE(ABORT,'permissions required') END;
END;
-- statement
CREATE TRIGGER dismiss_founder_permissions AFTER UPDATE OF status ON matches
WHEN NEW.status='dismissed' AND OLD.status='confirmed' BEGIN
 INSERT INTO consent_events(contact_id,purpose,granted,wording_version,timestamp,scope_id)
 SELECT DISTINCT contact_id,'introduction',0,'phase6-review-dismissed-v1',unixepoch(),NEW.id
 FROM consent_events WHERE purpose='introduction' AND scope_id=NEW.id AND granted=1;
END;
-- statement
CREATE TRIGGER approach_requires_current_home BEFORE INSERT ON consent_events
WHEN NEW.purpose='approach_landlord' AND NEW.granted=1 AND NOT EXISTS(
 SELECT 1 FROM active_contacts c JOIN renter_interests i ON i.contact_id=c.id
 WHERE c.id=NEW.contact_id AND i.route='buy_current'
) BEGIN
 SELECT RAISE(ABORT,'current home interest required');
END;
