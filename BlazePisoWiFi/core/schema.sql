PRAGMA journal_mode=DELETE;
PRAGMA synchronous=FULL;
BEGIN IMMEDIATE;
CREATE TABLE IF NOT EXISTS session_transfer(seq INTEGER PRIMARY KEY,source TEXT NOT NULL,destination TEXT NOT NULL,stamp INTEGER NOT NULL,seconds INTEGER NOT NULL,actor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS domain_rule(domain TEXT PRIMARY KEY,mode TEXT NOT NULL CHECK(mode IN ('allow','block')),enabled INTEGER NOT NULL CHECK(enabled IN (0,1)));
CREATE TABLE IF NOT EXISTS domain_address(domain TEXT NOT NULL,address TEXT NOT NULL,stamp INTEGER NOT NULL,PRIMARY KEY(domain,address));
CREATE TABLE IF NOT EXISTS admin_audit(seq INTEGER PRIMARY KEY,stamp INTEGER NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bonus_validity(revision INTEGER NOT NULL,threshold INTEGER NOT NULL,seconds INTEGER NOT NULL CHECK(seconds BETWEEN 0 AND 31536000),PRIMARY KEY(revision,threshold));
CREATE TABLE IF NOT EXISTS rate_terms(scope TEXT PRIMARY KEY,validity INTEGER NOT NULL CHECK(validity BETWEEN 0 AND 31536000),quota INTEGER NOT NULL CHECK(quota BETWEEN 0 AND 1073741824));
CREATE TABLE IF NOT EXISTS voucher_plan_terms(name TEXT PRIMARY KEY,validity INTEGER NOT NULL CHECK(validity BETWEEN 0 AND 31536000),quota INTEGER NOT NULL CHECK(quota BETWEEN 0 AND 1099511627776));
CREATE TABLE IF NOT EXISTS voucher_terms(code TEXT PRIMARY KEY,validity INTEGER NOT NULL,quota INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS purchase_terms(purchase TEXT PRIMARY KEY,validity INTEGER NOT NULL,quota INTEGER NOT NULL,started INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS window_terms(target TEXT PRIMARY KEY,validity INTEGER NOT NULL,quota INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS access_grant(id TEXT PRIMARY KEY,owner TEXT NOT NULL,stamp INTEGER NOT NULL,valid_until INTEGER NOT NULL,quota INTEGER NOT NULL);
DROP TRIGGER IF EXISTS grant_access_terms;
CREATE TRIGGER grant_access_terms AFTER INSERT ON access_grant BEGIN
 INSERT INTO session_policy(owner,valid_until,quota_bytes) VALUES(NEW.owner,NEW.valid_until,NEW.quota)
 ON CONFLICT(owner) DO UPDATE SET
 valid_until=CASE WHEN NEW.valid_until=0 THEN session_policy.valid_until ELSE max(session_policy.valid_until,NEW.valid_until) END,
 quota_bytes=CASE WHEN NEW.quota=0 THEN session_policy.quota_bytes ELSE max(session_policy.quota_bytes,session_policy.used_bytes)+NEW.quota END;
END;
CREATE TABLE IF NOT EXISTS session_policy(owner TEXT PRIMARY KEY,valid_until INTEGER NOT NULL DEFAULT 0,quota_bytes INTEGER NOT NULL DEFAULT 0,used_bytes INTEGER NOT NULL DEFAULT 0,upload_kib INTEGER NOT NULL DEFAULT 0,download_kib INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS session_policy_log(seq INTEGER PRIMARY KEY,owner TEXT NOT NULL,action TEXT NOT NULL,actor TEXT NOT NULL,stamp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS system_action(seq INTEGER PRIMARY KEY,action TEXT NOT NULL,actor TEXT NOT NULL,stamp INTEGER NOT NULL,state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bonus_config(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL);
INSERT OR IGNORE INTO bonus_config VALUES(1,0);
CREATE TABLE IF NOT EXISTS bonus_rule(revision INTEGER NOT NULL,threshold INTEGER NOT NULL CHECK(threshold BETWEEN 1 AND 10000000),seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 2592000),PRIMARY KEY(revision,threshold));
CREATE TABLE IF NOT EXISTS purchase_bonus(purchase TEXT PRIMARY KEY,revision INTEGER NOT NULL,awarded INTEGER NOT NULL DEFAULT 0);
DROP VIEW IF EXISTS bonus_earned;
CREATE VIEW bonus_earned AS SELECT p.purchase,p.awarded,coalesce(max(b.seconds),0) AS earned
 FROM purchase_bonus p LEFT JOIN bonus_rule b ON b.revision=p.revision AND b.threshold <=
 (SELECT coalesce(sum(r.cents),0) FROM collection_ticket t JOIN receipt r ON r.target=t.target WHERE t.purchase=p.purchase)
 GROUP BY p.purchase;
CREATE TABLE IF NOT EXISTS slot_rate(slot TEXT PRIMARY KEY,seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 86400),cents INTEGER NOT NULL CHECK(cents BETWEEN 1 AND 100000));
CREATE TABLE IF NOT EXISTS customer_label(owner TEXT PRIMARY KEY,label TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS controller_label(slot TEXT PRIMARY KEY,label TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS voucher_policy(code TEXT PRIMARY KEY,expires INTEGER NOT NULL DEFAULT 0,face_cents INTEGER NOT NULL DEFAULT 0,revoked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS voucher_plan(name TEXT PRIMARY KEY,seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 2592000),days INTEGER NOT NULL CHECK(days BETWEEN 0 AND 3650),cents INTEGER NOT NULL CHECK(cents BETWEEN 0 AND 10000000));
CREATE TABLE IF NOT EXISTS coin_policy(id INTEGER PRIMARY KEY CHECK(id=1),idle_seconds INTEGER NOT NULL CHECK(idle_seconds BETWEEN 30 AND 600));
INSERT OR IGNORE INTO coin_policy VALUES(1,60);
CREATE TABLE IF NOT EXISTS coin_activity(target TEXT PRIMARY KEY,nonce TEXT NOT NULL,pulses INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS collection_end(purchase TEXT PRIMARY KEY,slot TEXT NOT NULL,stamp INTEGER NOT NULL,reason TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS operator_adjustment(seq INTEGER PRIMARY KEY,owner TEXT NOT NULL,seconds INTEGER NOT NULL,actor TEXT NOT NULL,stamp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS voucher_issue(code TEXT PRIMARY KEY,stamp INTEGER NOT NULL,batch TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS slot(id TEXT PRIMARY KEY, mode TEXT NOT NULL, target TEXT, owner TEXT, ip TEXT, until_at INTEGER, seconds INTEGER, cents INTEGER);
CREATE TABLE IF NOT EXISTS rate(id INTEGER PRIMARY KEY CHECK(id=1), seconds INTEGER CHECK(seconds BETWEEN 1 AND 86400), cents INTEGER CHECK(cents BETWEEN 1 AND 100000));
INSERT OR IGNORE INTO rate VALUES(1,600,100);
CREATE TABLE IF NOT EXISTS session(owner TEXT PRIMARY KEY, ip TEXT NOT NULL, until_at INTEGER NOT NULL, paused INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS receipt(seq INTEGER PRIMARY KEY, slot TEXT NOT NULL, nonce TEXT NOT NULL, target TEXT NOT NULL, pulses INTEGER NOT NULL CHECK(pulses BETWEEN 1 AND 255), owner TEXT NOT NULL, ip TEXT NOT NULL, seconds INTEGER NOT NULL, cents INTEGER NOT NULL, stamp INTEGER NOT NULL, UNIQUE(slot,nonce));
CREATE TABLE IF NOT EXISTS coin_window(target TEXT PRIMARY KEY, slot TEXT NOT NULL, mode TEXT NOT NULL, owner TEXT NOT NULL, ip TEXT NOT NULL, seconds INTEGER NOT NULL, cents INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS receipt_time ON receipt(stamp);
CREATE INDEX IF NOT EXISTS receipt_target ON receipt(target);
CREATE UNIQUE INDEX IF NOT EXISTS one_receipt_per_window ON receipt(slot,target);
CREATE TABLE IF NOT EXISTS collection(slot TEXT PRIMARY KEY, id TEXT UNIQUE NOT NULL, owner TEXT NOT NULL, ip TEXT NOT NULL, closed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS collection_ticket(target TEXT PRIMARY KEY,purchase TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS collection_receipts ON collection_ticket(purchase);
DROP TRIGGER IF EXISTS save_window;
CREATE TRIGGER save_window AFTER UPDATE OF target ON slot WHEN NEW.target IS NOT NULL BEGIN
 INSERT INTO coin_window VALUES(NEW.target,NEW.id,NEW.mode,NEW.owner,NEW.ip,NEW.seconds,NEW.cents);
 INSERT INTO collection_ticket SELECT NEW.target,id FROM collection WHERE slot=NEW.id AND owner=NEW.owner AND ip=NEW.ip AND closed=0;
 INSERT INTO window_terms SELECT NEW.target,
 coalesce((SELECT p.validity FROM purchase_terms p JOIN collection c ON c.id=p.purchase WHERE c.slot=NEW.id AND c.closed=0),(SELECT validity FROM rate_terms WHERE scope=NEW.id),(SELECT validity FROM rate_terms WHERE scope='default'),0),
 coalesce((SELECT p.quota FROM purchase_terms p JOIN collection c ON c.id=p.purchase WHERE c.slot=NEW.id AND c.closed=0),(SELECT quota FROM rate_terms WHERE scope=NEW.id),(SELECT quota FROM rate_terms WHERE scope='default'),0);
END;
DROP TRIGGER IF EXISTS settle_window;
CREATE TRIGGER settle_window AFTER INSERT ON receipt BEGIN
 DELETE FROM coin_window WHERE target=NEW.target AND slot=NEW.slot;
 DELETE FROM coin_activity WHERE target=NEW.target;
END;
DROP TRIGGER IF EXISTS grant_time;
CREATE TRIGGER grant_time AFTER INSERT ON receipt BEGIN
 INSERT INTO session(owner,ip,until_at,paused) VALUES(NEW.owner,NEW.ip,NEW.stamp+NEW.seconds,0)
 ON CONFLICT(owner) DO UPDATE SET ip=excluded.ip,until_at=max(session.until_at,NEW.stamp)+session.paused+NEW.seconds,paused=0;
 UPDATE session SET until_at=until_at+coalesce((SELECT max(0,earned-awarded) FROM bonus_earned WHERE purchase=(SELECT purchase FROM collection_ticket WHERE target=NEW.target)),0) WHERE owner=NEW.owner;
 UPDATE purchase_bonus SET awarded=max(awarded,(SELECT earned FROM bonus_earned WHERE purchase=purchase_bonus.purchase)) WHERE purchase=(SELECT purchase FROM collection_ticket WHERE target=NEW.target);
 UPDATE purchase_terms SET started=NEW.stamp WHERE started=0 AND purchase=(SELECT purchase FROM collection_ticket WHERE target=NEW.target);
 INSERT INTO access_grant SELECT 'coin:'||NEW.slot||':'||NEW.nonce,NEW.owner,NEW.stamp,
 CASE WHEN w.validity=0 THEN 0 ELSE coalesce(p.started,NEW.stamp)+w.validity END,w.quota*NEW.pulses
 FROM window_terms w LEFT JOIN collection_ticket t ON t.target=w.target LEFT JOIN purchase_terms p ON p.purchase=t.purchase
 WHERE w.target=NEW.target AND (w.validity>0 OR w.quota>0);
 INSERT INTO access_grant
 SELECT 'bonus:'||NEW.slot||':'||NEW.nonce,NEW.owner,NEW.stamp,p.started+max(v.seconds),0
 FROM purchase_terms p JOIN purchase_bonus b ON b.purchase=p.purchase
 JOIN bonus_validity v ON v.revision=b.revision
 WHERE p.purchase=(SELECT purchase FROM collection_ticket WHERE target=NEW.target)
 AND v.threshold<=(SELECT sum(r.cents) FROM receipt r JOIN collection_ticket t ON t.target=r.target WHERE t.purchase=p.purchase)
 GROUP BY p.purchase HAVING max(v.seconds)>0;
 UPDATE slot SET target=lower(hex(randomblob(16))),until_at=unixepoch()+(SELECT idle_seconds FROM coin_policy WHERE id=1)
 WHERE id=NEW.slot AND target=NEW.target AND until_at>=unixepoch()-8
 AND EXISTS(SELECT 1 FROM collection c JOIN collection_ticket t ON t.purchase=c.id
 WHERE c.slot=NEW.slot AND c.closed=0 AND t.target=NEW.target);
 UPDATE slot SET target=NULL,owner=NULL,ip=NULL,until_at=0 WHERE id=NEW.slot AND target=NEW.target;
END;
CREATE TABLE IF NOT EXISTS voucher(code TEXT PRIMARY KEY, seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 2592000), used TEXT);
CREATE TABLE IF NOT EXISTS mac_policy(mac TEXT PRIMARY KEY,action TEXT NOT NULL CHECK(action IN ('allow','block')),actor TEXT NOT NULL,stamp INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS schedule_run(id TEXT NOT NULL,day TEXT NOT NULL,kind TEXT NOT NULL,argument TEXT NOT NULL,stamp INTEGER NOT NULL,state TEXT NOT NULL,affected INTEGER NOT NULL DEFAULT 0,actor TEXT NOT NULL,PRIMARY KEY(id,day));
CREATE TABLE IF NOT EXISTS schedule(id TEXT PRIMARY KEY,kind TEXT NOT NULL,minute TEXT NOT NULL,argument TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,actor TEXT NOT NULL,stamp INTEGER NOT NULL);
DROP TRIGGER IF EXISTS voucher_access_terms;
CREATE TRIGGER voucher_access_terms AFTER UPDATE OF used ON voucher WHEN OLD.used IS NULL AND NEW.used IS NOT NULL BEGIN
 INSERT INTO access_grant SELECT 'voucher:'||NEW.code,NEW.used,unixepoch(),CASE WHEN validity=0 THEN 0 ELSE unixepoch()+validity END,quota FROM voucher_terms WHERE code=NEW.code AND (validity>0 OR quota>0);
END;
COMMIT;
