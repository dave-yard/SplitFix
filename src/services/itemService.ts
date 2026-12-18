import { FunctionsHttpError } from "@supabase/supabase-js"
import { isDevelopment } from "@/lib/consoleLogDev"
import { getSupabaseClient } from "@/lib/supabase"
import { renderReceiptPdfPages } from "@/lib/receiptPdf"
import {
  parseExpenseSplitRule,
  type ExpenseSplitRule,
} from "@/lib/expenseSplit"
import type {
  ExpenseItem,
  ExpenseItemDatabaseRow,
  ExpenseItemProcessingStatus,
  ExpenseItemTransferPair,
  ExpenseItemTransferResult,
} from "@/types/group"

export type ParsedReceipt = {
  storeName: string
  totalCents: number | null
  date: string
  items: Array<{
    name: string
    amountCents: number
  }>
  reconciliation: {
    itemsTotalCents: number
    differenceCents: number
    matches: boolean
    needsReview: boolean
  }
}

export type ReceiptProcessingResult = {
  receiptId: string
  status: ExpenseItemProcessingStatus | "preview"
  warning?: string
  proposal?: ParsedReceipt
}

export interface ExpenseItemInput {
  name: string
  amountCents: number
  paidByMemberId: string | null
  splitRule?: ExpenseSplitRule | null
  isReceipt?: boolean
  parentItemId?: string | null
  comment?: string | null
  item_date?: string | null
  syncChildrenPaidBy?: boolean
}

export type UploadAndProcessReceiptResult = {
  receiptId: string
  status: ReceiptProcessingResult["status"]
  needsReview: boolean
  warning?: string
  proposal?: ParsedReceipt
}

type ReceiptSupabaseError = {
  code?: string
  message: string
  details?: string | null
  hint?: string | null
}

function logReceiptSupabaseError(
  operation: string,
  resourceId: string,
  error: ReceiptSupabaseError,
  analysis?: ParsedReceipt
) {
  if (!isDevelopment()) return
  console.error("[receipt][supabase] RPC failed", {
    operation,
    resourceId,
    analysis: analysis
      ? {
          totalCents: analysis.totalCents,
          itemsCount: analysis.items.length,
          itemsTotalCents: analysis.reconciliation.itemsTotalCents,
          differenceCents: analysis.reconciliation.differenceCents,
          matches: analysis.reconciliation.matches,
        }
      : undefined,
    error: {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    },
  })
}

function getReceiptAnalysisWarning(proposal: ParsedReceipt) {
  if (proposal.reconciliation.matches) return undefined
  if (proposal.items.length === 0) {
    return "Es konnten keine Unterpositionen erkannt werden; der erkannte Gesamtbetrag wurde gespeichert."
  }
  return "Bon-Summe und Summe der erkannten Unterpositionen weichen voneinander ab."
}

