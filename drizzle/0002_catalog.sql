ALTER TABLE products ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1));
--> statement-breakpoint
ALTER TABLE products ADD COLUMN create_key TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX product_request ON products(create_key);
