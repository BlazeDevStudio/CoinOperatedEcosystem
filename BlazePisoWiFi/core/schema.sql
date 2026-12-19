PRAGMA journal_mode=DELETE;
PRAGMA synchronous=FULL;
BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS slot(id TEXT PRIMARY KEY, mode TEXT NOT NULL, target TEXT, owner TEXT, ip TEXT, until_at INTEGER, seconds INTEGER, cents INTEGER);
CREATE TABLE IF NOT EXISTS rate(id INTEGER PRIMARY KEY CHECK(id=1), seconds INTEGER CHECK(seconds BETWEEN 1 AND 86400), cents INTEGER CHECK(cents BETWEEN 1 AND 100000));
INSERT OR IGNORE INTO rate VALUES(1,600,100);
CREATE TABLE IF NOT EXISTS session(owner TEXT PRIMARY KEY, ip TEXT NOT NULL, until_at INTEGER NOT NULL, paused INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS receipt(seq INTEGER PRIMARY KEY, slot TEXT NOT NULL, nonce TEXT NOT NULL, target TEXT NOT NULL, pulses INTEGER NOT NULL CHECK(pulses BETWEEN 1 AND 20), owner TEXT NOT NULL, ip TEXT NOT NULL, seconds INTEGER NOT NULL, cents INTEGER NOT NULL, stamp INTEGER NOT NULL, UNIQUE(slot,nonce));
CREATE TABLE IF NOT EXISTS coin_window(target TEXT PRIMARY KEY, slot TEXT NOT NULL, mode TEXT NOT NULL, owner TEXT NOT NULL, ip TEXT NOT NULL, seconds INTEGER NOT NULL, cents INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS one_receipt_per_window ON receipt(slot,target);
CREATE TRIGGER IF NOT EXISTS save_window AFTER UPDATE OF target ON slot WHEN NEW.target IS NOT NULL BEGIN
 INSERT INTO coin_window VALUES(NEW.target,NEW.id,NEW.mode,NEW.owner,NEW.ip,NEW.seconds,NEW.cents);
END;
CREATE TRIGGER IF NOT EXISTS settle_window AFTER INSERT ON receipt BEGIN
 DELETE FROM coin_window WHERE target=NEW.target AND slot=NEW.slot;
END;
CREATE TRIGGER IF NOT EXISTS grant_time AFTER INSERT ON receipt BEGIN
 INSERT INTO session(owner,ip,until_at,paused) VALUES(NEW.owner,NEW.ip,NEW.stamp+NEW.seconds,0)
 ON CONFLICT(owner) DO UPDATE SET ip=excluded.ip,until_at=max(session.until_at,NEW.stamp)+session.paused+NEW.seconds,paused=0;
 UPDATE slot SET target=NULL,owner=NULL,ip=NULL,until_at=0 WHERE id=NEW.slot AND target=NEW.target;
END;
CREATE TABLE IF NOT EXISTS voucher(code TEXT PRIMARY KEY, seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 2592000), used TEXT);
COMMIT;