export async function uploadAndProcessReceipt(
  listId: string,
  file: File
): Promise<UploadAndProcessReceiptResult> {
  const supabase = getSupabaseClient()
  const receiptFileType = getReceiptFileType(file)
  const pdfPages = isPdfType(receiptFileType)
    ? await renderReceiptPdfPages(file)
    : undefined
  const { data: receiptId, error: createError } = await supabase.rpc(
    "create_open_receipt_header",
    { p_list_id: listId }
  )
  if (createError) {
    logReceiptSupabaseError("create_open_receipt_header", listId, createError)
    throw createError
  }
  if (typeof receiptId !== "string") {
    throw new Error("Der Bonkopf wurde erstellt, aber seine ID fehlt.")
  }

  let storagePath: string
  let pagePaths: string[] | undefined
  try {
    storagePath = await uploadReceiptFile(
      listId,
      receiptId,
      file,
      receiptFileType
    )
    if (pdfPages) {
      pagePaths = await uploadReceiptPdfPages(listId, receiptId, pdfPages)
    }
  } catch (error) {
    throw new Error(
      "Der Bon wurde angelegt, aber die Belegdatei oder PDF-Seiten konnten nicht vollständig hochgeladen werden. Der offene Bon bleibt in der Liste erhalten; lade die Datei dort erneut hoch.",
      { cause: error }
    )
  }

  try {
    const result = await processReceipt(
      receiptId,
      false,
      storagePath,
      pagePaths
    )
    return {
      receiptId,
      status: result.status,
      needsReview: result.status === "needs_review",
      warning: result.warning,
      proposal: result.proposal,
    }
  } catch (error) {
    throw new Error(
      `Der Bon und die Belegdatei wurden gespeichert, aber die Verarbeitung ist noch offen. ${getErrorMessage(error)}`,
      { cause: error }
    )
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function getReceiptFileType(file: Blob & { name?: string }) {
  const extension = file.name?.split(".").pop()?.toLowerCase() ?? ""
  if (extension === "pdf" || file.type.toLowerCase() === "application/pdf") {
    return "application/pdf"
  }

  const inferredType =
    extension === "png"
      ? "image/png"
      : extension === "webp"
        ? "image/webp"
        : extension === "jpg" || extension === "jpeg"
          ? "image/jpeg"
          : file.type

  if (!inferredType.startsWith("image/")) {
    throw new Error("Der Beleg muss als Bilddatei oder PDF hochgeladen werden.")
  }
  return inferredType
}

function isPdfType(contentType: string) {
  return contentType === "application/pdf"
}

async function uploadReceiptFile(
  listId: string,
  receiptId: string,
  file: File,
  contentType = getReceiptFileType(file)
) {
  const supabase = getSupabaseClient()
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_")
  const storedName =
    contentType === "application/pdf" && !safeName.toLowerCase().endsWith(".pdf")
      ? `${safeName}.pdf`
      : safeName
  const storagePath = `${listId}/${receiptId}__${crypto.randomUUID()}_${storedName}`
  const { data, error } = await supabase.storage
    .from("receipts")
    .upload(storagePath, file, { contentType, upsert: false })

  if (error) throw error
  if (!data?.path) {
    throw new Error("Der Beleg wurde hochgeladen, aber der Dateipfad fehlt.")
  }

  const { error: pathError } = await supabase.rpc("set_receipt_storage_path", {
    p_expense_item_id: receiptId,
    p_storage_path: data.path,
  })
  if (pathError) {
    logReceiptSupabaseError("set_receipt_storage_path", receiptId, pathError)
    throw pathError
  }

  clearReceiptImageCache()
  return data.path
}

async function uploadReceiptPdfPages(
  listId: string,
  receiptId: string,
  pages: File[]
): Promise<string[]> {
  const supabase = getSupabaseClient()
  const paths: string[] = []
  const uploadId = crypto.randomUUID()

  for (const [index, page] of pages.entries()) {
    const path = `${listId}/${receiptId}__${uploadId}_page-${index + 1}.jpg`
    const { data, error } = await supabase.storage
      .from("receipts")
      .upload(path, page, {
        contentType: "image/jpeg",
        upsert: false,
      })
    if (error) throw error
    if (data?.path !== path) {
      throw new Error("Eine PDF-Seite wurde nicht korrekt gespeichert.")
    }
    paths.push(path)
  }

  return paths
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function parseReceiptProposal(value: unknown): ParsedReceipt | undefined {
  if (!isRecord(value) || !Array.isArray(value.items)) return undefined

  const items = value.items.flatMap((item): ParsedReceipt["items"] => {
    if (
      !isRecord(item) ||
      typeof item.name !== "string" ||
      typeof item.amountCents !== "number" ||
      !Number.isSafeInteger(item.amountCents) ||
      item.amountCents === 0
    ) {
      return []
    }
    return [{ name: item.name, amountCents: item.amountCents }]
  })
  const totalCents =
    typeof value.totalCents === "number" &&
    Number.isSafeInteger(value.totalCents) &&
    value.totalCents > 0
      ? value.totalCents
      : null
  const itemsTotalCents = items.reduce(
    (sum, item) => sum + item.amountCents,
    0
  )
  const storeName =
    typeof value.storeName === "string" ? value.storeName.trim() : ""
  const matches =
    totalCents !== null &&
    items.length > 0 &&
    Number.isSafeInteger(itemsTotalCents) &&
    itemsTotalCents === totalCents

  return {
    storeName,
    totalCents,
    date: typeof value.date === "string" ? value.date : "",
    items,
    reconciliation: {
      itemsTotalCents,
      differenceCents:
        totalCents === null ? 0 : totalCents - itemsTotalCents,
      matches,
      needsReview: totalCents === null,
    },
  }
}

async function processReceipt(
  receiptId: string,
  previewOnly = false,
  filePath?: string,
  pagePaths?: string[]
): Promise<ReceiptProcessingResult> {
  const resolvedFilePath =
    filePath ?? (await getReceiptStoragePath(receiptId))
  const { data, error } = await getSupabaseClient().functions.invoke(
    "process-receipt",
    {
      body: {
        receiptItemId: receiptId,
        filePath: resolvedFilePath,
        previewOnly,
        ...(pagePaths ? { pagePaths } : {}),
      },
    }
  )
  if (error) {
    if (error instanceof FunctionsHttpError) {
      let responseError: string | undefined
      try {
        const body: unknown = await error.context.clone().json()
        if (isRecord(body) && typeof body.error === "string") {
          responseError = body.error
        }
      } catch {
        responseError = undefined
      }
      if (isDevelopment()) {
        console.error("[receipt][edge] request failed", {
          receiptId,
          previewOnly,
          httpStatus: error.context.status,
          sbErrorCode: error.context.headers.get("sb-error-code"),
          error: responseError ?? error.message,
        })
      }
    } else if (isDevelopment()) {
      console.error("[receipt][edge] request failed", {
        receiptId,
        previewOnly,
        error: getErrorMessage(error),
      })
    }
    throw error
  }
  if (!isRecord(data) || typeof data.status !== "string") {
    if (isDevelopment()) {
      console.error("[receipt][edge] invalid response contract", {
        receiptId,
        previewOnly,
        responseKeys: isRecord(data) ? Object.keys(data) : [],
      })
    }
    throw new Error(
      "Die Belegerkennung liefert ein veraltetes Antwortformat. Bitte die Supabase-Function process-receipt aktualisieren."
    )
  }

  const statuses: Array<ExpenseItemProcessingStatus | "preview"> = [
    "pending_upload",
    "uploaded",
    "processing",
    "retry_required",
    "needs_review",
    "completed",
    "completed_manual",
    "completed_ai",
    "preview",
  ]
  if (!statuses.includes(data.status as ExpenseItemProcessingStatus | "preview")) {
    throw new Error("Die Belegerkennung hat einen ungültigen Status geliefert.")
  }

  const result: ReceiptProcessingResult = {
    receiptId,
    status: data.status as ExpenseItemProcessingStatus | "preview",
    warning: typeof data.error === "string" ? data.error : undefined,
    proposal: parseReceiptProposal(data.result),
  }

  if (isDevelopment()) {
    console.info("[receipt][analysis] response", {
      receiptId,
      previewOnly,
      status: result.status,
      warning: result.warning,
      totalCents: result.proposal?.totalCents,
      itemsCount: result.proposal?.items.length ?? 0,
      itemsTotalCents: result.proposal?.reconciliation.itemsTotalCents,
      differenceCents: result.proposal?.reconciliation.differenceCents,
      matches: result.proposal?.reconciliation.matches,
    })
  }

  if (
    !previewOnly &&
    result.status === "needs_review" &&
    result.proposal?.totalCents !== null &&
    result.proposal?.totalCents !== undefined
  ) {
    if (isDevelopment()) {
      console.warn("[receipt][analysis] auto-finalizing recognized amount", {
        receiptId,
        totalCents: result.proposal.totalCents,
        itemsCount: result.proposal.items.length,
        itemsTotalCents: result.proposal.reconciliation.itemsTotalCents,
        differenceCents: result.proposal.reconciliation.differenceCents,
        matches: result.proposal.reconciliation.matches,
      })
    }
    await saveReceiptAiResult(receiptId, result.proposal, false)
    return {
      ...result,
      status: "completed_ai",
      warning: getReceiptAnalysisWarning(result.proposal),
    }
  }

  return result
}

async function getReceiptStoragePath(receiptId: string): Promise<string> {
  const { data, error } = await getSupabaseClient()
    .from("expense_items")
    .select("receipt_storage_path")
    .eq("id", receiptId)
    .single()

  if (error) {
    logReceiptSupabaseError("read receipt_storage_path", receiptId, error)
    throw error
  }
  if (typeof data?.receipt_storage_path !== "string") {
    throw new Error("Für diesen Bon ist keine Belegdatei gespeichert.")
  }
  return data.receipt_storage_path
}

export async function uploadReceiptForExistingItem(
  listId: string,
  receiptId: string,
  file: File
) {
  const fileType = getReceiptFileType(file)
  if (isPdfType(fileType)) {
    await renderReceiptPdfPages(file)
  }
  await uploadReceiptFile(listId, receiptId, file, fileType)
}

export async function retryReceiptProcessing(
  receiptId: string,
  previewOnly = false
) {
  const filePath = await getReceiptStoragePath(receiptId)
  if (!filePath.toLowerCase().endsWith(".pdf")) {
    return processReceipt(receiptId, previewOnly, filePath)
  }

  const listId = filePath.split("/")[0]
  if (!listId) {
    throw new Error("Der Belegpfad enthält keine Listen-ID.")
  }
  const { data: pdfFile, error } = await getSupabaseClient()
    .storage.from("receipts")
    .download(filePath)
  if (error) throw error
  if (!pdfFile) {
    throw new Error("Die gespeicherte PDF-Datei konnte nicht geladen werden.")
  }
  const pages = await renderReceiptPdfPages(pdfFile)
  const pagePaths = await uploadReceiptPdfPages(listId, receiptId, pages)
  return processReceipt(receiptId, previewOnly, filePath, pagePaths)
}

export async function completeReceiptManually(
  receiptId: string,
  amountCents: number
) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error("Der Betrag muss größer als 0 sein.")
  }

  const { error } = await getSupabaseClient().rpc("complete_receipt_manually", {
    p_expense_item_id: receiptId,
    p_amount_cents: amountCents,
  })
  if (error) {
    logReceiptSupabaseError("complete_receipt_manually", receiptId, error)
    throw error
  }
}

async function saveReceiptAiResult(
  receiptId: string,
  proposal: ParsedReceipt,
  confirmManualOverride: boolean
) {
  if (
    !proposal.totalCents ||
    proposal.totalCents <= 0
  ) {
    throw new Error("Der KI-Vorschlag enthält keinen gültigen Gesamtbetrag.")
  }

  const analysis = {
    totalCents: proposal.totalCents,
    itemsCount: proposal.items.length,
    itemsTotalCents: proposal.reconciliation.itemsTotalCents,
    differenceCents: proposal.reconciliation.differenceCents,
    matches: proposal.reconciliation.matches,
  }
  if (isDevelopment()) {
    console.info("[receipt][supabase] complete_receipt_ai request", {
      receiptId,
      ...analysis,
      confirmManualOverride,
    })
  }

  const { error } = await getSupabaseClient().rpc("complete_receipt_ai", {
    p_expense_item_id: receiptId,
    p_name: proposal.storeName || "Bon",
    p_amount_cents: proposal.totalCents,
    p_item_date: proposal.date || null,
    p_items: proposal.items,
    p_confirm_manual_override: confirmManualOverride,
  })
  if (error) {
    logReceiptSupabaseError("complete_receipt_ai", receiptId, error, proposal)
    throw error
  }
  if (isDevelopment()) {
    console.info("[receipt][supabase] complete_receipt_ai saved", {
      receiptId,
      ...analysis,
      confirmManualOverride,
    })
  }
}

export async function completeReceiptWithAiProposal(
  receiptId: string,
  proposal: ParsedReceipt
) {
  return saveReceiptAiResult(receiptId, proposal, true)
}

async function setExpenseItemDate(itemId: string, itemDateStr: string) {
  // Prüfen, ob es bereits ein ISO-String ist oder noch konvertiert werden muss
  const itemISOdate =
    itemDateStr.includes("T") || itemDateStr.includes("-")
      ? itemDateStr
      : germanToIsoDateTime(itemDateStr)

  if (!itemISOdate) {
    throw new Error("Ungültiges Datum für setExpenseItemDate")
  }

  const { error } = await getSupabaseClient().rpc("set_expense_item_date", {
    p_item_id: itemId,
    p_date: itemISOdate,
  })

  if (error) {
    throw error
  }
}

function readString(row: Record<string, unknown>, key: string): string {
  const value = row[key]

  if (typeof value === "string") {
    return value
  }

  if (value === undefined || value === null) {
    throw new Error(
      `In der Positionsantwort fehlt ein gültiger Wert für "${key}".`
    )
  }

  // Wenn es kein String ist, aber in ein Datum/String umgewandelt werden soll:
  // Hier erzwingen wir die Umwandlung zu string/number für den Konstruktor
  if (
    value instanceof Date ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return new Date(value).toISOString()
  }

  // Fallback, falls es ein unerwartetes Objekt ist (z. B. {}):
  return String(value)
}

function readInteger(row: Record<string, unknown>, key: string) {
  const value = row[key]
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error(`Der Wert "${key}" in der Positionsantwort ist ungültig.`)
  }

  return value
}

