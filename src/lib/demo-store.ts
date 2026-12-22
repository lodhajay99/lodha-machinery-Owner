import fs from "fs";
import path from "path";
import { Booking, Enquiry, Product } from "@/types";
import { SEED_PRODUCTS } from "./products";

interface DemoStore {
  products: Product[];
  bookings: Booking[];
  enquiries: Enquiry[];
  categories?: string[];
}

// Locally shares the exact same JSON store with the customer website (../lodha-machinery/data/demo-store.json)
const SIBLING_STORE_PATH = path.resolve(
  process.cwd(),
  "..",
  "lodha-machinery",
  "data",
  "demo-store.json"
);
const LOCAL_STORE_PATH = path.join(process.cwd(), "data", "demo-store.json");

function getStorePath(): string {
  const siblingDir = path.dirname(path.dirname(SIBLING_STORE_PATH));
  if (fs.existsSync(siblingDir)) {
    return SIBLING_STORE_PATH;
  }
  return LOCAL_STORE_PATH;
}

let memoryStore: DemoStore = {
  products: [...SEED_PRODUCTS],
  bookings: [],
  enquiries: [],
};

export function readDemoStore(): DemoStore {
  try {
    const storePath = getStorePath();
    if (fs.existsSync(storePath)) {
      const raw = fs.readFileSync(storePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<DemoStore>;
      memoryStore = {
        products:
          Array.isArray(parsed.products) && parsed.products.length > 0
            ? parsed.products
            : [...SEED_PRODUCTS],
        bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
        enquiries: Array.isArray(parsed.enquiries) ? parsed.enquiries : [],
        categories: Array.isArray(parsed.categories) ? parsed.categories : undefined,
      };
    }
  } catch {
    // Fallback to in-memory store
  }
  return memoryStore;
}

export function writeDemoStore(next: DemoStore): DemoStore {
  memoryStore = next;
  try {
    const storePath = getStorePath();
    const dir = path.dirname(storePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(storePath, JSON.stringify(next, null, 2), "utf-8");
  } catch {
    // Ignore write errors on read-only serverless filesystems
  }
  return memoryStore;
}
