import { createClient } from "npm:@supabase/supabase-js@2"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

type ReceiptItem = {
  name: string
  amountCents: number
}

type ReceiptResult = {
  storeName: string
  totalCents: number
  date: string
  items: ReceiptItem[]
  reconciliation: {
    itemsTotalCents: number
    differenceCents: number
    matches: boolean
    needsReview: boolean
  }
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function logReceiptRpcError(
  operation: string,
  receiptItemId: string,
  error: {
    code?: string
    message: string
    details?: string | null
    hint?: string | null
  }
) {
  console.error("Receipt Supabase RPC failed", {
    operation,
    receiptItemId,
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  })
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000
  let binary = ""
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}

function parseAmountCents(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value !== 0 ? value : null
  }
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    const parsed = Number(value)
    return Number.isSafeInteger(parsed) && parsed !== 0 ? parsed : null
  }
  return null
}

function getRetryAfterSeconds(response: Response, body: string): number | null {
  const retryAfter = response.headers.get("Retry-After")
  if (retryAfter) {
    const seconds = Number(retryAfter)
    if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds)

    const retryAt = Date.parse(retryAfter)
    if (Number.isFinite(retryAt)) {
      return Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
    }
  }

  const match = /try again in\s+(\d+(?:\.\d+)?)\s*s/i.exec(body)
  return match ? Math.ceil(Number(match[1])) : null
}