export type ExpenseItemTransferTarget =
  | { targetListId: string; newListName?: never }
  | { targetListId?: never; newListName: string }

export async function transferExpenseItemToList(
  sourceItemId: string,
  target: ExpenseItemTransferTarget
): Promise<ExpenseItemTransferResult> {
  const targetListId = target.targetListId ?? null
  const newListName = target.newListName?.trim() || null
  if (Boolean(targetListId) === Boolean(newListName)) {
    throw new Error("Bitte genau eine Zielliste für den Übertrag auswählen.")
  }

  const { data, error } = await getSupabaseClient().rpc(
    "transfer_expense_item_to_list",
    {
      p_source_item_id: sourceItemId,
      p_target_list_id: targetListId,
      p_new_list_name: newListName,
    }
  )

  if (error) {
    throw error
  }

  const result = Array.isArray(data) ? data[0] : data
  if (
    !isRecord(result) ||
    typeof result.transfer_id !== "string" ||
    typeof result.offset_root_item_id !== "string" ||
    typeof result.target_root_item_id !== "string"
  ) {
    throw new Error("Die Übertragung lieferte keine gültigen Positions-IDs.")
  }

  return {
    transferId: result.transfer_id,
    offsetRootItemId: result.offset_root_item_id,
    targetRootItemId: result.target_root_item_id,
  }
}

