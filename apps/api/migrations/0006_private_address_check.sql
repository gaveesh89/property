ALTER TABLE renter_homes ADD COLUMN check_requested INTEGER NOT NULL DEFAULT 0 CHECK(check_requested IN (0,1));
-- statement
DROP VIEW founder_candidates;
-- statement
CREATE VIEW founder_candidates AS
SELECT h.contact_id renter_id,o.id offer_id,
CASE WHEN ra.unit_key IS NULL OR la.unit_key IS NULL THEN 'needs_check' ELSE 'possible_match' END flag
FROM renter_homes h JOIN active_contacts r ON r.id=h.contact_id JOIN founder_addresses ra ON ra.id=h.property_id
JOIN founder_addresses la ON ra.postal=la.postal AND ra.building_key=la.building_key AND ra.street_key=la.street_key
JOIN landlord_offers o ON o.property_id=la.id AND o.rank=1 JOIN active_contacts l ON l.id=o.contact_id
WHERE h.check_requested=1 AND r.id<>l.id AND (ra.unit_key=la.unit_key OR ra.unit_key IS NULL OR la.unit_key IS NULL)
AND (nullif(ra.raw_unit,'') IS NULL OR nullif(la.raw_unit,'') IS NULL OR ra.raw_unit=la.raw_unit)
AND EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=r.id AND (i.route='buy_current' OR (i.route='rent_to_buy' AND i.current_or_other IN ('current','either'))));
-- statement
DELETE FROM matches WHERE id NOT IN (SELECT match_id FROM introductions);
-- statement
CREATE UNIQUE INDEX open_renter_decision_task ON follow_ups(contact_id,purpose) WHERE completed_at IS NULL AND purpose IN ('renter_decision_help','renter_reminder');
