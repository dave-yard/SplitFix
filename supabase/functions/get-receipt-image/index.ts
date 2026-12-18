import { createClient } from "npm:@supabase/supabase-js@2.52.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
if (!SUPABASE_URL) throw new Error("SUPABASE_URL is required");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" });
  }

  const authorization = req.headers.get("Authorization");
  const apiKey = req.headers.get("apikey");
  if (!authorization?.startsWith("Bearer ") || !apiKey) {
    return jsonResponse(401, { error: "Authentication required" });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, { error: "Expected a JSON body" });
  }

  const itemId = (body as { item_id?: unknown } | null)?.item_id;
  if (typeof itemId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(itemId)) {
    return jsonResponse(400, { error: "A valid item_id UUID is required" });
  }

  const supabase = createClient(SUPABASE_URL, apiKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return jsonResponse(401, { error: "Invalid or expired session" });
  }

  const { data: item, error: itemError } = await supabase
    .from("expense_items")
    .select("id, list_id, receipt_storage_path")
    .eq("id", itemId)
    .maybeSingle();
  if (itemError) {
    console.error("Receipt item lookup failed", itemError.message);
    return jsonResponse(500, { error: "Could not load receipt item" });
  }
  if (!item) {
    return jsonResponse(404, { error: "Receipt item not found" });
  }
  if (typeof item.receipt_storage_path !== "string" || !item.receipt_storage_path) {
    return jsonResponse(404, { error: "No image is attached to this item" });
  }

  const { data: list, error: listError } = await supabase
    .from("expense_lists")
    .select("group_id")
    .eq("id", item.list_id)
    .maybeSingle();
  if (listError) {
    console.error("Receipt list lookup failed", listError.message);
    return jsonResponse(500, { error: "Could not verify receipt access" });
  }
  if (!list) {
    return jsonResponse(404, { error: "Receipt item not found" });
  }

  const { data: membership, error: membershipError } = await supabase
    .from("group_members")
    .select("id")
    .eq("group_id", list.group_id)
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (membershipError) {
    console.error("Membership lookup failed", membershipError.message);
    return jsonResponse(500, { error: "Could not verify receipt access" });
  }
  if (!membership) {
    return jsonResponse(403, { error: "You are not a member of this group" });
  }

  const path = item.receipt_storage_path;
  const pathSegments = path.split("/");
  if (
    path.startsWith("/") ||
    path.includes("\\") ||
    /^https?:\/\//i.test(path) ||
    pathSegments[0] !== item.list_id ||
    pathSegments.some((segment) => !segment || segment === "." || segment === "..")
  ) {
    console.error("Receipt path has an unexpected format");
    return jsonResponse(500, { error: "Receipt image path is invalid" });
  }

  const expiresIn = 300;
  const { data: signed, error: signedError } = await supabase.storage
    .from("receipts")
    .createSignedUrl(path, expiresIn);
  if (signedError || !signed?.signedUrl) {
    console.error("Could not sign receipt image URL", signedError?.message);
    return jsonResponse(404, { error: "Receipt image is unavailable" });
  }

  return jsonResponse(200, {
    item_id: item.id,
    signed_url: signed.signedUrl,
    expires_in: expiresIn,
  });
});