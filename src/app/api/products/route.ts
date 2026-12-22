import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoStore, writeDemoStore } from "@/lib/demo-store";
import { Product } from "@/types";

export async function GET() {
  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    const store = readDemoStore();
    return NextResponse.json({ products: store.products, source: "local" });
  }

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("featured", { ascending: false })
    .order("created_at", { ascending: true });

  if (error || !data || data.length === 0) {
    const store = readDemoStore();
    return NextResponse.json({
      products: store.products,
      source: "local",
      setupNeeded: Boolean(error),
    });
  }

  return NextResponse.json({ products: data, source: "supabase" });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Product name is required" }, { status: 400 });
    }

    const slug =
      body.slug ||
      `${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")}-${Date.now().toString().slice(-4)}`;

    const newProduct: Product = {
      id: body.id || crypto.randomUUID(),
      slug,
      name,
      category: String(body.category || "Tractors").trim(),
      rate: Number(body.rate || 0),
      rate_unit: String(body.rate_unit || "Unit").trim(),
      image_url: String(body.image_url || "/images/lodha-logo.jpg").trim(),
      horsepower: String(body.horsepower || "").trim(),
      warranty: String(body.warranty || "2 Years Warranty").trim(),
      stock_status: String(body.stock_status || "In Stock"),
      badge: body.badge ? String(body.badge).trim() : null,
      short_description: String(body.short_description || "").trim(),
      specs: body.specs && typeof body.specs === "object" ? body.specs : {},
      extra_fields: Array.isArray(body.extra_fields) ? body.extra_fields : [],
      featured: Boolean(body.featured),
    };

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      const store = readDemoStore();
      writeDemoStore({ ...store, products: [newProduct, ...store.products] });
      return NextResponse.json({ product: newProduct, source: "local" }, { status: 201 });
    }

    const { data, error } = await supabase
      .from("products")
      .insert({
        slug: newProduct.slug,
        name: newProduct.name,
        category: newProduct.category,
        rate: newProduct.rate,
        rate_unit: newProduct.rate_unit,
        image_url: newProduct.image_url,
        horsepower: newProduct.horsepower,
        warranty: newProduct.warranty,
        stock_status: newProduct.stock_status,
        badge: newProduct.badge,
        short_description: newProduct.short_description,
        specs: newProduct.specs,
        extra_fields: newProduct.extra_fields,
        featured: newProduct.featured,
      })
      .select()
      .single();

    if (error) {
      const store = readDemoStore();
      writeDemoStore({ ...store, products: [newProduct, ...store.products] });
      return NextResponse.json(
        { product: newProduct, source: "local", setupNeeded: true },
        { status: 201 }
      );
    }

    return NextResponse.json({ product: data, source: "supabase" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid product payload" }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
    }

    const updates = {
      name: String(body.name || "").trim(),
      category: String(body.category || "Tractors").trim(),
      rate: Number(body.rate || 0),
      rate_unit: String(body.rate_unit || "Unit").trim(),
      image_url: String(body.image_url || "/images/lodha-logo.jpg").trim(),
      horsepower: String(body.horsepower || "").trim(),
      warranty: String(body.warranty || "2 Years Warranty").trim(),
      stock_status: String(body.stock_status || "In Stock"),
      badge: body.badge ? String(body.badge).trim() : null,
      short_description: String(body.short_description || "").trim(),
      specs: body.specs && typeof body.specs === "object" ? body.specs : {},
      extra_fields: Array.isArray(body.extra_fields) ? body.extra_fields : [],
      featured: Boolean(body.featured),
    };

    const updateLocal = () => {
      const store = readDemoStore();
      const idx = store.products.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      const updated = { ...store.products[idx], ...updates };
      const nextProducts = [...store.products];
      nextProducts[idx] = updated;
      writeDemoStore({ ...store, products: nextProducts });
      return updated;
    };

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      const updated = updateLocal();
      if (!updated) return NextResponse.json({ error: "Product not found" }, { status: 404 });
      return NextResponse.json({ product: updated, source: "local" });
    }

    const { data, error } = await supabase
      .from("products")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      const updated = updateLocal();
      if (!updated) return NextResponse.json({ error: "Product not found" }, { status: 404 });
      return NextResponse.json({ product: updated, source: "local", setupNeeded: true });
    }

    return NextResponse.json({ product: data, source: "supabase" });
  } catch {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
  }

  const deleteLocal = () => {
    const store = readDemoStore();
    writeDemoStore({
      ...store,
      products: store.products.filter((p) => p.id !== id),
    });
  };

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    deleteLocal();
    return NextResponse.json({ deleted: true, source: "local" });
  }

  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) {
    deleteLocal();
    return NextResponse.json({ deleted: true, source: "local", setupNeeded: true });
  }

  return NextResponse.json({ deleted: true, source: "supabase" });
}
