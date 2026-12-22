import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { readDemoStore, writeDemoStore } from "@/lib/demo-store";
import { Booking } from "@/types";

export async function GET(request: NextRequest) {
  const scope = request.nextUrl.searchParams.get("scope");
  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    const store = readDemoStore();
    return NextResponse.json({ bookings: store.bookings, mode: "local" });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && scope !== "admin") {
    return NextResponse.json({ bookings: [], mode: "supabase", unauthenticated: true });
  }

  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    const store = readDemoStore();
    return NextResponse.json({
      bookings: store.bookings,
      mode: "local",
      setupNeeded: true,
    });
  }

  return NextResponse.json({ bookings: data || [], mode: "supabase" });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const bookingCode = `LM-${Math.floor(100000 + Math.random() * 900000)}`;

    const localBooking: Booking = {
      id: crypto.randomUUID(),
      booking_code: bookingCode,
      product_id: body.product_id || null,
      product_name: body.product_name,
      product_rate: Number(body.product_rate),
      quantity: Number(body.quantity || 1),
      total_amount: Number(body.total_amount),
      customer_name: body.customer_name,
      customer_email: body.customer_email,
      customer_phone: body.customer_phone,
      delivery_address: body.delivery_address,
      preferred_date: body.preferred_date,
      delivery_mode: body.delivery_mode || "Home Delivery",
      notes: body.notes || "",
      status: "Under Processing",
      created_at: new Date().toISOString(),
    };

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      const store = readDemoStore();
      writeDemoStore({ ...store, bookings: [localBooking, ...store.bookings] });
      return NextResponse.json({ booking: localBooking, mode: "local" }, { status: 201 });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data, error } = await supabase
      .from("bookings")
      .insert({
        booking_code: bookingCode,
        user_id: user?.id || null,
        product_id: body.product_id || null,
        product_name: body.product_name,
        product_rate: Number(body.product_rate),
        quantity: Number(body.quantity || 1),
        total_amount: Number(body.total_amount),
        customer_name: body.customer_name,
        customer_email: body.customer_email,
        customer_phone: body.customer_phone,
        delivery_address: body.delivery_address,
        preferred_date: body.preferred_date,
        delivery_mode: body.delivery_mode || "Home Delivery",
        notes: body.notes || "",
        status: "Under Processing",
      })
      .select()
      .single();

    if (error) {
      const store = readDemoStore();
      writeDemoStore({ ...store, bookings: [localBooking, ...store.bookings] });
      return NextResponse.json(
        { booking: localBooking, mode: "local", setupNeeded: true },
        { status: 201 }
      );
    }

    return NextResponse.json({ booking: data, mode: "supabase" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const id = String(body.id || "").trim();
    const status = body.status !== undefined ? String(body.status).trim() : undefined;
    const paidAmount =
      body.paid_amount !== undefined ? Math.max(0, Number(body.paid_amount) || 0) : undefined;

    if (!id || (status === undefined && paidAmount === undefined)) {
      return NextResponse.json({ error: "ID and update fields are required" }, { status: 400 });
    }

    const patchFields: { status?: string; paid_amount?: number } = {};
    if (status !== undefined) patchFields.status = status;
    if (paidAmount !== undefined) patchFields.paid_amount = paidAmount;

    const store = readDemoStore();
    const updated = store.bookings.map((b) => (b.id === id ? { ...b, ...patchFields } : b));
    writeDemoStore({ ...store, bookings: updated });

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ updated: true, mode: "local" });
    }

    const { error } = await supabase.from("bookings").update(patchFields).eq("id", id);
    return NextResponse.json({
      updated: true,
      mode: error ? "local" : "supabase",
      setupNeeded: Boolean(error),
    });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
