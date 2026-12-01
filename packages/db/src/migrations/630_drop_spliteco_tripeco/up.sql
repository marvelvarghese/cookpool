-- 630_drop_spliteco_tripeco: drop the in-repo Spliteco and Tripeco tables.
--
-- Context: kitchen
-- Epic: cookpool-on-spliteco (SX-2, design §0) — Tripeco and the in-repo
--       Spliteco app are deleted; Cookpool becomes a partner of the separate
--       SplitEco app. There is no data to keep and no conversion.
--
-- Design rules:
--   * Drops only the tables migrations 530, 540, 550, 560 and 610 created.
--     Children go before their parents so a foreign key never blocks a drop.
--   * Columns 530 and 560 added to existing tables (membership_organizations
--     made_in and kind; kitchen_txns app, bucket, category, revises,
--     moved_from, deleted_at, via_delegation, split_spec, via_client) stay:
--     they have defaults, the cooking flows still write kitchen_txns, and
--     SQLite cannot drop an indexed or CHECKed column in place.
--   * IF EXISTS everywhere, so a rerun is a no-op.

-- 610 (Tripeco)
DROP TABLE IF EXISTS tripeco_photos;
DROP TABLE IF EXISTS tripeco_ride_extras;
DROP TABLE IF EXISTS tripeco_ride_riders;
DROP TABLE IF EXISTS tripeco_rides;
DROP TABLE IF EXISTS tripeco_fuel_logs;
DROP TABLE IF EXISTS tripeco_vehicles;

-- 560 (Spliteco assistants)
DROP TABLE IF EXISTS ledger_drafts;

-- 550 (Spliteco live split)
DROP TABLE IF EXISTS ledger_live_presence;
DROP TABLE IF EXISTS ledger_live_claims;
DROP TABLE IF EXISTS ledger_live_sessions;

-- 540 (Spliteco settle up)
DROP TABLE IF EXISTS spliteco_group_settings;
DROP TABLE IF EXISTS spliteco_profiles;
DROP TABLE IF EXISTS ledger_reminders;

-- 530 (Spliteco ledger)
DROP TABLE IF EXISTS ledger_comments;
DROP TABLE IF EXISTS ledger_txn_adjustments;
DROP TABLE IF EXISTS ledger_txn_item_shares;
DROP TABLE IF EXISTS ledger_txn_items;
