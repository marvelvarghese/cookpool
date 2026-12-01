-- 650_kitchen_spliteco_groups: a kitchen is a SplitEco group.
--
-- Context: kitchen
-- Epic: cookpool-on-spliteco (SX-4, design §2) — Start a kitchen imports one
--       of the person's SplitEco groups or creates a new one in SplitEco,
--       and links it here. Members and roles are read from SplitEco on each
--       request; Cookpool keeps no list of people for a kitchen.
--
-- Design rules:
--   * One row per kitchen. `org_id` is the kitchen's id (the UUID every
--     kitchen_* table keys on, `org_…` in the API); `slug` and `name` are the
--     kitchen's own, the name mirroring the SplitEco group's.
--   * A SplitEco group backs at most one kitchen: spliteco_group_id is unique.
--     spliteco_org_id is the SplitEco organization that owns the group.
--   * linked_by is the `usr_…` who imported or created it: background work
--     with no caller (the sweeps) reads the group's members as them.
--   * No data to keep: kitchens made before this have no link and are not
--     reachable (cookpool-on-spliteco is unreleased).

CREATE TABLE IF NOT EXISTS kitchen_spliteco_groups (
  org_id              TEXT NOT NULL PRIMARY KEY,
  slug                TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 1 AND 120),
  name                TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  spliteco_org_id     TEXT NOT NULL CHECK (length(spliteco_org_id) BETWEEN 1 AND 100),
  spliteco_group_id   TEXT NOT NULL UNIQUE CHECK (length(spliteco_group_id) BETWEEN 1 AND 100),
  linked_by           TEXT NOT NULL,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