export async function getExpenseItemTransferPairs(
  itemIds: string[]
): Promise<ExpenseItemTransferPair[]> {
  const uniqueIds = [...new Set(itemIds.filter(Boolean))]
  if (uniqueIds.length === 0) {
    return []
  }

  const batchSize = 20
  const batches: string[][] = []
  for (let index = 0; index < uniqueIds.length; index += batchSize) {
    batches.push(uniqueIds.slice(index, index + batchSize))
  }

  const records: Record<string, unknown>[] = []
  for (const batch of batches) {
    const idFilter = batch.join(",")
    const { data, error } = await getSupabaseClient()
      .from("expense_item_transfer_pairs")
      .select(
        "transfer_id, source_item_id, offset_item_id, target_item_id, is_root"
      )
      .or(
        `source_item_id.in.(${idFilter}),offset_item_id.in.(${idFilter}),target_item_id.in.(${idFilter})`
      )

    if (error) {
      throw error
    }
    if (!Array.isArray(data) || !data.every(isRecord)) {
      throw new Error(
        "Supabase hat Übertragungsverknüpfungen in einem unerwarteten Format geliefert."
      )
    }
    records.push(...data)
  }

  const uniqueRecords = new Map<string, Record<string, unknown>>()
  for (const record of records) {
    const key = [
      record.transfer_id,
      record.source_item_id,
      record.offset_item_id,
      record.target_item_id,
      record.is_root,
    ].join("|")
    uniqueRecords.set(key, record)
  }

  return [...uniqueRecords.values()].map((record) => {
    if (typeof record.is_root !== "boolean") {
      throw new Error(
        'Der Wert "is_root" in der Übertragungsantwort ist ungültig.'
      )
    }

    return {
      transferId: readString(record, "transfer_id"),
      sourceItemId: readString(record, "source_item_id"),
      offsetItemId: readString(record, "offset_item_id"),
      targetItemId: readString(record, "target_item_id"),
      isRoot: record.is_root,
    }
  })
}

