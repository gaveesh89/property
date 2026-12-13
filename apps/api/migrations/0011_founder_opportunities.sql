-- A missing unit only denotes a whole dwelling after human clarification.
CREATE TABLE clarified_homes (
 property_id TEXT PRIMARY KEY REFERENCES properties ON DELETE CASCADE,
 reviewer TEXT NOT NULL,confirmed_at INTEGER NOT NULL
);
-- statement
CREATE TRIGGER reset_clarification AFTER UPDATE OF flat_unit,street,building,postcode ON properties BEGIN
 DELETE FROM clarified_homes WHERE property_id=NEW.id;
END;
-- statement
CREATE VIEW dwelling_keys AS
SELECT a.id,json_array(a.postal,a.building_key,a.street_key,coalesce(a.unit_key,'#whole')) dwelling
FROM founder_addresses a LEFT JOIN clarified_homes h ON h.property_id=a.id
WHERE a.unit_key IS NOT NULL OR (h.property_id IS NOT NULL AND coalesce(a.raw_unit,'')='');
-- statement
CREATE VIEW monitored AS
SELECT s.*,d.dwelling FROM check_status s JOIN renter_homes h USING(contact_id,property_id)
LEFT JOIN dwelling_keys d ON d.id=s.property_id
WHERE s.state='active' AND h.check_requested=1 AND EXISTS(
 SELECT 1 FROM renter_interests i WHERE i.contact_id=s.contact_id AND
 (i.route='buy_current' OR i.current_or_other IN ('current','either')));
-- statement
-- Preserve an opaque cohort identity when a renter moves. No address in the event log.
CREATE TABLE home_events (
 event_id INTEGER PRIMARY KEY REFERENCES opportunity_events ON DELETE CASCADE, home TEXT NOT NULL
);
-- statement
INSERT INTO home_events SELECT e.id,first_value(e.property_id) OVER (PARTITION BY d.dwelling ORDER BY e.id)
FROM opportunity_events e JOIN dwelling_keys d ON d.id=e.property_id;
-- statement
CREATE TRIGGER track_check_home AFTER INSERT ON opportunity_events BEGIN
 INSERT INTO home_events SELECT NEW.id,coalesce((SELECT he.home FROM home_events he
 JOIN opportunity_events e ON e.id=he.event_id JOIN dwelling_keys prior ON prior.id=e.property_id
 WHERE prior.dwelling=d.dwelling LIMIT 1),NEW.property_id)
 FROM dwelling_keys d WHERE d.id=NEW.property_id;
END;
-- statement
CREATE TRIGGER track_clarification AFTER INSERT ON clarified_homes BEGIN
 INSERT OR IGNORE INTO home_events SELECT e.id,coalesce((SELECT he.home FROM home_events he
 JOIN opportunity_events p ON p.id=he.event_id JOIN dwelling_keys prior ON prior.id=p.property_id
 WHERE prior.dwelling=d.dwelling LIMIT 1),NEW.property_id)
 FROM opportunity_events e JOIN dwelling_keys d ON d.id=e.property_id WHERE e.property_id=NEW.property_id;
END;
-- statement
CREATE VIEW monitoring_periods AS
WITH events AS (
 SELECT h.home,e.*,unixepoch(e.recorded_at,'unixepoch','+12 months') expires,
 lead(e.recorded_at) OVER (PARTITION BY e.contact_id,e.property_id ORDER BY e.id) next_event,
 lag(e.decision) OVER (PARTITION BY e.contact_id,h.home ORDER BY e.id) previous,
 lag(unixepoch(e.recorded_at,'unixepoch','+12 months')) OVER (PARTITION BY e.contact_id,h.home ORDER BY e.id) last_expiry
 FROM opportunity_events e JOIN home_events h ON h.event_id=e.id
)
SELECT *,min(expires,coalesce(next_event,expires)) ends FROM events;
-- statement
CREATE TABLE opportunity_notices (
 review_id TEXT PRIMARY KEY REFERENCES case_reviews ON DELETE CASCADE,
 property_id TEXT NOT NULL REFERENCES properties ON DELETE CASCADE,
 dwelling TEXT NOT NULL, reviewer TEXT NOT NULL, delivered INTEGER NOT NULL,
 programme_start TEXT, opened INTEGER, response TEXT,responded INTEGER,revoked INTEGER,answered INTEGER,
 CHECK(response IS NULL OR response IN ('discuss','timing','decline','question'))
);
-- statement
CREATE VIEW review_context AS
SELECT t.*,m.property_id renter_home,m.dwelling,
 CASE WHEN m.dwelling=k.dwelling THEN 1 ELSE 0 END exact_home,
 i.timing purchase_window,o.moved_in,
 CASE WHEN length(o.moved_in)=7 AND o.moved_in LIKE '____-__' THEN
 (strftime('%Y','now')-substr(o.moved_in,1,4))*12+strftime('%m','now')-substr(o.moved_in,6,2) END occupied_months
