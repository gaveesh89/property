CREATE TABLE purchase_preferences (
 contact_id TEXT PRIMARY KEY REFERENCES contacts ON DELETE CASCADE,
 entry TEXT NOT NULL DEFAULT 'unknown',
 conditions TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(conditions)),
 support TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(support))
);
-- statement
CREATE TABLE opportunity_events (
 id INTEGER PRIMARY KEY,
 contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
 property_id TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('activate','renew','stop')),
 wording TEXT NOT NULL DEFAULT 'ongoing-check-and-alert-v1',
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
-- statement
CREATE INDEX opportunity_by_home ON opportunity_events(contact_id,property_id,id);
-- statement
CREATE TABLE occupancy (
 property_id TEXT PRIMARY KEY REFERENCES properties ON DELETE CASCADE,
 moved_in TEXT
);
-- statement
CREATE VIEW check_status AS
SELECT e.contact_id,e.property_id,e.id revision,e.decision,e.recorded_at confirmed,
 unixepoch(e.recorded_at,'unixepoch','+6 months') check_in,
 unixepoch(e.recorded_at,'unixepoch','+12 months') expires,
 CASE WHEN e.decision='stop' THEN 'stopped'
 WHEN unixepoch(e.recorded_at,'unixepoch','+12 months')<=unixepoch() THEN 'paused'
 ELSE 'active' END state
FROM opportunity_events e JOIN renter_homes h ON h.contact_id=e.contact_id AND h.property_id=e.property_id
JOIN active_contacts c ON c.id=h.contact_id
WHERE e.id=(SELECT max(id) FROM opportunity_events WHERE contact_id=e.contact_id AND property_id=e.property_id);
-- statement
CREATE TRIGGER close_old_checks BEFORE DELETE ON renter_homes BEGIN
 INSERT INTO opportunity_events(contact_id,property_id,decision)
 SELECT contact_id,property_id,'stop' FROM check_status WHERE contact_id=OLD.contact_id AND state<>'stopped';
END;
-- statement
CREATE TRIGGER clear_purchase_answers AFTER DELETE ON renter_interests
WHEN OLD.route='buy_current' AND NOT EXISTS(SELECT 1 FROM renter_signup_claims WHERE contact_id=OLD.contact_id) BEGIN
 DELETE FROM purchase_preferences WHERE contact_id=OLD.contact_id;
END;
-- statement
DROP VIEW founder_candidates;
-- statement
CREATE VIEW founder_candidates AS
SELECT h.contact_id renter_id,o.id offer_id,
CASE WHEN ra.unit_key IS NULL OR la.unit_key IS NULL THEN 'needs_check' ELSE 'possible_match' END flag
FROM renter_homes h JOIN active_contacts r ON r.id=h.contact_id JOIN founder_addresses ra ON ra.id=h.property_id
JOIN founder_addresses la ON ra.postal=la.postal AND ra.building_key=la.building_key AND ra.street_key=la.street_key
JOIN landlord_offers o ON o.property_id=la.id AND o.id=(SELECT opt.id FROM landlord_offers opt WHERE opt.property_id=la.id AND opt.contact_id=o.contact_id
 ORDER BY CASE WHEN opt.id IN (SELECT id FROM current_proposals WHERE route<>'later_purchase' OR json_extract(terms_json,'$.tenant')='current') THEN 0 ELSE 1 END,opt.rank LIMIT 1) JOIN active_contacts l ON l.id=o.contact_id
JOIN check_status cs ON cs.contact_id=h.contact_id AND cs.state='active'
WHERE h.check_requested=1 AND r.id<>l.id AND (ra.unit_key=la.unit_key OR ra.unit_key IS NULL OR la.unit_key IS NULL)
AND (nullif(ra.raw_unit,'') IS NULL OR nullif(la.raw_unit,'') IS NULL OR ra.raw_unit=la.raw_unit)
AND EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=r.id AND (i.route='buy_current' OR (i.route='rent_to_buy' AND i.current_or_other IN ('current','either'))));
