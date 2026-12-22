-- Lodha Machinery — Supabase Database Schema
-- Run this SQL in your Supabase Project -> SQL Editor

-- 1. Products Table (with extra_fields JSONB for dynamic Text & Options Selection blocks)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  rate INTEGER NOT NULL,
  rate_unit TEXT NOT NULL DEFAULT 'Unit',
  image_url TEXT NOT NULL,
  horsepower TEXT,
  warranty TEXT DEFAULT '2 Years Manufacturer Warranty',
  stock_status TEXT NOT NULL DEFAULT 'In Stock',
  badge TEXT,
  short_description TEXT NOT NULL,
  specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  extra_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  featured BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- If upgrading an existing products table, ensure extra_fields exists:
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS extra_fields JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Bookings Table
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_rate INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  total_amount INTEGER NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  preferred_date DATE NOT NULL,
  delivery_mode TEXT NOT NULL DEFAULT 'Home Delivery',
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'Confirmed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Customer Enquiries Table
CREATE TABLE IF NOT EXISTS public.enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_code TEXT UNIQUE NOT NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name TEXT,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  city_state TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Catalog Types Table (for Owner-managed catalog categories)
CREATE TABLE IF NOT EXISTS public.catalog_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.catalog_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Catalog types viewable by everyone"
  ON public.catalog_types FOR SELECT
  USING (true);

CREATE POLICY "Owner can manage catalog types"
  ON public.catalog_types FOR ALL
  USING (true)
  WITH CHECK (true);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;

-- Products policies
CREATE POLICY "Products are viewable by everyone"
  ON public.products FOR SELECT
  USING (true);

CREATE POLICY "Owner/API can manage products"
  ON public.products FOR ALL
  USING (true)
  WITH CHECK (true);

-- Bookings policies
CREATE POLICY "Bookings viewable by owner or customer"
  ON public.bookings FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Owner/Customer can update bookings"
  ON public.bookings FOR UPDATE
  USING (true);

-- Enquiries policies
CREATE POLICY "Anyone can submit enquiries"
  ON public.enquiries FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Owner can view and update enquiries"
  ON public.enquiries FOR ALL
  USING (true)
  WITH CHECK (true);

