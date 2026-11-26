/* ── Supabase Data Helpers ──
 * Shared mapping functions and mock data for settings/users/reviews.
 * Components use supabaseClient directly for queries instead of base44.
 */

export const DEFAULT_SETTINGS = {
  name: "Wabz Foods",
  phone: "+256750260654",
  whatsapp: "256750260654",
  address: "Plot 15, Kampala Road, Kampala, Uganda",
  delivery_fee: "5000",
  delivery_radius: "10",
  opening_time: "08:00",
  closing_time: "22:00",
  footer_accent: "#e34234",
  footer_accent_secondary: "#fbbf24",
  stat_menu_items: "150+",
  stat_orders_delivered: "12K+",
  stat_avg_delivery_time: "30m",
  stat_expert_chefs: "15+",
};

/** Digits-only WhatsApp number for wa.me links. */
export function whatsappDigits(value) {
  const digits = String(value || DEFAULT_SETTINGS.whatsapp).replace(/\D/g, "");
  return digits || DEFAULT_SETTINGS.whatsapp;
}

export const MOCK_USERS = [
  {
    id: "1",
    phone_number: "+256 700 000 001",
    email: "admin@wabzfoods.com",
    created_at: "2026-01-15T08:00:00Z",
  },
  {
    id: "2",
    phone_number: "+256 700 000 002",
    email: "sarah@example.com",
    created_at: "2026-02-20T10:30:00Z",
  },
  {
    id: "3",
    phone_number: "+256 700 000 003",
    email: "james@example.com",
    created_at: "2026-03-05T14:15:00Z",
  },
];

export const MOCK_REVIEWS = [
  {
    id: "r1",
    author: "Sarah N.",
    rating: 5,
    text: "The Chicken & Chips from Wabz Foods is absolutely incredible! Crispy, hot, and delivered right on time. I'm hooked.",
    date: "2026-03-10T18:30:00Z",
  },
  {
    id: "r2",
    author: "James M.",
    rating: 5,
    text: "I order from Wabz at least twice a week. The menu variety is fantastic — from burgers to pizza, they have it all. Highly recommended!",
    date: "2026-03-12T12:00:00Z",
  },
  {
    id: "r3",
    author: "Grace A.",
    rating: 4,
    text: "Great online ordering experience. The tracking feature lets me know exactly when my food will arrive. The chicken and chips are a must-try!",
    date: "2026-03-15T09:45:00Z",
  },
  {
    id: "r5",
    author: "Faith O.",
    rating: 4,
    text: "The Family Feast Bucket is amazing value. Feeds my whole family for under 70k. Will definitely order again!",
    date: "2026-03-22T19:00:00Z",
  },
];

/* ── Product mapping helpers ── */
function mapCategory(code) {
  const raw = String(code || "")
    .trim()
    .toLowerCase();
  if (raw === "drinks" || raw.startsWith("drink")) return "drinks";
  return "fast";
}

function mapSubcategory(code) {
  switch (code) {
    case "breakfast":
      return "sides";
    case "lunch":
      return "sides";
    case "dinner":
      return "grilled";
    case "junk":
      return "fried";
    case "drinks":
      return "sides";
    default:
      return "sides";
  }
}

function defaultPrep(code) {
  if (code === "breakfast") return "10-15 mins";
  if (code === "drinks") return "5 mins";
  return "15-20 mins";
}

function defaultKcal(code) {
  if (code === "drinks") return "~180 kcal";
  if (code === "breakfast") return "~350 kcal";
  return "~450 kcal";
}

/**
 * Map a Supabase food_items row (with categories joined) to the UI product model.
 * Uses the new unified food_items schema:
 *   price, image_url, is_available, is_featured, prep_time, calories
 *   + categories(category_code) from the JOIN
 */
export function mapFoodProduct(item) {
  const catCode = item.categories?.category_code || "fast";
  return {
    id: item.item_id,
    name: item.name,
    description: item.description,
    price: Number(item.price),
    image_url: item.image_url || "",
    category: mapCategory(catCode),
    subcategory: mapSubcategory(catCode),
    featured: !!item.is_featured,
    available: item.is_available !== false,
    prep: item.prep_time || defaultPrep(catCode),
    kcal: item.calories || defaultKcal(catCode),
    dietary: Array.isArray(item.dietary)
      ? item.dietary.map((d) => String(d).trim().toLowerCase()).filter(Boolean)
      : [],
    spice_level: item.spice_level || "",
  };
}

/**
 * Map menu rows for display, skipping the retired Local Foods category.
 * Keeps stale local items from the database out of the site until the
 * Supabase cleanup script (supabase/remove-local-foods.sql) is run.
 */
export function mapVisibleFoodProducts(rows = []) {
  return rows
    .filter((row) => row?.categories?.category_code !== "local")
    .map(mapFoodProduct);
}

/**
 * Map a Supabase menu_items row to the UI product model (legacy — old table).
 */
export function mapProduct(item) {
  return {
    id: item.item_id,
    name: item.name,
    description: item.description,
    price: Number(item.base_price),
    image_url: item.image || "",
    category: mapCategory(item.category_code),
    subcategory: mapSubcategory(item.category_code),
    featured: !!item.badge,
    available: item.is_active !== false,
    prep: defaultPrep(item.category_code),
    kcal: defaultKcal(item.category_code),
  };
}

