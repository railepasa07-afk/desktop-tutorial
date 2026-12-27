CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender TEXT NOT NULL REFERENCES users(username),
  recipient TEXT NOT NULL REFERENCES users(username),
  request_id TEXT NOT NULL UNIQUE,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0 CHECK(seen IN (0,1)),
  CHECK(sender <> recipient AND (sender = 'sorumlu' OR recipient = 'sorumlu'))
);
--> statement-breakpoint
CREATE INDEX inbox ON messages(recipient,sender,id);
--> statement-breakpoint
CREATE INDEX outbox ON messages(sender,recipient,id);
--> statement-breakpoint
CREATE TABLE alert_reads (
  username TEXT PRIMARY KEY REFERENCES users(username),
  through_id INTEGER NOT NULL DEFAULT 0
);
