import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function truncateUtf8(value: string, maxBytes: number): string {
  const encoder = new TextEncoder();
  let result = "";
  let bytes = 0;
  for (const character of value) {
    const characterBytes = encoder.encode(character).length;
    if (bytes + characterBytes > maxBytes) break;
    result += character;
    bytes += characterBytes;
  }
  return result;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ success: false, error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const authHeader = req.headers.get("Authorization");
    const apiKey = req.headers.get("apikey");
    if (!supabaseUrl) throw new Error("SUPABASE_URL is not configured");
    if (!authHeader?.match(/^Bearer\s+\S+$/i) || !apiKey) {
      return jsonResponse({ success: false, error: "Authentication required" }, 401);
    }

    const token = authHeader.replace(/^Bearer\s+/i, "");
    const supabase = createClient(supabaseUrl, apiKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) {
      return jsonResponse({ success: false, error: "Authentication required" }, 401);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ success: false, error: "Request body must be valid JSON" }, 400);
    }
    if (!isRecord(body) || typeof body.receiptItemId !== "string" || typeof body.filePath !== "string") {
      return jsonResponse({ success: false, error: "receiptItemId and filePath are required" }, 400);
    }

    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const receiptItemId = body.receiptItemId.trim();
    const sourcePath = body.filePath.trim();
    const pathParts = sourcePath.split("/");
    const listId = pathParts[0];

    if (
      !uuidPattern.test(receiptItemId) || sourcePath.length === 0 || sourcePath.length > 1024 ||
      sourcePath.startsWith("/") || sourcePath.includes("\\") || pathParts.length < 2 ||
      pathParts.some((part) => part === "" || part === "." || part === "..") ||
      !uuidPattern.test(listId)
    ) {
      return jsonResponse({ success: false, error: "Invalid receipt item ID or file path" }, 400);
    }

    const { data: receipt, error: receiptError } = await supabase
      .from("expense_items")
      .select("id, list_id, is_receipt, receipt_storage_path")
      .eq("id", receiptItemId)
      .maybeSingle();

    if (receiptError) throw new Error("Could not verify receipt item access");
    if (!receipt || !receipt.is_receipt || receipt.list_id !== listId) {
      return jsonResponse({ success: false, error: "Receipt item not found or does not match the file list" }, 404);
    }

    const oldFilename = pathParts[pathParts.length - 1].replace(/[\u0000-\u001f\u007f]/g, "_");
    const dotIndex = oldFilename.lastIndexOf(".");
    const extension = dotIndex > 0 ? oldFilename.slice(dotIndex) : "";
    let oldStem = dotIndex > 0 ? oldFilename.slice(0, dotIndex) : oldFilename;
    const itemPrefix = `${receiptItemId}__`;
    if (oldStem.startsWith(itemPrefix)) oldStem = oldStem.slice(itemPrefix.length);

    const encoder = new TextEncoder();
    const filePrefix = `${itemPrefix}`;
    const maxSegmentBytes = 240;
    const stemBudget = maxSegmentBytes - encoder.encode(filePrefix).length - encoder.encode(extension).length;
    if (stemBudget < 1) {
      return jsonResponse({ success: false, error: "Original filename extension is too long" }, 400);
    }

    const shortenedStem = truncateUtf8(oldStem || "receipt", stemBudget) || "receipt";
    const destinationFilename = `${filePrefix}${shortenedStem}${extension}`;
    const destinationPath = `${listId}/${destinationFilename}`;

    if (receipt.receipt_storage_path && receipt.receipt_storage_path !== destinationPath) {
      return jsonResponse({
        success: false,
        receiptItemId,
        error: "A different receipt file is already linked to this item",
      }, 409);
    }

    if (sourcePath !== destinationPath) {
      const { error: moveError } = await supabase.storage
        .from("receipts")
        .move(sourcePath, destinationPath);
      if (moveError) {
        console.error("Receipt rename failed", { receiptItemId, message: moveError.message });
        return jsonResponse({ success: false, receiptItemId, error: "Could not rename receipt file" }, 502);
      }
    }

    const { error: linkError } = await supabase.rpc("set_receipt_storage_path", {
      p_expense_item_id: receiptItemId,
      p_storage_path: destinationPath,
    });

    if (linkError) {
      console.error("Receipt path database link failed", { receiptItemId, message: linkError.message });
      return jsonResponse({
        success: false,
        receiptItemId,
        storagePath: destinationPath,
        error: "File was renamed but the database link failed; retry using the returned storagePath",
      }, 500);
    }

    return jsonResponse({
      success: true,
      receiptItemId,
      storagePath: destinationPath,
    });
  } catch (err) {
    console.error("attach-receipt failed", err instanceof Error ? err.message : "unknown error");
    return jsonResponse({ success: false, error: "Receipt attachment failed" }, 500);
  }
});