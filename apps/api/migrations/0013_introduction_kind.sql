ALTER TABLE introductions ADD COLUMN kind TEXT NOT NULL DEFAULT 'simulation' CHECK (kind IN ('simulation', 'live'));
-- statement
CREATE TRIGGER introductions_live_locked BEFORE INSERT ON introductions
WHEN NEW.kind = 'live' BEGIN
 SELECT RAISE(ABORT, 'live introductions unavailable');
END;
-- statement
CREATE TRIGGER introductions_kind_fixed BEFORE UPDATE OF kind ON introductions
WHEN NEW.kind IS NOT OLD.kind BEGIN
 SELECT RAISE(ABORT, 'introduction kind is fixed');
END;
