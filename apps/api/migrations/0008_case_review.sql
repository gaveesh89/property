CREATE VIEW current_proposals AS
SELECT o.*,v.version FROM landlord_offers o JOIN properties p ON p.id=o.property_id
JOIN proposal_versions v ON v.offer_id=o.id AND v.version=(SELECT max(version) FROM proposal_versions WHERE offer_id=o.id)
WHERE o.terms_json=v.terms_json AND o.terms_status='usable'
AND (o.route='later_purchase' AND (json_extract(o.terms_json,'$.tenant')='future' OR p.occupancy='tenanted')
 OR p.occupancy='tenanted' AND (o.route='sell' AND json_extract(o.terms_json,'$.sitting')='yes'
 OR o.route='sell_to_tenant' AND (json_extract(o.terms_json,'$.concession.stance')='intended_price'
 OR json_extract(o.terms_json,'$.concession.until')>=date('now'))));
-- statement
CREATE TABLE case_reviews (
 id TEXT PRIMARY KEY, match_id TEXT NOT NULL REFERENCES matches ON DELETE CASCADE,
 version INTEGER NOT NULL, checks TEXT NOT NULL CHECK(json_valid(checks)), reviewer TEXT NOT NULL, reviewed_at INTEGER NOT NULL,disposition TEXT NOT NULL,blocker TEXT
);
-- statement
CREATE INDEX reviews_by_match ON case_reviews(match_id,reviewed_at);
-- statement
CREATE TABLE case_permissions (
 event_id INTEGER PRIMARY KEY REFERENCES consent_events ON DELETE CASCADE,
 review_id TEXT NOT NULL REFERENCES case_reviews ON DELETE CASCADE,
 counterparty TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
 property_id TEXT NOT NULL REFERENCES properties ON DELETE CASCADE,
 purpose TEXT NOT NULL, fields TEXT NOT NULL
);
-- statement
CREATE VIEW case_state AS
SELECT t.*,o.id offer_id,o.route,o.terms_json terms,coalesce(v.version,0) version,
 q.id review_id,q.disposition,q.blocker,q.checks,q.reviewed_at,q.reviewer,
 CASE WHEN t.status='confirmed' AND q.disposition='open' AND v.id IS NOT NULL AND (v.route<>'later_purchase' OR json_extract(v.terms_json,'$.tenant')='current') AND q.version=v.version AND
 json_extract(q.checks,'$.authority')='confirmed' AND json_extract(q.checks,'$.buyer')='confirmed' AND
 json_extract(q.checks,'$.route')='confirmed' AND json_extract(q.checks,'$.price')='confirmed' AND
 json_extract(q.checks,'$.action')='confirmed' AND json_extract(q.checks,'$.timing')='confirmed' THEN 1 ELSE 0 END compatible,
 CASE WHEN a.review_id=q.id AND e.granted=1 AND q.version=v.version THEN 1 ELSE 0 END renter_permission,
 CASE WHEN b.review_id=q.id AND f.granted=1 AND q.version=v.version THEN 1 ELSE 0 END landlord_permission
FROM founder_transactions t LEFT JOIN matches m ON m.id=t.id LEFT JOIN landlord_offers o ON o.id=m.offer_id
LEFT JOIN current_proposals v ON v.id=o.id
LEFT JOIN case_reviews q ON q.rowid=(SELECT max(rowid) FROM case_reviews WHERE match_id=m.id)
LEFT JOIN consent_events e ON e.id=t.renter_event LEFT JOIN case_permissions a ON a.event_id=e.id
LEFT JOIN consent_events f ON f.id=t.landlord_event LEFT JOIN case_permissions b ON b.event_id=f.id;
-- statement
CREATE TRIGGER scope_case_permission AFTER INSERT ON consent_events
WHEN NEW.wording_version LIKE 'pilot-review/%' BEGIN
 INSERT INTO case_permissions SELECT NEW.id,q.id,
 CASE WHEN NEW.contact_id=t.renter_id THEN t.landlord_id ELSE t.renter_id END,t.property_id,
 'Discuss the saved purchase proposal','First name and verified email'
 FROM case_reviews q JOIN case_state t ON t.review_id=q.id
 WHERE q.id=substr(NEW.wording_version,14) AND t.id=NEW.scope_id;
