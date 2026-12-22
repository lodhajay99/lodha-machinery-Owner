export interface ExtraField {
  id: string;
  label: string;
  type: "text" | "select";
  value: string;
  options?: string[];
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: string;
  rate: number;
  rate_unit: string;
  image_url: string;
  horsepower: string;
  warranty: string;
  stock_status: "In Stock" | "Limited Stock" | "Pre-Order" | string;
  badge?: string | null;
  short_description: string;
  specs: Record<string, string>;
  extra_fields?: ExtraField[];
  featured: boolean;
}

export interface Booking {
  id: string;
  booking_code: string;
  user_id?: string | null;
  product_id?: string | null;
  product_name: string;
  product_rate: number;
  quantity: number;
  total_amount: number;
  paid_amount?: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_address: string;
  preferred_date: string;
  delivery_mode: "Home Delivery" | "Showroom Pickup" | string;
  notes?: string;
  status: "Confirmed" | "Processing" | "Dispatched" | "Completed" | "Cancelled" | string;
  created_at: string;
}

export interface Enquiry {
  id: string;
  enquiry_code: string;
  product_id?: string | null;
  product_name?: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  city_state?: string;
  message: string;
  status: "New" | "Contacted" | "Quoted" | "Closed" | string;
  created_at: string;
}

export interface Customer {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  address?: string | null;
  created_at: string;
}
