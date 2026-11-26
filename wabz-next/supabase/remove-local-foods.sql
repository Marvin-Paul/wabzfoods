-- ═══════════════════════════════════════════════════════════════════
-- Wabz Foods — Remove the Local Foods category
-- ═══════════════════════════════════════════════════════════════════
-- Run this once in the Supabase SQL editor after deploying the site
-- changes that removed the local-food section.
--
-- It deletes the "local" category and every menu item in it. Historical
-- order_items are intentionally kept so past orders and their totals stay
-- intact; those lines will show a numeric item id (not a name) in order
-- history because the item no longer exists in food_items.
-- ═══════════════════════════════════════════════════════════════════

begin;

delete from public.food_items
where category_id in (
  select category_id from public.categories where category_code = 'local'
);

delete from public.categories
where category_code = 'local';

commit;

-- Verify: should only list fast and drinks.
select category_code, name from public.categories order by sort_order;