export async function getExpenseItems(listId: string): Promise<ExpenseItem[]> {
  const { data, error } = await getSupabaseClient()
    .from("expense_items")
    .select(
      "id, list_id, name, amount_cents, paid_by_member_id, is_payer_allocation, is_receipt, processing_status, parent_item_id, comment, item_date, created_at, updated_at, receipt_retry_started_at"
    )
    .eq("list_id", listId)

  if (error) {
    throw error
  }

  if (!Array.isArray(data) || !data.every(isRecord)) {
    throw new Error(
      "Supabase hat Positionen in einem unerwarteten Format geliefert."
    )
  }

  const items = data.map((row) => {
    const databaseRow = row as ExpenseItemDatabaseRow
    const isReceipt = databaseRow.is_receipt === true
    const processingStatus = readProcessingStatus(
      databaseRow.processing_status
    )
    const parentItemId =
      typeof databaseRow.parent_item_id === "string"
        ? databaseRow.parent_item_id
        : null
    const paidByMemberId =
      databaseRow.paid_by_member_id === null && isReceipt && !parentItemId
        ? null
        : readString(row, "paid_by_member_id")

    return {
      id: readString(row, "id"),
      listId: readString(row, "list_id"),
      name: readString(row, "name"),
      amountCents: readInteger(row, "amount_cents"),
      paidByMemberId,
      isPayerAllocation: databaseRow.is_payer_allocation === true,
      isReceipt,
      processingStatus,
      parentItemId,
      comment:
        typeof databaseRow.comment === "string" ? databaseRow.comment : null,
      item_date: readString(row, "item_date"),
      createdAt: readString(row, "created_at"),
      updatedAt:
        typeof row.updated_at === "string"
          ? row.updated_at
          : readString(row, "created_at"),
      receiptRetryStartedAt:
        typeof row.receipt_retry_started_at === "string"
          ? row.receipt_retry_started_at
          : undefined,
    }
  })

  let rules: Record<string, ExpenseSplitRule> = {}
  try {
    rules = await getExpenseListSplitRules(listId)
  } catch {
    // Bei Fehlern beim Laden der Regeln wird ohne die Spezialsortierung fortgefahren.
  }

  function readProcessingStatus(value: unknown): ExpenseItemProcessingStatus {
    if (value === undefined) return "completed"
    const statuses: ExpenseItemProcessingStatus[] = [
      "pending_upload",
      "uploaded",
      "processing",
      "retry_required",
      "needs_review",
      "completed",
      "completed_manual",
      "completed_ai",
    ]
    if (
      typeof value !== "string" ||
      !statuses.includes(value as ExpenseItemProcessingStatus)
    ) {
      throw new Error("Supabase hat einen unbekannten Bonstatus geliefert.")
    }
    return value as ExpenseItemProcessingStatus
  }

  // 1. Hauptpositionen: Neuestes Rechnungsdatum zuerst; bei gleichem Datum neueste Uhrzeit zuerst
  const topLevelItems = items
    .filter((item) => !item.parentItemId)
    .sort((a, b) => {
      const rawDateA = a.item_date || a.createdAt || ""
      const rawDateB = b.item_date || b.createdAt || ""


      const dateStrA =
        rawDateA.length === 10 ? `${rawDateA}T00:00:00Z` : rawDateA
      const dateStrB =
        rawDateB.length === 10 ? `${rawDateB}T00:00:00Z` : rawDateB


      if (dateStrA !== dateStrB) {
        return dateStrB.localeCompare(dateStrA)
      }
      return b.createdAt.localeCompare(a.createdAt)
    })

  // 2. Unterpositionen: Zuweisung ("Komplett bezahlt") vor Rest, danach chronologisch
  const childItems = items
    .filter((item) => Boolean(item.parentItemId))
    .sort((a, b) => {
      const ruleA = rules[a.id]
      const ruleB = rules[b.id]

      const assignedA = getCompletelyAssignedMemberId(ruleA, a.amountCents)
      const assignedB = getCompletelyAssignedMemberId(ruleB, b.amountCents)

      if (assignedA && !assignedB) return -1
      if (!assignedA && assignedB) return 1

      if (assignedA && assignedB && assignedA !== assignedB) {
        return assignedA.localeCompare(assignedB)
      }

      return a.createdAt.localeCompare(b.createdAt)
    })

  return [...topLevelItems, ...childItems]
}