function createReceiptPrompt() {
  return `Lies diesen Kassenbon sorgfältig und erfasse JEDE sichtbare abrechnungsrelevante Zeile. Antworte ausschließlich mit einem validen JSON-Objekt, ohne Markdown und ohne zusätzlichen Text, in genau dieser Form:
{
  "storeName": "Geschäftsname als String",
  "totalCents": 2450,
  "date": "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
  "items": [
    { "name": "Artikelname oder Preisvorteil", "amountCents": 199 }
  ]
}

Regeln:
- Erfasse jede gekaufte Artikelzeile einzeln.
- Gib ein lesbares Datum als ISO-8601-UTC-Zeitstempel aus. Wandle Ortszeit Europe/Berlin korrekt nach UTC um. Ist das Datum nicht lesbar, gib "" zurück.
- Verrechne Rabatte direkt mit der zugehörigen Position und ergänze den Namen um den Rabattbetrag in Klammern.
- Eine Pfandrückgabe ist negativ; berechnetes Pfand ist positiv.
- Kann der Name nicht ermittelt werden, benenne die Position "unbekannt".
- Beträge sind ganzzahlige Centbeträge. 0,89 EUR ist 89, -0,34 EUR ist -34.
- Übernimm totalCents als tatsächlich ausgewiesene Endsumme des Bons.
- Nimm Zwischensummen, Endsumme, Zahlungsbetrag, Rückgeld und Steuer-Zusammenfassungen NICHT als Artikelpositionen auf.
- Erfinde keine Artikel oder Ausgleichsposten und ändere keine sichtbaren Preise.
- Falls Datum oder Geschäftsname nicht lesbar sind, gib einen leeren String zurück.`
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405)
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")
  const groqApiKey = Deno.env.get("GROQ_API_KEY")
  const authHeader = req.headers.get("Authorization")
  if (!supabaseUrl || !supabaseAnonKey || !groqApiKey) {
    console.error("Receipt processing is not configured.")
    return jsonResponse(
      { error: "Die Belegerkennung ist derzeit nicht verfügbar." },
      503
    )
  }
  if (!authHeader?.match(/^Bearer\s+\S+$/i)) {
    return jsonResponse({ error: "Authentication required" }, 401)
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { headers: { Authorization: authHeader } },
  })

  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) {
    return jsonResponse({ error: "Authentication required" }, 401)
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON" }, 400)
  }
  if (
    !isRecord(body) ||
    typeof body.receiptItemId !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(body.receiptItemId) ||
    typeof body.filePath !== "string" ||
    (body.previewOnly !== undefined && typeof body.previewOnly !== "boolean")
  ) {
    return jsonResponse(
      { error: "A valid receiptItemId and filePath are required" },
      400
    )
  }

  const receiptItemId = body.receiptItemId
  const requestedFilePath = body.filePath
  const previewOnly = body.previewOnly === true
  let processingClaimed = false

  try {
    const { data: storagePath, error: claimError } = await supabase.rpc(
      "start_receipt_processing",
      {
        p_expense_item_id: receiptItemId,
        p_preview_only: previewOnly,
      }
    )
    if (claimError) {
      logReceiptRpcError("start_receipt_processing", receiptItemId, claimError)
      return jsonResponse({ error: claimError.message }, 409)
    }
    if (typeof storagePath !== "string" || !storagePath) {
      throw new Error("The receipt has no linked storage path.")
    }
    processingClaimed = !previewOnly
    if (requestedFilePath !== storagePath) {
      if (processingClaimed) {
        const { error: retryError } = await supabase.rpc(
          "set_receipt_retry_required",
          { p_expense_item_id: receiptItemId }
        )
        if (retryError) {
          logReceiptRpcError(
            "set_receipt_retry_required after path mismatch",
            receiptItemId,
            retryError
          )
          throw new Error("Could not release the receipt processing claim.")
        }
        processingClaimed = false
      }
      return jsonResponse({ error: "Invalid receipt file path" }, 400)
    }

    const { data: file, error: downloadError } = await supabase.storage
      .from("receipts")
      .download(storagePath)
    if (downloadError || !file) {
      throw new Error("The receipt image could not be read.")
    }

    const mimeType = file.type || "image/jpeg"
    if (!mimeType.startsWith("image/")) {
      throw new Error("The receipt file must be an image.")
    }

    const base64Image = bytesToBase64(
      new Uint8Array(await file.arrayBuffer())
    )
    const model = "qwen/qwen3.8-27b"
    const providerResponse = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqApiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: createReceiptPrompt() },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${mimeType};base64,${base64Image}`,
                  },
                },
              ],
            },
          ],
          temperature: 0.1,
        }),
      }
    )

    if (!providerResponse.ok) {
      const providerError = await providerResponse.text()
      console.error("Receipt provider request failed", {
        model,
        status: providerResponse.status,
        response: providerError.slice(0, 1000),
      })
      if (!previewOnly) {
        const { error } = await supabase.rpc("set_receipt_retry_required", {
          p_expense_item_id: receiptItemId,
        })
        if (error) {
          logReceiptRpcError(
            "set_receipt_retry_required after provider failure",
            receiptItemId,
            error
          )
        }
        processingClaimed = false
      }
      const retryAfterSeconds =
        providerResponse.status === 429
          ? getRetryAfterSeconds(providerResponse, providerError)
          : null
      const errorMessage =
        providerResponse.status === 429
          ? retryAfterSeconds
            ? `Das Kontingent der Belegerkennung ist momentan ausgeschöpft. Bitte warte mindestens ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} Minute(n), bevor du es erneut versuchst.`
            : "Das Kontingent der Belegerkennung ist momentan ausgeschöpft. Bitte warte einige Minuten, bevor du es erneut versuchst."
          : "Die Belegerkennung ist vorübergehend nicht verfügbar. Dein Bild und Bon bleiben gespeichert. Bitte versuche es später erneut."
      return jsonResponse({
        status: previewOnly ? "preview" : "retry_required",
        error: errorMessage,
        retryAfterSeconds,
      })
    }

    const providerResult: unknown = await providerResponse.json()
    const firstChoice =
      isRecord(providerResult) && Array.isArray(providerResult.choices)
        ? providerResult.choices[0]
        : undefined
    const message =
      isRecord(firstChoice) && isRecord(firstChoice.message)
        ? firstChoice.message.content
        : undefined
    if (typeof message !== "string" || !message.trim()) {
      throw new Error("Receipt recognition returned no result.")
    }

    const jsonText = message
      .replace(/^\s*```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/, "")
      .trim()
    const parsed: unknown = JSON.parse(jsonText)
    if (!isRecord(parsed)) {
      throw new Error("Receipt recognition returned an invalid result.")
    }

    const totalCents = parseAmountCents(parsed.totalCents)
    const parsedStoreName =
      typeof parsed.storeName === "string" ? parsed.storeName.trim() : ""
    const storeName = parsedStoreName || "Bon"
    const date = typeof parsed.date === "string" ? parsed.date : ""
    const items = Array.isArray(parsed.items)
      ? parsed.items.flatMap((item): ReceiptItem[] => {
          if (!isRecord(item)) return []
          const amountCents = parseAmountCents(item.amountCents)
          const name =
            typeof item.name === "string" ? item.name.trim() : "Unbekannt"
          if (amountCents === null || !name) return []
          return [{ name, amountCents }]
        })
      : []

    const itemsTotalCents = items.reduce(
      (sum, item) => sum + item.amountCents,
      0
    )
    const validTotal = totalCents !== null && totalCents > 0
    const matches =
      validTotal &&
      items.length > 0 &&
      Number.isSafeInteger(itemsTotalCents) &&
      itemsTotalCents === totalCents
    const result: ReceiptResult = {
      storeName,
      totalCents: totalCents ?? 0,
      date,
      items,
      reconciliation: {
        itemsTotalCents,
        differenceCents: validTotal ? totalCents - itemsTotalCents : 0,
        matches,
        needsReview: !validTotal,
      },
    }

    console.info("Receipt analysis completed", {
      receiptItemId,
      previewOnly,
      totalCents: result.totalCents,
      itemsCount: items.length,
      itemsTotalCents,
      differenceCents: result.reconciliation.differenceCents,
      matches,
      hasStoreName: parsedStoreName.length > 0,
    })

    if (!validTotal) {
      if (!previewOnly) {
        const { error } = await supabase.rpc("set_receipt_needs_review", {
          p_expense_item_id: receiptItemId,
        })
        if (error) {
          logReceiptRpcError(
            "set_receipt_needs_review",
            receiptItemId,
            error
          )
          throw error
        }
        processingClaimed = false
      }
      return jsonResponse({
        status: previewOnly ? "preview" : "needs_review",
        error: "Der Bon-Gesamtbetrag konnte nicht sicher erkannt werden. Bitte gib ihn manuell ein.",
        result,
      })
    }

    const warnings: string[] = []
    if (!matches) {
      warnings.push(
        "Bon-Summe und Summe der erkannten Unterpositionen weichen voneinander ab."
      )
    }
    if (items.length === 0) {
      warnings.push(
        "Es konnten keine Unterpositionen erkannt werden; der erkannte Gesamtbetrag wurde gespeichert."
      )
    }
    if (!parsedStoreName) {
      warnings.push(
        "Der Geschäftsname wurde nicht erkannt; der Bon wurde unter „Bon“ gespeichert."
      )
    }
    const warning = warnings.length > 0 ? warnings.join(" ") : undefined

    if (previewOnly) {
      return jsonResponse({ status: "preview", error: warning, result })
    }

    console.info("Saving receipt analysis through Supabase", {
      receiptItemId,
      totalCents,
      itemsCount: items.length,
      itemsTotalCents,
      differenceCents: result.reconciliation.differenceCents,
      matches,
    })
    const { error: saveError } = await supabase.rpc("complete_receipt_ai", {
      p_expense_item_id: receiptItemId,
      p_name: storeName,
      p_amount_cents: totalCents,
      p_item_date: date || null,
      p_items: items,
      p_confirm_manual_override: false,
    })
    if (saveError) {
      logReceiptRpcError("complete_receipt_ai", receiptItemId, saveError)
      throw saveError
    }
    console.info("Receipt analysis saved", {
      receiptItemId,
      status: "completed_ai",
      itemsCount: items.length,
    })
    processingClaimed = false

    return jsonResponse({ status: "completed_ai", error: warning, result })
  } catch (error) {
    console.error(
      "process-receipt failed",
      {
        receiptItemId,
        previewOnly,
        message: error instanceof Error ? error.message : "unknown error",
      }
    )
    if (processingClaimed) {
      const { error: statusError } = await supabase.rpc(
        "set_receipt_retry_required",
        { p_expense_item_id: receiptItemId }
      )
      if (statusError) {
        logReceiptRpcError(
          "set_receipt_retry_required after processing failure",
          receiptItemId,
          statusError
        )
      }
    }
    return jsonResponse(
      {
        status: previewOnly ? "preview" : "retry_required",
        error: previewOnly
          ? "Der KI-Vorschlag konnte nicht erstellt werden. Dein manuell eingetragener Betrag bleibt unverändert."
          : "Die Belegerkennung konnte nicht abgeschlossen werden. Bild und Bon bleiben gespeichert. Bitte warte einige Minuten und versuche es dann erneut.",
      },
      503
    )
  }
})
