-- ═══════════════════════════════════════════════════════════════════
-- Wabz Foods — Disable RLS then Seed Database
-- ═══════════════════════════════════════════════════════════════════
-- NOTE: Superseded for new setups by supabase/setup.sql (RLS +
-- site_settings + feedback). This file is kept for legacy databases
-- that are still RLS-disabled; do NOT run it after enabling RLS.
-- ═══════════════════════════════════════════════════════════════════
-- Paste this entire block at:
--   https://supabase.com/dashboard/project/apnxvhjlpahiepwntpmn/sql/new
-- Then click "Run".
--
-- This disables RLS + inserts 2 categories (fast foods and drinks).
-- After running this, the Node seed script (lib/seed-food-items.mjs)
-- will populate the food items with images.
-- ═══════════════════════════════════════════════════════════════════

-- 1. Disable RLS so the anon key can read/write from the frontend
ALTER TABLE categories DISABLE ROW LEVEL SECURITY;
ALTER TABLE food_items  DISABLE ROW LEVEL SECURITY;

-- 2. Insert the two uniform categories
INSERT INTO categories (category_code, name, description, icon, sort_order) VALUES
    ('fast',   'Fast Foods',  'Burgers, pizza, chips, chicken — quick and delicious.',      'pizza', 1),
    ('drinks', 'Drinks',      'Fresh juices, sodas, coffee, tea — hot and cold beverages.', 'coffee', 2)
ON CONFLICT (category_code) DO NOTHING;

-- 3. Verify
SELECT * FROM categories ORDER BY sort_order;
