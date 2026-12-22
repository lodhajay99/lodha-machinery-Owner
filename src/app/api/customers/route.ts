import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await getSupabaseServerClient();

  if (!supabase) {
    return NextResponse.json({ customers: [], mode: "local" });
  }

  const { data, error } = await supabase
    .from("customers")
    .select("id, email, full_name, phone, address, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ customers: [], mode: "local", setupNeeded: true });
  }

  return NextResponse.json({ customers: data || [], mode: "supabase" });
}