/**
 * Ermittelt die ID des Mitglieds, wenn eine Aufteilungsregel die Kosten zu 100%
 * einer einzelnen Person zuweist. Ansonsten null.
 */
export function getCompletelyAssignedMemberId(
  rule: ExpenseSplitRule | undefined,
  amountCents: number
): string | null {
  if (!rule) return null

  switch (rule.mode) {
    case "complete":
      return rule.memberId
    case "percentage": {
      // Eine Person hat 100% (10000 Basispunkte)
      const fullShare = rule.shares.find((s) => s.basisPoints === 10000)
      return fullShare ? fullShare.memberId : null
    }
    case "fixed": {
      // Eine Person trägt den exakten Gesamtbetrag
      const fullShare = rule.shares.find((s) => s.amountCents === amountCents)
      return fullShare ? fullShare.memberId : null
    }
    default:
      return null
  }
}

export async function createExpenseItem(
  listId: string,
  input: ExpenseItemInput
): Promise<string> {
  consoleLogDev("##### createExpenseItem")
  consoleLogDev(input.item_date)

  const isReceiptHead = input.isReceipt === true && !input.parentItemId
  if (!isReceiptHead && !input.paidByMemberId) {
    throw new Error("Bitte auswählen, wer bezahlt hat.")
  }

  const { data, error } = await getSupabaseClient().rpc(
    "create_expense_item_hierarchical",
    {
      p_list_id: listId,
      p_name: input.name,
      p_amount_cents: input.amountCents,
      p_paid_by_member_id: input.paidByMemberId,
      p_split_rule: input.splitRule ?? null,
      p_is_receipt: input.isReceipt ?? false,
      p_item_date: input.item_date ?? null,
      p_parent_item_id: input.parentItemId ?? null,
    }
  )

  if (error) {
    throw error
  }
  if (typeof data !== "string") {
    throw new Error("Die Position wurde erstellt, aber ihre ID fehlt.")
  }
  if (input.item_date) {
    await setExpenseItemDate(data, input.item_date)
  }

  return data
}

