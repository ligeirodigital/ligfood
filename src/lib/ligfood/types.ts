export type Slot = { open: string; close: string };
export type Hours = Partial<Record<"0" | "1" | "2" | "3" | "4" | "5" | "6", Slot[]>>;
export type PaymentMethod = "pix" | "cartao" | "dinheiro" | "online";
export type PaymentStatus = "pending" | "paid" | "failed" | "expired" | null;

export type Restaurant = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  whatsapp: string | null;
  address: string | null;
  logo_url: string | null;
  cover_url: string | null;
  primary_color: string;
  accepts_delivery: boolean;
  accepts_pickup: boolean;
  min_order: number;
  free_delivery_above: number | null;
  bot_texts?: BotTexts;
  avg_minutes: number | null;
  payment_methods: PaymentMethod[];
  hours: Hours;
  force_status: "open" | "closed" | null;
  bot_enabled: boolean;
  bot_instructions: string | null;
  wa_instance?: string | null;
  wa_status?: string;
  wa_number?: string | null;
  wa_down_since?: string | null;
  notify_new_order?: boolean;
  notify_phone?: string | null;
  notify_customer?: boolean;
  active: boolean;
};

export type Category = { id: string; restaurant_id: string; name: string; position: number; active: boolean };

export type OptionGroup = { name: string; min: number; max: number; options: { name: string; price: number }[] };

export type Product = {
  id: string;
  restaurant_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  image_url: string | null;
  available: boolean;
  position: number;
  option_groups: OptionGroup[];
};

export type Zone = { id: string; restaurant_id: string; name: string; fee: number; active: boolean };

export type OrderStatus = "new" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "cancelled";

export type OrderItem = {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  total: number;
  options: { group: string; option: string; price: number }[];
  notes: string;
};

export type Order = {
  id: string;
  restaurant_id: string;
  number: number;
  status: OrderStatus;
  channel: "cardapio" | "whatsapp" | "painel";
  customer_name: string;
  customer_phone: string;
  fulfillment: "delivery" | "pickup";
  address: string | null;
  zone_name: string | null;
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  discount: number;
  coupon_code: string | null;
  total: number;
  payment_method: PaymentMethod;
  payment_status?: PaymentStatus;
  paid_at?: string | null;
  change_for: number | null;
  notes: string | null;
  created_at: string;
  status_changed_at: string;
};

export type BotTexts = { saudacao?: string; atendente?: string; fallback?: string; faq?: { keywords: string; answer: string }[] };

export type Coupon = {
  id: string; restaurant_id: string; code: string; kind: "percent" | "amount"; value: number; min_subtotal: number;
  starts_at: string | null; ends_at: string | null; max_uses: number | null; uses: number; active: boolean;
};
