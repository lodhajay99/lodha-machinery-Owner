import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoStore, writeDemoStore } from "@/lib/demo-store";
import { SEED_PRODUCTS } from "@/lib/products";

const DEFAULT_CATEGORIES = Array.from(new Set(SEED_PRODUCTS.map((p) => p.category)));

export async function GET() {
  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    const store = readDemoStore();
    const fromProducts = store.products.map((p) => p.category);
    const merged = Array.from(
      new Set([...(store.categories || DEFAULT_CATEGORIES), ...fromProducts])
    );
    return NextResponse.json({ categories: merged, source: "local" });
  }

  const [{ data: prodRows, error: prodErr }, { data: catRows, error: catErr }] = await Promise.all([
    supabase.from("products").select("category"),
    supabase.from("catalog_types").select("name").order("created_at", { ascending: true }),
  ]);

  if (prodErr && catErr) {
    const store = readDemoStore();
    const fromProducts = store.products.map((p) => p.category);
    const merged = Array.from(
      new Set([...(store.categories || DEFAULT_CATEGORIES), ...fromProducts])
    );
    return NextResponse.json({ categories: merged, source: "local", setupNeeded: true });
  }

  const fromProducts = (prodRows || []).map((r: { category: string }) => r.category).filter(Boolean);
  const fromTable = (catRows || []).map((r: { name: string }) => r.name).filter(Boolean);
  const store = readDemoStore();
  const merged = Array.from(
    new Set([...fromTable, ...fromProducts, ...(store.categories || [])])
  );

  return NextResponse.json({
    categories: merged.length > 0 ? merged : DEFAULT_CATEGORIES,
    source: prodErr ? "local" : "supabase",
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Catalog name is required" }, { status: 400 });
    }

    const store = readDemoStore();
    const existing = store.categories || DEFAULT_CATEGORIES;
    if (!existing.includes(name)) {
      writeDemoStore({ ...store, categories: [...existing, name] });
    }

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ name, source: "local" }, { status: 201 });
    }

    const { error } = await supabase
      .from("catalog_types")
      .upsert({ name }, { onConflict: "name" });

    return NextResponse.json(
      { name, source: error ? "local" : "supabase", setupNeeded: Boolean(error) },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const oldName = String(body.oldName || "").trim();
    const newName = String(body.newName || "").trim();

    if (!oldName || !newName) {
      return NextResponse.json({ error: "oldName and newName are required" }, { status: 400 });
    }

    const store = readDemoStore();
    const existingCats = store.categories || DEFAULT_CATEGORIES;
    const nextCats = Array.from(
      new Set(existingCats.map((c) => (c === oldName ? newName : c)))
    );
    if (!nextCats.includes(newName)) nextCats.push(newName);

    const nextProducts = store.products.map((p) =>
      p.category === oldName ? { ...p, category: newName } : p
    );
    writeDemoStore({ ...store, categories: nextCats, products: nextProducts });

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ updated: true, source: "local" });
    }

    const { error: prodErr } = await supabase
      .from("products")
      .update({ category: newName })
      .eq("category", oldName);

    await supabase.from("catalog_types").update({ name: newName }).eq("name", oldName);

    return NextResponse.json({
      updated: true,
      source: prodErr ? "local" : "supabase",
      setupNeeded: Boolean(prodErr),
    });
  } catch {
    return NextResponse.json({ error: "Invalid rename payload" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const name = request.nextUrl.searchParams.get("name")?.trim();
  if (!name) {
    return NextResponse.json({ error: "Catalog name is required" }, { status: 400 });
  }

  const store = readDemoStore();
  const existingCats = store.categories || DEFAULT_CATEGORIES;
  writeDemoStore({
    ...store,
    categories: existingCats.filter((c) => c !== name),
  });

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ deleted: true, source: "local" });
  }

  await supabase.from("catalog_types").delete().eq("name", name);
  return NextResponse.json({ deleted: true, source: "supabase" });
}