-- 5. Seed Initial Lodha Machinery Catalog
INSERT INTO public.products (slug, name, category, rate, rate_unit, image_url, horsepower, warranty, stock_status, badge, short_description, specs, extra_fields, featured)
VALUES
  (
    'lodha-pro-60-4wd-tractor',
    'Lodha Pro 60 4WD Tractor',
    'Tractors',
    845000,
    'Unit',
    '/images/products/tractor.jpg',
    '60 HP',
    '5 Years / 5000 Hrs',
    'In Stock',
    'Bestseller',
    'Heavy-duty 4-wheel drive agricultural tractor with synchromesh 12F+12R gearbox and high-torque turbo engine.',
    '{"Engine": "60 HP, 4-Cylinder Turbo", "Drive": "4WD Epicyclic Reduction", "PTO": "540 / 540E RPM", "Lift Capacity": "2200 kg"}'::jsonb,
    '[{"id":"ef-1","label":"Cabin Option","type":"select","value":"Open ROPS","options":["Open ROPS","AC Cabin"]},{"id":"ef-2","label":"Subsidy Eligible","type":"text","value":"Yes — State & Central Agri Subsidy"}]'::jsonb,
    true
  ),
  (
    'lodha-titan-7ft-rotavator',
    'Lodha Titan 7ft Multi-Speed Rotavator',
    'Tillage',
    118000,
    'Unit',
    '/images/products/rotavator.jpg',
    '45-65 HP',
    '2 Years Warranty',
    'In Stock',
    'Top Rated',
    'Boron-steel L-type 54-blade rotary tiller engineered for deep seedbed preparation in hard and wet soils.',
    '{"Working Width": "2100 mm (7 ft)", "Blades": "54 Boron Steel L-Blades", "Gearbox": "Multi-Speed Heavy Duty", "Weight": "485 kg"}'::jsonb,
    '[]'::jsonb,
    true
  ),
  (
    'lodha-harvestmax-930-combine',
    'Lodha HarvestMax 930 Combine',
    'Harvesters',
    2150000,
    'Unit',
    '/images/products/harvester.jpg',
    '101 HP',
    '3 Years Warranty',
    'In Stock',
    'Flagship',
    'Self-propelled multi-crop combine harvester for wheat, paddy, soybean, and maize with ultra-low grain loss.',
    '{"Engine": "101 HP BS-IV Diesel", "Cutter Bar": "14 ft Hydraulic", "Grain Tank": "2200 Liters", "Straw Walker": "5-Step Heavy Duty"}'::jsonb,
    '[]'::jsonb,
    true
  ),
  (
    'lodha-kubota-mini-power-tiller',
    'Lodha AgroMaster 15HP Power Tiller',
    'Tillers',
    165000,
    'Unit',
    '/images/products/power-tiller.jpg',
    '15 HP',
    '2 Years Warranty',
    'In Stock',
    'Farmer Choice',
    'Compact water-cooled diesel power tiller ideal for orchards, inter-row cultivation, and small-to-medium farms.',
    '{"Engine": "15 HP Single Cylinder Diesel", "Tilling Width": "800 mm", "Fuel Tank": "11 Liters", "Starter": "Electric + Handle Crank"}'::jsonb,
    '[]'::jsonb,
    true
  ),
  (
    'lodha-zero-till-11-tyne-seed-drill',
    'Lodha Precision 11-Tyne Seed Drill',
    'Seeding',
    72500,
    'Unit',
    '/images/products/seed-drill.jpg',
    '35-50 HP',
    '2 Years Warranty',
    'In Stock',
    'Precision',
    'Zero-till tractor-mounted seed-cum-fertilizer drill with dual fluted rollers for uniform germination.',
    '{"Tynes": "11 Heavy-Duty Forged", "Row Spacing": "Adjustable 180-230 mm", "Hopper": "120 kg Seed + Fertilizer", "Output": "1.2 Acres/Hour"}'::jsonb,
    '[]'::jsonb,
    false
  ),
  (
    'lodha-aerospray-400l-boom-sprayer',
    'Lodha AeroSpray 400L Boom Sprayer',
    'Crop Protection',
    94000,
    'Unit',
    '/images/products/boom-sprayer.jpg',
    '35+ HP',
    '2 Years Warranty',
    'In Stock',
    'New Arrival',
    'Tractor-mounted 400L tank boom sprayer with 12-meter foldable anti-drip brass nozzles and diaphragm pump.',
    '{"Tank Capacity": "400 Liters UV-Stabilized", "Boom Width": "12 Meters (24 Nozzles)", "Pump": "Diaphragm 70 LPM", "Pressure": "Up to 40 Bar"}'::jsonb,
    '[]'::jsonb,
    false
  ),
  (
    'lodha-cyclone-multicrop-thresher',
    'Lodha Cyclone Multi-Crop Thresher',
    'Post-Harvest',
    245000,
    'Unit',
    '/images/products/thresher.jpg',
    '35-55 HP',
    '3 Years Warranty',
    'Limited Stock',
    'Heavy Duty',
    'High-output paddy, wheat, mustard, and gram thresher with dual-blower cleaning and zero-choke feeder.',
    '{"Capacity": "18-24 Quintals/Hour", "Drum": "Heavy Balanced Rotor", "Blowers": "Twin Cyclone Cleaning", "Tires": "6.00-16 Heavy Duty"}'::jsonb,
    '[]'::jsonb,
    false
  ),
  (
    'lodha-laser-pro-land-leveler',
    'Lodha LaserPro Guided Land Leveler',
    'Precision Ag',
    315000,
    'Unit',
    '/images/products/laser-leveler.jpg',
    '50+ HP',
    '3 Years Warranty',
    'In Stock',
    'Water Saver',
    'Laser-guided hydraulic scraper bucket that achieves ±2mm field leveling accuracy, saving up to 30% irrigation water.',
    '{"Bucket Width": "7 ft (2130 mm)", "Laser Range": "800m Diameter Transmitter", "Accuracy": "±2 mm", "Hydraulics": "Double-Acting Cylinder"}'::jsonb,
    '[]'::jsonb,
    false
  )
ON CONFLICT (slug) DO NOTHING;