export async function updateExpenseItem(
  itemId: string,
  input: ExpenseItemInput
): Promise<void> {
  consoleLogDev("item_date", input.item_date)

  // input.item_date ist hier bereits der ISO-String aus dem Frontend!
  const itemIsoDate = input.item_date ?? null
  consoleLogDev("updateExpenseItem", itemIsoDate)

  const isReceiptHead = input.isReceipt === true && !input.parentItemId
  if (!isReceiptHead && !input.paidByMemberId) {
    throw new Error("Bitte auswählen, wer bezahlt hat.")
  }

  const { error } = await getSupabaseClient().rpc(
    "update_expense_item_hierarchical",
    {
      p_item_id: itemId,
      p_name: input.name,
      p_amount_cents: input.amountCents,
      p_paid_by_member_id: input.paidByMemberId,
      p_split_rule: input.splitRule ?? null,
      p_is_receipt: input.isReceipt ?? false,
      p_item_date: itemIsoDate,
      p_sync_children_paid_by:
        input.syncChildrenPaidBy ??
        (isReceiptHead ? input.paidByMemberId !== null : true),
      p_comment: input.comment ?? null,
    }
  )

  if (error) {
    throw error
  }
  if (input.item_date) {
    await setExpenseItemDate(itemId, input.item_date)
  }
}

export async function splitExpenseItem(itemId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc("split_expense_item", {
    p_item_id: itemId,
  })

  if (error) {
    throw error
  }
}

export function germanToIsoDateTime(
  germanDateStr?: string | null
): string | null {
  if (!germanDateStr || typeof germanDateStr !== "string") return null

  // Erwartet Format: "DD.MM.YYYY HH:mm" oder "DD.MM.YYYY"
  const parts = germanDateStr.trim().split(" ")
  const datePart = parts[0]
  const timePart = parts[1] ?? "00:00"

  if (!datePart) return null

  const dateSplits = datePart.split(".").map(Number)
  const timeSplits = timePart.split(":").map(Number)

  const day = dateSplits[0]
  const month = dateSplits[1]
  const year = dateSplits[2]
  const hours = timeSplits[0] ?? 0
  const minutes = timeSplits[1] ?? 0

  if (day === undefined || month === undefined || year === undefined)
    return null
  if (
    day < 1 ||
    day > 31 ||
    month < 1 ||
    month > 12 ||
    year < 1 ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  )
    return null

  // Erstelle ein Date-Objekt in der lokalen Zeitzone des Browsers
  const localDate = new Date(year, month - 1, day, hours, minutes, 0)

  // Prüfen, ob das Datum gültig ist
  if (
    isNaN(localDate.getTime()) ||
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day ||
    localDate.getHours() !== hours ||
    localDate.getMinutes() !== minutes
  )
    return null

  // Gibt einen sauberen ISO-String zurück, der die lokale Zeit korrekt nach UTC wandelt
  return localDate.toISOString()
}

export async function getExpenseItemSplitRule(
  itemId: string
): Promise<ExpenseSplitRule> {
  const { data, error } = await getSupabaseClient().rpc("get_item_split_rule", {
    p_item_id: itemId,
  })

  if (error) {
    throw error
  }

  return parseExpenseSplitRule(data)
}