END;
-- statement
CREATE TABLE decision_usage (
 contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
 subject TEXT NOT NULL, property_id TEXT REFERENCES properties ON DELETE CASCADE,
 event TEXT NOT NULL, PRIMARY KEY(contact_id,subject,event)
);
-- statement
CREATE TABLE first_usable_path (
 property_id TEXT PRIMARY KEY REFERENCES properties ON DELETE CASCADE, path TEXT NOT NULL
);
-- statement
INSERT INTO first_usable_path SELECT DISTINCT property_id,'unknown' FROM landlord_offers WHERE terms_status='usable';
-- statement
CREATE TRIGGER first_usable_record AFTER UPDATE OF terms_json,terms_status ON landlord_offers
WHEN NEW.terms_status='usable' AND NEW.terms_json IS NOT NULL AND coalesce(json_extract(NEW.terms_json,'$.concession.until'),date('now'))>=date('now') BEGIN
 INSERT OR IGNORE INTO first_usable_path SELECT NEW.property_id,CASE
 WHEN EXISTS(SELECT 1 FROM decision_usage WHERE property_id=NEW.property_id AND event='compare') THEN 'compare'
 WHEN EXISTS(SELECT 1 FROM decision_usage WHERE property_id=NEW.property_id AND event='direct') THEN 'direct' ELSE 'unknown' END;
END;
-- statement
CREATE TABLE registration_sources (
 contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE, role TEXT NOT NULL,source TEXT NOT NULL,
 PRIMARY KEY(contact_id,role)
);
-- statement
CREATE TABLE finance_reviews (
 id INTEGER PRIMARY KEY, match_id TEXT NOT NULL, reviewer TEXT NOT NULL, finding TEXT NOT NULL, recorded_at INTEGER NOT NULL
);
-- statement
CREATE TRIGGER remove_finance_on_match_delete AFTER DELETE ON matches BEGIN
 DELETE FROM finance_reviews WHERE match_id=OLD.id AND NOT EXISTS(SELECT 1 FROM introductions WHERE match_id=OLD.id);
END;
-- statement
CREATE TRIGGER remove_finance_on_intro_delete AFTER DELETE ON introductions BEGIN
 DELETE FROM finance_reviews WHERE match_id=OLD.match_id;
END;
-- statement
CREATE VIEW pilot_usage AS SELECT d.* FROM decision_usage d JOIN active_contacts c ON c.id=d.contact_id
WHERE (d.property_id IS NULL AND EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=c.id AND i.route='buy_current'))
OR EXISTS(SELECT 1 FROM landlord_offers o WHERE o.property_id=d.property_id AND o.contact_id=c.id);
-- statement
CREATE TABLE completed_research (
 introduction_id TEXT NOT NULL REFERENCES introductions ON DELETE CASCADE,
 contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE, role TEXT NOT NULL,
 figures TEXT NOT NULL CHECK(json_valid(figures)), agreed_at INTEGER NOT NULL,
 PRIMARY KEY(introduction_id,contact_id)
);
-- statement
DROP TRIGGER count_removed_contact;
-- statement
CREATE TRIGGER count_removed_contact BEFORE DELETE ON contacts BEGIN
 INSERT INTO deletion_counts VALUES(1,1) ON CONFLICT(id) DO UPDATE SET total=total+1;
 INSERT INTO anonymous_consent SELECT purpose,CASE WHEN wording_version LIKE 'pilot-review/%' THEN 'pilot-review' ELSE wording_version END AS wording,granted,count(*)
 FROM consent_events WHERE contact_id=OLD.id GROUP BY purpose,wording,granted
 ON CONFLICT(purpose,wording_version,granted) DO UPDATE SET total=total+excluded.total;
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
WHERE h.check_requested=1 AND r.id<>l.id AND (ra.unit_key=la.unit_key OR ra.unit_key IS NULL OR la.unit_key IS NULL)
AND (nullif(ra.raw_unit,'') IS NULL OR nullif(la.raw_unit,'') IS NULL OR ra.raw_unit=la.raw_unit)
AND EXISTS(SELECT 1 FROM renter_interests i WHERE i.contact_id=r.id AND (i.route='buy_current' OR (i.route='rent_to_buy' AND i.current_or_other IN ('current','either'))));
-- statement
CREATE TRIGGER require_current_case_permissions BEFORE INSERT ON introductions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM case_state WHERE id=NEW.match_id AND compatible=1 AND renter_permission=1 AND landlord_permission=1
 AND renter_event=NEW.renter_permission AND landlord_event=NEW.landlord_permission) THEN RAISE(ABORT,'current proposal permissions required') END;
END;
-- statement
UPDATE landlord_offers SET terms_status='usable' WHERE route='later_purchase' AND terms_status='partial'
 AND json_extract(terms_json,'$.price') IN ('valuation_at_time','agreed_now')
 AND json_type(terms_json,'$.months')='integer' AND json_type(terms_json,'$.decisionMonths')='integer'
 AND json_extract(terms_json,'$.sale') IS NOT NULL AND json_extract(terms_json,'$.prior') IS NOT NULL AND json_extract(terms_json,'$.after') IS NOT NULL;