/** Canonical order statuses used by admin + public track UI. */
export const ORDER_STATUSES = [
  "pending",
  "preparing",
  "ready",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

/**
 * Normalize legacy / display status strings so admin updates and the track
 * timeline always share the same keys (e.g. "Out for Delivery" → out_for_delivery,
 * "completed" → delivered).
 */
export function normalizeOrderStatus(status) {
  if (!status) return "pending";
  const raw = String(status)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (raw === "completed" || raw === "complete" || raw === "done") return "delivered";
  if (raw === "confirmed" || raw === "accepted" || raw === "placed" || raw === "new") {
    return "pending";
  }
  if (raw === "cooking" || raw === "in_progress" || raw === "in_kitchen") return "preparing";
  if (raw === "on_the_way" || raw === "on_the_road" || raw === "dispatched" || raw === "shipping") {
    return "out_for_delivery";
  }
  if (raw === "picked_up" || raw === "pickup_ready") return "ready";
  if (ORDER_STATUSES.includes(raw)) return raw;
  return raw || "pending";
}

/**
 * Map a Supabase orders row (with order_items joined) to the UI order model.
 *
 * `itemNames` is an optional map of food_items item_id -> name. New orders store
 * the real item_id in order_items.item_id, while older rows stored the display
 * name — passing the map resolves ids to names and falls back to the stored value.
 */
export function mapOrder(o, itemNames) {
  return {
    id: o.order_id,
    order_type: o.order_type,
    status: normalizeOrderStatus(o.status),
    payment_status: (o.payment_status || "unpaid").toLowerCase(),
    payment_method: o.payment_method || "",
    payment_reference: o.payment_reference || "",
    promo_code: o.promo_code || "",
    discount_amount: Number(o.discount_amount) || 0,
    points_earned: o.points_earned || 0,
    points_used: o.points_used || 0,
    created_date: o.created_at,
    created_at: o.created_at,
    status_updated_at: o.status_updated_at || o.created_at || null,
    total: o.total_amount,
    total_amount: o.total_amount,
    customer_name: o.customer_name || "Guest",
    phone: o.phone || "",
    address: o.address || "",
    notes: o.notes || "",
    items: (o.order_items || []).map((i) => ({
      item_id: i.item_id,
      qty: i.quantity,
      name: (itemNames && itemNames[i.item_id]) || i.item_id || "Item",
      price: i.price,
      customizations: i.customizations,
    })),
  };
}

/* ── Mock food products (used as fallback when Supabase is unreachable) ── */
export const MOCK_FOOD_PRODUCTS = [
  // ── Fast Foods ──
  {
    id: 2001,
    name: "Chicken & Chips",
    description: "Crispy fried chicken pieces with golden seasoned chips and tangy coleslaw.",
    price: 18000,
    image_url: "https://images.unsplash.com/photo-1562967914-608f82629710?w=600&q=80",
    category: "fast",
    subcategory: "fried",
    featured: true,
    available: true,
    prep: "15-20 mins",
    kcal: "~720 kcal",
    dietary: ["halal"],
    spice_level: "medium",
  },
  {
    id: 2002,
    name: "Classic Burger",
    description:
      "Juicy beef patty with lettuce, tomato, cheese, and our signature smoky sauce in a toasted bun.",
    price: 15000,
    image_url: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&q=80",
    category: "fast",
    subcategory: "grilled",
    featured: true,
    available: true,
    prep: "12-15 mins",
    kcal: "~650 kcal",
    dietary: ["halal"],
    spice_level: "mild",
  },
  {
    id: 2003,
    name: "Pepperoni Pizza",
    description: "Hand-stretched dough topped with mozzarella, pepperoni, and a rich tomato sauce.",
    price: 25000,
    image_url: "https://images.unsplash.com/photo-1628840042765-356cda07504e?w=600&q=80",
    category: "fast",
    subcategory: "grilled",
    featured: false,
    available: true,
    prep: "18-22 mins",
    kcal: "~800 kcal",
    dietary: [],
    spice_level: "mild",
  },
  {
    id: 2004,
    name: "Loaded Fries",
    description:
      "Golden fries loaded with melted cheese, jalapeños, sour cream, and crispy bacon bits.",
    price: 12000,
    image_url: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=600&q=80",
    category: "fast",
    subcategory: "fried",
    featured: false,
    available: true,
    prep: "10-12 mins",
    kcal: "~550 kcal",
    dietary: [],
    spice_level: "medium",
  },
  {
    id: 2005,
    name: "Grilled Chicken Wrap",
    description:
      "Smoky grilled chicken strips with fresh veggies, hummus, and garlic sauce in a warm tortilla.",
    price: 14000,
    image_url: "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=600&q=80",
    category: "fast",
    subcategory: "grilled",
    featured: false,
    available: true,
    prep: "12-15 mins",
    kcal: "~480 kcal",
    dietary: ["halal"],
    spice_level: "mild",
  },
  {
    id: 2006,
    name: "Samosa (3 pcs)",
    description:
      "Crispy golden pastry triangles filled with spiced beef and onions — perfect snack.",
    price: 5000,
    image_url: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600&q=80",
    category: "fast",
    subcategory: "fried",
    featured: false,
    available: true,
    prep: "8-10 mins",
    kcal: "~380 kcal",
    dietary: ["halal"],
    spice_level: "hot",
  },
];

// Loyalty config shared by checkout, profile and orders pages.
export const LOYALTY = {
  earnPerUgx: 1000, // 1 point per 1,000 UGX spent
  redeemUnit: 100, // redeem in units of 100 points
  redeemValue: 5000, // each 100 points = UGX 5,000 off
};

export function pointsForOrder(total) {
  return Math.floor(Number(total) / LOYALTY.earnPerUgx);
}

export function pointsToDiscount(points) {
  const units = Math.floor(Math.max(0, points) / LOYALTY.redeemUnit);
  return units * LOYALTY.redeemValue;
}