export async function getExpenseListMemberNames(
  listId: string
): Promise<Record<string, string>> {
  const { data, error } = await getSupabaseClient().rpc(
    "get_list_member_names",
    { p_list_id: listId }
  )

  if (error) {
    throw error
  }
  if (!Array.isArray(data) || !data.every(isRecord)) {
    throw new Error(
      "Supabase hat Mitgliedsnamen in einem unerwarteten Format geliefert."
    )
  }

  return Object.fromEntries(
    data.map((row) => [
      readString(row, "member_id"),
      readString(row, "display_name"),
    ])
  )
}

export async function getExpenseListSplitRules(
  listId: string
): Promise<Record<string, ExpenseSplitRule>> {
  const { data, error } = await getSupabaseClient().rpc(
    "get_list_split_rules",
    {
      p_list_id: listId,
    }
  )

  if (error) {
    throw error
  }
  if (!Array.isArray(data) || !data.every(isRecord)) {
    throw new Error(
      "Supabase hat Aufteilungen in einem unerwarteten Format geliefert."
    )
  }

  return Object.fromEntries(
    data.map((row) => [
      readString(row, "item_id"),
      parseExpenseSplitRule(row.split_rule),
    ])
  )
}

export async function deleteExpenseItem(itemId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc("delete_expense_item", {
    p_item_id: itemId,
  })

  if (error) {
    throw error
  }
}

export interface ReceiptImageResult {
  url: string
  isPdf: boolean
}

const receiptImageCache = new Map<string, Promise<ReceiptImageResult | null>>()

export async function getReceiptImage(
  expenseItemId: string,
  forceRefresh = false
): Promise<ReceiptImageResult | null> {
  if (!expenseItemId) return null

  if (forceRefresh) {
    receiptImageCache.delete(expenseItemId)
  }

  if (receiptImageCache.has(expenseItemId)) {
    return receiptImageCache.get(expenseItemId)!
  }

  const fetchPromise = (async () => {
    const supabase = getSupabaseClient()
    try {
      const { data, error } = await supabase.functions.invoke(
        "get-receipt-image",
        {
          body: { item_id: expenseItemId },
        }
      )

      if (error) {
        const response = (error as { context?: Response }).context
        if (response?.status === 404) return null
        throw new Error("Die Belegdatei konnte nicht geladen werden.", {
          cause: error,
        })
      }

      if (!data) return null

      let url: string | null = null
      let contentType: string | null = null

      if (typeof data === "string" && data.trim()) {
        url = data.trim()
      } else if (typeof data === "object" && data !== null) {
        const record = data as Record<string, unknown>

        const findString = (values: unknown[]): string | null => {
          const value = values.find(
            (candidate): candidate is string =>
              typeof candidate === "string" && candidate.trim().length > 0
          )
          return value?.trim() ?? null
        }

        url = findString([
          record.url,
          record.signedUrl,
          record.signed_url,
          record.publicUrl,
          record.public_url,
          record.data,
        ])

        if (typeof record.contentType === "string") {
          contentType = record.contentType
        } else if (typeof record.content_type === "string") {
          contentType = record.content_type
        }

        if (record.data && typeof record.data === "object") {
          const nested = record.data as Record<string, unknown>

          url ??= findString([
            nested.url,
            nested.signedUrl,
            nested.signed_url,
            nested.publicUrl,
            nested.public_url,
          ])

          if (!contentType && typeof nested.contentType === "string") {
            contentType = nested.contentType
          } else if (!contentType && typeof nested.content_type === "string") {
            contentType = nested.content_type
          }
        }
      }

      if (!url) return null

      const cleanUrl = url.split("?")[0].toLowerCase()
      const isPdf =
        Boolean(contentType?.toLowerCase().includes("pdf")) ||
        cleanUrl.endsWith(".pdf")

      return { url, isPdf }
    } catch (error) {
      throw new Error("Die Belegdatei konnte nicht geladen werden.", {
        cause: error,
      })
    }
  })()

  receiptImageCache.set(expenseItemId, fetchPromise)

  try {
    const result = await fetchPromise
    if (!result && receiptImageCache.get(expenseItemId) === fetchPromise) {
      receiptImageCache.delete(expenseItemId)
    }
    return result
  } catch (error) {
    if (receiptImageCache.get(expenseItemId) === fetchPromise) {
      receiptImageCache.delete(expenseItemId)
    }
    throw error
  }
}

export function clearReceiptImageCache() {
  receiptImageCache.clear()
}