FROM case_state t LEFT JOIN monitored m ON m.contact_id=t.renter_id
LEFT JOIN dwelling_keys k ON k.id=t.property_id
LEFT JOIN occupancy o ON o.property_id=m.property_id
LEFT JOIN renter_interests i ON i.contact_id=t.renter_id AND i.route=CASE WHEN EXISTS(
 SELECT 1 FROM renter_interests p WHERE p.contact_id=t.renter_id AND p.route='buy_current') THEN 'buy_current' ELSE 'rent_to_buy' END;
-- statement
CREATE VIEW live_notices AS
SELECT t.*,n.delivered,n.programme_start,n.opened,n.response,n.responded,n.answered FROM review_context t JOIN opportunity_notices n ON n.review_id=t.review_id
 AND n.property_id=t.renter_home AND n.dwelling=t.dwelling
WHERE t.exact_home=1 AND t.compatible=1 AND t.introduction_id IS NULL AND n.revoked IS NULL
AND (t.route<>'later_purchase' OR json_extract(t.terms,'$.months')<=CASE WHEN json_extract(t.terms,'$.prior')='yes' THEN t.occupied_months
 ELSE (strftime('%Y','now')-strftime('%Y',n.programme_start))*12+strftime('%m','now')-strftime('%m',n.programme_start)-(strftime('%d','now')<strftime('%d',n.programme_start)) END);
-- statement
CREATE TRIGGER revoke_on_stop AFTER INSERT ON opportunity_events WHEN NEW.decision='stop' BEGIN
 UPDATE opportunity_notices SET revoked=unixepoch() WHERE property_id=NEW.property_id AND revoked IS NULL;
END;
-- statement
CREATE TRIGGER revoke_on_occupancy_edit AFTER UPDATE OF moved_in ON occupancy WHEN OLD.moved_in IS NOT NEW.moved_in BEGIN
 UPDATE opportunity_notices SET revoked=unixepoch() WHERE property_id=NEW.property_id AND revoked IS NULL AND review_id IN
 (SELECT r.id FROM case_reviews r JOIN matches m ON m.id=r.match_id JOIN landlord_offers o ON o.id=m.offer_id WHERE o.route='later_purchase');
END;
-- statement
CREATE TABLE comparison_sessions (
 token TEXT PRIMARY KEY, expires INTEGER NOT NULL,completed INTEGER NOT NULL DEFAULT 0,
 full INTEGER NOT NULL DEFAULT 0,lower5 INTEGER NOT NULL DEFAULT 0,lower10 INTEGER NOT NULL DEFAULT 0
);
-- statement
CREATE TABLE comparison_counts (event TEXT PRIMARY KEY,total INTEGER NOT NULL);
-- statement
CREATE TABLE comparison_pending (
 proof_hash TEXT PRIMARY KEY,expires INTEGER NOT NULL,session_key TEXT NOT NULL
);
-- statement
CREATE INDEX comparison_expiry ON comparison_sessions(expires);
-- statement
CREATE TRIGGER count_comparison_start AFTER INSERT ON comparison_sessions BEGIN
 INSERT INTO comparison_counts VALUES('starts',1) ON CONFLICT(event) DO UPDATE SET total=total+1;
END;
-- statement
CREATE TRIGGER count_comparison_actions AFTER UPDATE ON comparison_sessions BEGIN
 INSERT INTO comparison_counts VALUES('completed',NEW.completed-OLD.completed),('full',NEW.full-OLD.full),('lower5',NEW.lower5-OLD.lower5),('lower10',NEW.lower10-OLD.lower10)
 ON CONFLICT(event) DO UPDATE SET total=total+excluded.total;
END;
-- statement
CREATE TABLE comparison_conversions (session_key TEXT PRIMARY KEY,expires INTEGER NOT NULL);
-- statement
CREATE TRIGGER count_conversion AFTER INSERT ON comparison_conversions BEGIN
 INSERT INTO comparison_counts VALUES('verified',1) ON CONFLICT(event) DO UPDATE SET total=total+1;
END;

-- statement
CREATE TRIGGER timing_needs_review AFTER UPDATE OF timing ON renter_interests
WHEN OLD.route IN ('buy_current','rent_to_buy') AND OLD.timing IS NOT NEW.timing BEGIN
 UPDATE opportunity_notices SET revoked=unixepoch() WHERE revoked IS NULL AND property_id IN
 (SELECT property_id FROM renter_homes WHERE contact_id=OLD.contact_id);
END;
