import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoStore, writeDemoStore } from "@/lib/demo-store";
import { Enquiry } from "@/types";

export async function GET() {
  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    const store = readDemoStore();
    return NextResponse.json({ enquiries: store.enquiries, mode: "local" });
  }

  const { data, error } = await supabase
    .from("enquiries")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    const store = readDemoStore();
    return NextResponse.json({
      enquiries: store.enquiries,
      mode: "local",
      setupNeeded: true,
    });
  }

  return NextResponse.json({ enquiries: data || [], mode: "supabase" });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const enquiryCode = `ENQ-${Math.floor(100000 + Math.random() * 900000)}`;

    const localEnquiry: Enquiry = {
      id: crypto.randomUUID(),
      enquiry_code: enquiryCode,
      product_id: body.product_id || null,
      product_name: body.product_name || "General Enquiry",
      customer_name: String(body.customer_name || "").trim(),
      customer_email: String(body.customer_email || "").trim(),
      customer_phone: String(body.customer_phone || "").trim(),
      city_state: String(body.city_state || "").trim(),
      message: String(body.message || "").trim(),
      status: "New",
      created_at: new Date().toISOString(),
    };

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      const store = readDemoStore();
      writeDemoStore({ ...store, enquiries: [localEnquiry, ...store.enquiries] });
      return NextResponse.json({ enquiry: localEnquiry, mode: "local" }, { status: 201 });
    }

    const { data, error } = await supabase
      .from("enquiries")
      .insert({
        enquiry_code: enquiryCode,
        product_id: body.product_id || null,
        product_name: body.product_name || "General Enquiry",
        customer_name: String(body.customer_name || "").trim(),
        customer_email: String(body.customer_email || "").trim(),
        customer_phone: String(body.customer_phone || "").trim(),
        city_state: String(body.city_state || "").trim(),
        message: String(body.message || "").trim(),
        status: "New",
      })
      .select()
      .single();

    if (error) {
      const store = readDemoStore();
      writeDemoStore({ ...store, enquiries: [localEnquiry, ...store.enquiries] });
      return NextResponse.json(
        { enquiry: localEnquiry, mode: "local", setupNeeded: true },
        { status: 201 }
      );
    }

    return NextResponse.json({ enquiry: data, mode: "supabase" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid enquiry payload" }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const id = String(body.id || "").trim();
    const status = String(body.status || "").trim();
    if (!id || !status) {
      return NextResponse.json({ error: "ID and status are required" }, { status: 400 });
    }

    const store = readDemoStore();
    const updated = store.enquiries.map((e) => (e.id === id ? { ...e, status } : e));
    writeDemoStore({ ...store, enquiries: updated });

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ updated: true, mode: "local" });
    }

    const { error } = await supabase.from("enquiries").update({ status }).eq("id", id);
    return NextResponse.json({
      updated: true,
      mode: error ? "local" : "supabase",
      setupNeeded: Boolean(error),
    });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
