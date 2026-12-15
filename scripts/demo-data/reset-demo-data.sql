-- Removes integration-test records from the Offpeak database and gives each seeded
-- demo restaurant a fresh 30-day offer. Run preview-test-data.sql first.
-- Safe to run more than once: deletes only match test records, and a demo restaurant
-- gets a new offer only when it has no active offer that is still open.
-- What counts as test data (both files use the same rules):
--   Test restaurant owners: restaurant accounts whose login email ends in @example.com.
--     The integration tests register every restaurant with an @example.com email.
--   Test diners: diner accounts named like the integration tests name them,
--     e.g. "Primary Diner 1234" or "Race A 1234".
--   The seeded demo accounts (owner@offpeak.demo, admin@offpeak.demo) and their
--   restaurants (r-pizza, r-curry, r-dumplings) are never touched.

-- Children first, because D1 enforces foreign keys.
DELETE FROM transactions WHERE claim_id IN (SELECT id FROM claims WHERE offer_id IN (SELECT id FROM offers WHERE restaurant_id IN (SELECT id FROM restaurants WHERE owner_id IN (SELECT id FROM users WHERE role = 'restaurant' AND phone LIKE '%@example.com'))) OR user_id IN (SELECT id FROM users WHERE role = 'diner' AND (name GLOB 'Test Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Primary Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Second Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Scope Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Other Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Race A [0-9][0-9][0-9][0-9]' OR name GLOB 'Race B [0-9][0-9][0-9][0-9]' OR name GLOB 'Role Check [0-9][0-9][0-9][0-9]' OR name GLOB 'Bill Review [0-9][0-9][0-9][0-9]'))) OR user_id IN (SELECT id FROM users WHERE role = 'diner' AND (name GLOB 'Test Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Primary Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Second Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Scope Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Other Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Race A [0-9][0-9][0-9][0-9]' OR name GLOB 'Race B [0-9][0-9][0-9][0-9]' OR name GLOB 'Role Check [0-9][0-9][0-9][0-9]' OR name GLOB 'Bill Review [0-9][0-9][0-9][0-9]'));
DELETE FROM redemptions WHERE user_id IN (SELECT id FROM users WHERE role = 'diner' AND (name GLOB 'Test Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Primary Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Second Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Scope Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Other Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Race A [0-9][0-9][0-9][0-9]' OR name GLOB 'Race B [0-9][0-9][0-9][0-9]' OR name GLOB 'Role Check [0-9][0-9][0-9][0-9]' OR name GLOB 'Bill Review [0-9][0-9][0-9][0-9]'));
DELETE FROM claims WHERE id IN (SELECT id FROM claims WHERE offer_id IN (SELECT id FROM offers WHERE restaurant_id IN (SELECT id FROM restaurants WHERE owner_id IN (SELECT id FROM users WHERE role = 'restaurant' AND phone LIKE '%@example.com'))) OR user_id IN (SELECT id FROM users WHERE role = 'diner' AND (name GLOB 'Test Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Primary Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Second Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Scope Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Other Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Race A [0-9][0-9][0-9][0-9]' OR name GLOB 'Race B [0-9][0-9][0-9][0-9]' OR name GLOB 'Role Check [0-9][0-9][0-9][0-9]' OR name GLOB 'Bill Review [0-9][0-9][0-9][0-9]')));
DELETE FROM offers WHERE id IN (SELECT id FROM offers WHERE restaurant_id IN (SELECT id FROM restaurants WHERE owner_id IN (SELECT id FROM users WHERE role = 'restaurant' AND phone LIKE '%@example.com')));
DELETE FROM restaurants WHERE id IN (SELECT id FROM restaurants WHERE owner_id IN (SELECT id FROM users WHERE role = 'restaurant' AND phone LIKE '%@example.com'));
DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role = 'restaurant' AND phone LIKE '%@example.com') OR user_id IN (SELECT id FROM users WHERE role = 'diner' AND (name GLOB 'Test Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Primary Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Second Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Scope Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Other Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Race A [0-9][0-9][0-9][0-9]' OR name GLOB 'Race B [0-9][0-9][0-9][0-9]' OR name GLOB 'Role Check [0-9][0-9][0-9][0-9]' OR name GLOB 'Bill Review [0-9][0-9][0-9][0-9]'));
DELETE FROM users WHERE id IN (SELECT id FROM users WHERE role = 'restaurant' AND phone LIKE '%@example.com') OR id IN (SELECT id FROM users WHERE role = 'diner' AND (name GLOB 'Test Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Primary Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Second Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Scope Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Other Diner [0-9][0-9][0-9][0-9]' OR name GLOB 'Race A [0-9][0-9][0-9][0-9]' OR name GLOB 'Race B [0-9][0-9][0-9][0-9]' OR name GLOB 'Role Check [0-9][0-9][0-9][0-9]' OR name GLOB 'Bill Review [0-9][0-9][0-9][0-9]'));
DELETE FROM challenges WHERE expires < CAST(strftime('%s', 'now') AS INTEGER) * 1000;

-- Fresh demo offers: open from an hour ago for 30 days, so they show as "Available now".
INSERT INTO offers (id, restaurant_id, percent, start, end, capacity, active, terms, image)
SELECT
  lower(hex(randomblob(16))),
  r.id,
  CASE r.id WHEN 'r-pizza' THEN 40 WHEN 'r-curry' THEN 30 ELSE 25 END,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 hour'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+30 days'),
  30,
  1,
  'Food only. One claim per diner. Show your code before ordering. Demo window; real partners choose off-peak hours.',
  NULL
FROM restaurants r
WHERE r.id IN ('r-pizza', 'r-curry', 'r-dumplings')
  AND r.status = 'approved'
  AND NOT EXISTS (
    SELECT 1 FROM offers o
    WHERE o.restaurant_id = r.id AND o.active = 1 AND o.end > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  );
