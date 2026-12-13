ALTER TABLE renter_interests ADD COLUMN search_details TEXT CHECK(search_details IS NULL OR (route IN ('rent_to_buy','new_build') AND json_valid(search_details)));
-- statement
CREATE TABLE search_update_events (
 id INTEGER PRIMARY KEY,
 contact_id TEXT NOT NULL REFERENCES contacts ON DELETE CASCADE,
 route TEXT NOT NULL,
 granted INTEGER NOT NULL CHECK(granted IN (0,1)),
 wording TEXT NOT NULL DEFAULT 'relevant-search-updates-v1',
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
-- statement
CREATE TRIGGER search_updates_saved AFTER INSERT ON renter_interests
WHEN NEW.search_details IS NOT NULL BEGIN
 INSERT INTO search_update_events(contact_id,route,granted)
 VALUES(NEW.contact_id,NEW.route,json_extract(NEW.search_details,'$.updates'));
END;
-- statement
CREATE TRIGGER search_updates_changed AFTER UPDATE OF search_details ON renter_interests
WHEN json_extract(OLD.search_details,'$.updates') IS NOT json_extract(NEW.search_details,'$.updates') BEGIN
 INSERT INTO search_update_events(contact_id,route,granted)
 VALUES(NEW.contact_id,NEW.route,coalesce(json_extract(NEW.search_details,'$.updates'),0));
END;
-- statement
CREATE TRIGGER search_updates_removed AFTER DELETE ON renter_interests
WHEN json_extract(OLD.search_details,'$.updates')=1 AND EXISTS(SELECT 1 FROM contacts WHERE id=OLD.contact_id) BEGIN
 INSERT INTO search_update_events(contact_id,route,granted) VALUES(OLD.contact_id,OLD.route,0);
END;
-- statement
CREATE TRIGGER search_updates_withdrawn AFTER UPDATE OF status ON contacts
WHEN NEW.status='withdrawn' AND OLD.status='active' BEGIN
 UPDATE renter_interests SET search_details=json_set(search_details,'$.updates',json('false'))
 WHERE contact_id=NEW.id AND json_extract(search_details,'$.updates')=1;
END;
