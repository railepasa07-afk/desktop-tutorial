CREATE TABLE users (
  username TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('personel','sorumlu'))
);
--> statement-breakpoint
CREATE TABLE locations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE access (
  username TEXT NOT NULL REFERENCES users(username),
  location INTEGER NOT NULL REFERENCES locations(id),
  PRIMARY KEY (username, location)
);
--> statement-breakpoint
CREATE TABLE products (
  sku TEXT PRIMARY KEY,
  barcode TEXT NOT NULL UNIQUE CHECK(length(barcode)=13),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  icon TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE inventory (
  sku TEXT NOT NULL REFERENCES products(sku),
  location INTEGER NOT NULL REFERENCES locations(id),
  bin TEXT NOT NULL,
  opening INTEGER NOT NULL CHECK(opening BETWEEN 0 AND 9999),
  minimum INTEGER NOT NULL CHECK(minimum>=0),
  PRIMARY KEY(sku,location)
);
--> statement-breakpoint
CREATE TABLE movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL REFERENCES users(username),
  sku TEXT NOT NULL,
  location INTEGER NOT NULL,
  destination INTEGER,
  kind TEXT NOT NULL CHECK(kind IN ('in','out','move','count')),
  amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 0 AND 9999),
  was INTEGER NOT NULL CHECK(was BETWEEN 0 AND 9999),
  delta INTEGER NOT NULL CHECK(was+delta BETWEEN 0 AND 9999),
  target_was INTEGER,
  note TEXT NOT NULL,
  created INTEGER NOT NULL,
  FOREIGN KEY (sku,location) REFERENCES inventory(sku,location),
  FOREIGN KEY (sku,destination) REFERENCES inventory(sku,location),
  CHECK(kind='count' OR amount>0),
  CHECK((kind='move' AND destination IS NOT NULL AND location<>destination
    AND target_was IS NOT NULL AND target_was+amount<=9999)
    OR (kind<>'move' AND destination IS NULL AND target_was IS NULL)),
  CHECK(delta=CASE kind WHEN 'count' THEN amount-was WHEN 'in' THEN amount ELSE -amount END)
);
--> statement-breakpoint
CREATE INDEX product_log ON movements(sku,location,destination);
--> statement-breakpoint
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  username TEXT NOT NULL REFERENCES users(username),
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE attempts (
  client TEXT PRIMARY KEY,
  failed INTEGER NOT NULL,
  until_ms INTEGER NOT NULL
);
