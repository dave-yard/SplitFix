import { beforeEach, describe, expect, it, vi } from "vitest"
import { getSupabaseClient } from "@/lib/supabase"
import {
  clearReceiptImageCache,
  completeReceiptWithAiProposal,
  completeReceiptManually,
  createExpenseItem,
  deleteExpenseItem,
  getExpenseItems,
  getCompletelyAssignedMemberId,
  getExpenseItemSplitRule,
  getExpenseItemTransferPairs,
  getExpenseListMemberNames,
  getExpenseListSplitRules,
  getReceiptImage,
  germanToIsoDateTime,
  retryReceiptProcessing,
  splitExpenseItem,
  uploadAndProcessReceipt,
  uploadReceiptForExistingItem,
  transferExpenseItemToList,
  updateExpenseItem,
} from "./itemService"

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: vi.fn(),
}))

vi.mock("@/lib/receiptPdf", () => ({
  renderReceiptPdfPages: vi.fn(async () => [
    new File(["page 1"], "receipt-page-1.jpg", { type: "image/jpeg" }),
    new File(["page 2"], "receipt-page-2.jpg", { type: "image/jpeg" }),
  ]),
}))

const query = {
  select: vi.fn(),
  eq: vi.fn(),
  order: vi.fn(),
  or: vi.fn(),
  single: vi.fn(),
  then: vi.fn(),
}
const from = vi.fn()
const rpc = vi.fn()
const invoke = vi.fn()
const storageBucket = { upload: vi.fn(), remove: vi.fn(), download: vi.fn() }
const storage = { from: vi.fn(() => storageBucket) }

const input = {
  name: "Socken",
  amountCents: 500,
  paidByMemberId: "member-1",
  item_date: "2026-01-03T00:13:00.000Z",
}

function mockRows(rows: Record<string, unknown>[]) {
  query.then.mockImplementation(
    (resolve: (value: { data: typeof rows; error: null }) => unknown) =>
      Promise.resolve({ data: rows, error: null }).then(resolve)
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  clearReceiptImageCache()
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.order.mockReturnValue(query)
  query.or.mockReturnValue(query)
  query.single.mockResolvedValue({
    data: { receipt_storage_path: "list-1/receipt-1__receipt.jpg" },
    error: null,
  })
  from.mockReturnValue(query)
  invoke.mockResolvedValue({ data: null, error: null })
  storageBucket.upload.mockImplementation(async (path: string) => ({
    data: { path },
    error: null,
  }))
  storageBucket.download.mockResolvedValue({
    data: new Blob(["pdf"], { type: "application/pdf" }),
    error: null,
  })
  vi.mocked(getSupabaseClient).mockReturnValue({
    from,
    rpc,
    storage,
    functions: { invoke },
  } as never)
  rpc.mockResolvedValue({ data: "item-id", error: null })
})

describe("itemService", () => {
  it("transfers an item to exactly one selected or newly named list", async () => {
    rpc.mockResolvedValue({
      data: {
        transfer_id: "transfer-1",
        offset_root_item_id: "offset-1",
        target_root_item_id: "target-1",
      },
      error: null,
    })

    await expect(
      transferExpenseItemToList("source-1", { targetListId: "target-list" })
    ).resolves.toEqual({
      transferId: "transfer-1",
      offsetRootItemId: "offset-1",
      targetRootItemId: "target-1",
    })
    expect(rpc).toHaveBeenCalledWith("transfer_expense_item_to_list", {
      p_source_item_id: "source-1",
      p_target_list_id: "target-list",
      p_new_list_name: null,
    })

    await transferExpenseItemToList("source-1", { newListName: "  Später  " })
    expect(rpc).toHaveBeenLastCalledWith("transfer_expense_item_to_list", {
      p_source_item_id: "source-1",
      p_target_list_id: null,
      p_new_list_name: "Später",
    })
  })

  it("rejects a transfer target when neither or both target parameters are set", async () => {
    await expect(
      transferExpenseItemToList("source-1", {
        targetListId: "target-list",
        newListName: "New list",
      } as never)
    ).rejects.toThrow("genau eine Zielliste")
    await expect(
      transferExpenseItemToList("source-1", { newListName: " " })
    ).rejects.toThrow("genau eine Zielliste")
    expect(rpc).not.toHaveBeenCalled()
  })

  it("loads transfer relationships by linked item IDs", async () => {
    mockRows([
      {
        transfer_id: "transfer-1",
        source_item_id: "source-1",
        offset_item_id: "offset-1",
        target_item_id: "target-1",
        is_root: true,
      },
    ])

    await expect(
      getExpenseItemTransferPairs(["offset-1", "offset-1"])
    ).resolves.toEqual([
      {
        transferId: "transfer-1",
        sourceItemId: "source-1",
        offsetItemId: "offset-1",
        targetItemId: "target-1",
        isRoot: true,
      },
    ])
    expect(from).toHaveBeenCalledWith("expense_item_transfer_pairs")
    expect(query.or).toHaveBeenCalledWith(
      "source_item_id.in.(offset-1),offset_item_id.in.(offset-1),target_item_id.in.(offset-1)"
    )
  })

  it("loads transfer relationships in bounded batches", async () => {
    mockRows([
      {
        transfer_id: "transfer-1",
        source_item_id: "source-1",
        offset_item_id: "offset-1",
        target_item_id: "target-1",
        is_root: true,
      },
    ])
    const itemIds = Array.from({ length: 21 }, (_, index) => `item-${index}`)

    await expect(getExpenseItemTransferPairs(itemIds)).resolves.toHaveLength(1)
    expect(query.or).toHaveBeenCalledTimes(2)
    expect(query.or.mock.calls[0][0]).toContain("item-19")
    expect(query.or.mock.calls[1][0]).toContain("item-20")
  })

  it("rejects an invalid transfer response", async () => {
    rpc.mockResolvedValue({
      data: { transfer_id: "transfer-1" },
      error: null,
    })

    await expect(
      transferExpenseItemToList("source-1", { targetListId: "target-list" })
    ).rejects.toThrow("gültigen Positions-IDs")
  })

  it("splits an expense item through the database RPC", async () => {
    rpc.mockResolvedValue({ data: undefined, error: null })

    await expect(splitExpenseItem("item-1")).resolves.toBeUndefined()
    expect(rpc).toHaveBeenCalledWith("split_expense_item", {
      p_item_id: "item-1",
    })
  })

  it("surfaces errors from the split expense item RPC", async () => {
    const error = new Error("split failed")
    rpc.mockResolvedValue({ data: null, error })

    await expect(splitExpenseItem("item-1")).rejects.toBe(error)
  })

  it("reads items of a list and maps them to camelCase", async () => {
    mockRows([
      {
        id: "item-1",
        list_id: "list-1",
        name: "Socken",
        amount_cents: 500,
        paid_by_member_id: "member-1",
        comment: "Zum Nachfragen",
        item_date: "2026-10-26T10:00:00.000Z",
        created_at: "2026-10-26T10:00:00.000Z",
        receipt_retry_started_at: "2026-10-26T10:02:00.000Z",
      },
    ])

    const items = await getExpenseItems("list-1")

    expect(from).toHaveBeenCalledWith("expense_items")
    expect(query.select).toHaveBeenCalledWith(
      "id, list_id, name, amount_cents, paid_by_member_id, is_payer_allocation, is_receipt, processing_status, parent_item_id, comment, item_date, created_at, updated_at, receipt_retry_started_at"
    )
    expect(query.eq).toHaveBeenCalledWith("list_id", "list-1")
    expect(items).toEqual([
      {
        id: "item-1",
        listId: "list-1",
        name: "Socken",
        amountCents: 500,
        paidByMemberId: "member-1",
        isPayerAllocation: false,
        isReceipt: false,
        processingStatus: "completed",
        parentItemId: null,
        comment: "Zum Nachfragen",
        item_date: "2026-10-26T10:00:00.000Z",
        createdAt: "2026-10-26T10:00:00.000Z",
        updatedAt: "2026-10-26T10:00:00.000Z",
        receiptRetryStartedAt: "2026-10-26T10:02:00.000Z",
      },
    ])
  })

  it("rejects an amount that is not a whole number of cents", async () => {
    mockRows([
      {
        id: "item-1",
        list_id: "list-1",
        name: "Socken",
        amount_cents: 5.5,
        paid_by_member_id: "member-1",
        created_at: "2026-10-26T10:00:00.000Z",
      },
    ])

    await expect(getExpenseItems("list-1")).rejects.toThrow("amount_cents")
  })

  it("reads a zero-amount open receipt but rejects a payerless child", async () => {
    const receipt = {
      id: "receipt",
      list_id: "list-1",
      name: "Bon",
      amount_cents: 0,
      paid_by_member_id: null,
      is_receipt: true,
      processing_status: "needs_review",
      parent_item_id: null,
      item_date: "2026-10-26T10:00:00.000Z",
      created_at: "2026-10-26T10:00:00.000Z",
    }
    mockRows([receipt])
    await expect(getExpenseItems("list-1")).resolves.toEqual([
      expect.objectContaining({
        paidByMemberId: null,
        isReceipt: true,
        processingStatus: "needs_review",
      }),
    ])

    mockRows([
      { ...receipt, id: "child", is_receipt: false, parent_item_id: "receipt" },
    ])
    await expect(getExpenseItems("list-1")).rejects.toThrow("paid_by_member_id")
  })

  it("rejects an unknown processing status from the database", async () => {
    mockRows([
      {
        id: "receipt",
        list_id: "list-1",
        name: "Bon",
        amount_cents: 0,
        paid_by_member_id: null,
        is_receipt: true,
        processing_status: "unexpected_status",
        parent_item_id: null,
        item_date: "2026-10-26T10:00:00.000Z",
        created_at: "2026-10-26T10:00:00.000Z",
      },
    ])

    await expect(getExpenseItems("list-1")).rejects.toThrow(
      "unbekannten Bonstatus"
    )
  })

  it("retries processing and manually completes the same receipt ID", async () => {
    invoke.mockResolvedValue({
      data: { status: "retry_required", error: "Bitte später versuchen." },
      error: null,
    })

    rpc.mockResolvedValue({ data: null, error: null })

    await expect(retryReceiptProcessing("receipt-1")).resolves.toMatchObject({
      receiptId: "receipt-1",
      status: "retry_required",
    })

    await completeReceiptManually("receipt-1", 2450)

    expect(invoke).toHaveBeenCalledWith("process-receipt", {
      body: {
        receiptItemId: "receipt-1",
        filePath: "list-1/receipt-1__receipt.jpg",
        previewOnly: false,
      },
    })
    expect(rpc).toHaveBeenCalledWith("complete_receipt_manually", {
      p_expense_item_id: "receipt-1",
      p_amount_cents: 2450,
    })
    expect(rpc).not.toHaveBeenCalledWith(
      "create_expense_item_hierarchical",
      expect.anything()
    )
  })

  it("rejects invalid manual receipt amounts", async () => {
    await expect(
      completeReceiptManually("receipt-1", 0)
    ).rejects.toThrow("größer als 0")
    await expect(
      completeReceiptManually("receipt-1", 12.5)
    ).rejects.toThrow("größer als 0")
    expect(rpc).not.toHaveBeenCalled()
  })

  it("passes preview mode through when retrying an existing image", async () => {
    invoke.mockResolvedValue({
      data: { status: "preview", result: null },
      error: null,
    })

    await expect(
      retryReceiptProcessing("receipt-1", true)
    ).resolves.toMatchObject({ status: "preview" })

    expect(invoke).toHaveBeenCalledWith("process-receipt", {
      body: {
        receiptItemId: "receipt-1",
        filePath: "list-1/receipt-1__receipt.jpg",
        previewOnly: true,
      },
    })
  })

  it("rejects an unsupported receipt file before creating a receipt header", async () => {
    const file = new File(["plain text"], "receipt.txt", {
      type: "text/plain",
    })

    await expect(uploadAndProcessReceipt("list-1", file)).rejects.toThrow(
      "Der Beleg muss als Bilddatei oder PDF hochgeladen werden."
    )
    expect(rpc).not.toHaveBeenCalled()
    expect(storageBucket.upload).not.toHaveBeenCalled()
  })

  it("renders and scans a PDF while keeping the original file attached", async () => {
    const file = new File(["pdf"], "receipt.pdf", {
      type: "application/pdf",
    })
    invoke.mockResolvedValue({
      data: {
        status: "completed_ai",
        result: {
          storeName: "Supermarkt",
          totalCents: 500,
          date: "",
          items: [{ name: "Milch", amountCents: 500 }],
        },
      },
      error: null,
    })

    const result = await uploadAndProcessReceipt("list-1", file)

    expect(result.status).toBe("completed_ai")
    expect(storageBucket.upload).toHaveBeenCalledTimes(3)
    expect(storageBucket.upload).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/^list-1\/item-id__/),
      file,
      expect.objectContaining({ contentType: "application/pdf", upsert: false })
    )
    expect(storageBucket.upload).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(
        /^list-1\/item-id__[0-9a-f-]{36}_page-1\.jpg$/
      ),
      expect.any(File),
      { contentType: "image/jpeg", upsert: false }
    )
    expect(storageBucket.upload).toHaveBeenNthCalledWith(
      3,
      expect.stringMatching(
        /^list-1\/item-id__[0-9a-f-]{36}_page-2\.jpg$/
      ),
      expect.any(File),
      { contentType: "image/jpeg", upsert: false }
    )
    const page1Path = storageBucket.upload.mock.calls[1][0]
    const page2Path = storageBucket.upload.mock.calls[2][0]
    expect(page2Path).toBe(page1Path.replace("_page-1.jpg", "_page-2.jpg"))
    expect(invoke).toHaveBeenCalledWith(
      "process-receipt",
      expect.objectContaining({
        body: expect.objectContaining({
          receiptItemId: "item-id",
          pagePaths: [page1Path, page2Path],
        }),
      })
    )
  })

  it("uploads a replacement PDF to an existing receipt without creating a header", async () => {
    const file = new File(["pdf"], "neuer-beleg.pdf", {
      type: "application/pdf",
    })

    await uploadReceiptForExistingItem("list-1", "receipt-1", file)

    expect(rpc).not.toHaveBeenCalledWith(
      "create_open_receipt_header",
      expect.anything()
    )
    expect(storageBucket.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^list-1\/receipt-1__/),
      file,
      expect.objectContaining({ contentType: "application/pdf", upsert: false })
    )
    expect(rpc).toHaveBeenCalledWith("set_receipt_storage_path", {
      p_expense_item_id: "receipt-1",
      p_storage_path: expect.stringMatching(/^list-1\/receipt-1__/),
    })
  })

  it("re-renders stored PDFs before retrying receipt processing", async () => {
    query.single.mockResolvedValueOnce({
      data: { receipt_storage_path: "list-1/receipt-1__receipt.pdf" },
      error: null,
    })
    invoke.mockResolvedValue({
      data: {
        status: "completed_ai",
        result: {
          storeName: "Supermarkt",
          totalCents: 500,
          date: "",
          items: [{ name: "Milch", amountCents: 500 }],
        },
      },
      error: null,
    })

    await retryReceiptProcessing("receipt-1")

    expect(storageBucket.download).toHaveBeenCalledWith(
      "list-1/receipt-1__receipt.pdf"
    )
    expect(storageBucket.upload).toHaveBeenCalledTimes(2)
    const page1Path = storageBucket.upload.mock.calls[0][0]
    const page2Path = storageBucket.upload.mock.calls[1][0]
    expect(invoke).toHaveBeenCalledWith(
      "process-receipt",
      expect.objectContaining({
        body: expect.objectContaining({
          receiptItemId: "receipt-1",
          filePath: "list-1/receipt-1__receipt.pdf",
          pagePaths: [page1Path, page2Path],
        }),
      })
    )
  })

  it("allows explicit confirmation of an AI proposal with a sum mismatch", async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const proposal = {
      storeName: "Supermarkt",
      totalCents: 500,
      date: "",
      items: [{ name: "Milch", amountCents: 400 }],
      reconciliation: {
        itemsTotalCents: 400,
        differenceCents: 100,
        matches: false,
        needsReview: false,
      },
    }

    await completeReceiptWithAiProposal("receipt-1", proposal)

    expect(rpc).toHaveBeenCalledWith("complete_receipt_ai", {
      p_expense_item_id: "receipt-1",
      p_name: "Supermarkt",
      p_amount_cents: 500,
      p_item_date: null,
      p_items: proposal.items,
      p_confirm_manual_override: true,
    })
  })

  it("rejects an AI proposal without a valid positive total", async () => {
    const proposal = {
      storeName: "Supermarkt",
      totalCents: 0,
      date: "",
      items: [],
      reconciliation: {
        itemsTotalCents: 0,
        differenceCents: 0,
        matches: false,
        needsReview: true,
      },
    }

    await expect(
      completeReceiptWithAiProposal("receipt-1", proposal)
    ).rejects.toThrow("gültigen Gesamtbetrag")
    expect(rpc).not.toHaveBeenCalled()
  })

  it("keeps a successfully analyzed mismatched receipt completed with a warning", async () => {
    invoke.mockResolvedValue({
      data: {
        status: "completed_ai",
        error:
          "Bon-Summe und Summe der erkannten Unterpositionen weichen voneinander ab.",
        result: {
          storeName: "Supermarkt",
          totalCents: 500,
          date: "",
          items: [{ name: "Milch", amountCents: 400 }],
          reconciliation: {
            itemsTotalCents: 400,
            differenceCents: 100,
            matches: false,
            needsReview: false,
          },
        },
      },
      error: null,
    })

    const result = await uploadAndProcessReceipt(
      "list-1",
      new File(["receipt"], "receipt.jpg", { type: "image/jpeg" })
    )

    expect(result).toMatchObject({
      receiptId: "item-id",
      status: "completed_ai",
      needsReview: false,
      warning:
        "Bon-Summe und Summe der erkannten Unterpositionen weichen voneinander ab.",
    })
  })

  it("automatically finalizes a review response when a valid total was recognized", async () => {
    invoke.mockResolvedValue({
      data: {
        status: "needs_review",
        error: "Bitte prüfe den Vorschlag.",
        result: {
          storeName: "Supermarkt",
          totalCents: 500,
          date: "",
          items: [{ name: "Milch", amountCents: 400 }],
          reconciliation: {
            itemsTotalCents: 400,
            differenceCents: 100,
            matches: false,
            needsReview: true,
          },
        },
      },
      error: null,
    })

    const result = await uploadAndProcessReceipt(
      "list-1",
      new File(["receipt"], "receipt.jpg", { type: "image/jpeg" })
    )

    expect(result).toMatchObject({
      status: "completed_ai",
      needsReview: false,
      warning:
        "Bon-Summe und Summe der erkannten Unterpositionen weichen voneinander ab.",
    })
    expect(rpc).toHaveBeenCalledWith("complete_receipt_ai", {
      p_expense_item_id: "item-id",
      p_name: "Supermarkt",
      p_amount_cents: 500,
      p_item_date: null,
      p_items: [{ name: "Milch", amountCents: 400 }],
      p_confirm_manual_override: false,
    })
  })

  it("requests manual entry only when the recognized total is missing", async () => {
    invoke.mockResolvedValue({
      data: {
        status: "needs_review",
        error: "Der Bon-Gesamtbetrag konnte nicht sicher erkannt werden.",
        result: {
          storeName: "Supermarkt",
          totalCents: 0,
          date: "",
          items: [{ name: "Milch", amountCents: 400 }],
          reconciliation: {
            itemsTotalCents: 400,
            differenceCents: 0,
            matches: false,
            needsReview: true,
          },
        },
      },
      error: null,
    })

    const result = await uploadAndProcessReceipt(
      "list-1",
      new File(["receipt"], "receipt.jpg", { type: "image/jpeg" })
    )

    expect(result.needsReview).toBe(true)
    expect(result.proposal?.totalCents).toBeNull()
  })

  it("rejects invalid receipt processing response contracts", async () => {
    invoke.mockResolvedValue({
      data: { status: "unknown_status" },
      error: null,
    })

    await expect(
      uploadAndProcessReceipt(
        "list-1",
        new File(["receipt"], "receipt.jpg", { type: "image/jpeg" })
      )
    ).rejects.toThrow("ungültigen Status")
  })

  it("keeps the uploaded image and receipt header when AI requests a retry", async () => {
    invoke.mockResolvedValue({
      data: {
        status: "retry_required",
        error: "Bitte warte einige Minuten.",
      },
      error: null,
    })

    const result = await uploadAndProcessReceipt(
      "list-1",
      new File(["receipt"], "receipt.jpg", { type: "image/jpeg" })
    )

    expect(result).toMatchObject({
      receiptId: "item-id",
      needsReview: false,
      warning: "Bitte warte einige Minuten.",
    })
    expect(rpc).toHaveBeenCalledWith("create_open_receipt_header", {
      p_list_id: "list-1",
    })
    expect(rpc).toHaveBeenCalledWith("set_receipt_storage_path", {
      p_expense_item_id: "item-id",
      p_storage_path: expect.stringMatching(/^list-1\/item-id__/),
    })
    expect(storageBucket.upload).toHaveBeenCalledTimes(1)
    expect(storageBucket.remove).not.toHaveBeenCalled()
    expect(invoke).toHaveBeenCalledWith("process-receipt", {
      body: {
        receiptItemId: "item-id",
        filePath: expect.stringMatching(/^list-1\/item-id__/),
        previewOnly: false,
      },
    })
  })

  it("creates an item through the authorized database function", async () => {
    const id = await createExpenseItem("list-1", input)

    expect(rpc).toHaveBeenCalledWith("create_expense_item_hierarchical", {
      p_list_id: "list-1",
      p_name: "Socken",
      p_amount_cents: 500,
      p_paid_by_member_id: "member-1",
      p_split_rule: null,
      p_is_receipt: false,
      p_item_date: "2026-01-03T00:13:00.000Z",
      p_parent_item_id: null,
    })
    expect(rpc).toHaveBeenNthCalledWith(2, "set_expense_item_date", {
      p_item_id: "item-id",
      p_date: "2026-01-03T00:13:00.000Z",
    })
    expect(id).toBe("item-id")
  })

  it("fails when the created item has no id", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await expect(createExpenseItem("list-1", input)).rejects.toThrow("ID fehlt")
  })

  it("updates an item through the authorized database function", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await updateExpenseItem("item-1", { ...input, comment: "Bitte prüfen" })

    expect(rpc).toHaveBeenCalledWith("update_expense_item_hierarchical", {
      p_item_id: "item-1",
      p_name: "Socken",
      p_amount_cents: 500,
      p_paid_by_member_id: "member-1",
      p_split_rule: null,
      p_is_receipt: false,
      p_item_date: "2026-01-03T00:13:00.000Z",
      p_sync_children_paid_by: true,
      p_comment: "Bitte prüfen",
    })
  })

  it("überträgt die Auswahl zur Zahler-Synchronisierung", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await updateExpenseItem("item-1", {
      ...input,
      syncChildrenPaidBy: false,
    })

    expect(rpc).toHaveBeenCalledWith(
      "update_expense_item_hierarchical",
      expect.objectContaining({ p_sync_children_paid_by: false })
    )
  })

  it("übergibt die Aufteilungsregel als JSON-Objekt", async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const splitRule = { mode: "complete", memberId: "member-2" } as const

    await updateExpenseItem("item-1", { ...input, splitRule })

    expect(rpc).toHaveBeenCalledWith(
      "update_expense_item_hierarchical",
      expect.objectContaining({ p_split_rule: splitRule })
    )
  })

  it("behält die Zahler von Unterpositionen, wenn die Synchronisierung ausgeschaltet ist", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await updateExpenseItem("receipt", {
      ...input,
      isReceipt: true,
      syncChildrenPaidBy: false,
    })

    expect(rpc).toHaveBeenCalledWith(
      "update_expense_item_hierarchical",
      expect.objectContaining({ p_sync_children_paid_by: false })
    )
  })

  it("supports split and fixed payers on receipt heads", async () => {
    await createExpenseItem("list-1", {
      ...input,
      isReceipt: true,
      paidByMemberId: null,
    })
    expect(rpc).toHaveBeenCalledWith(
      "create_expense_item_hierarchical",
      expect.objectContaining({
        p_paid_by_member_id: null,
        p_is_receipt: true,
        p_parent_item_id: null,
      })
    )

    await updateExpenseItem("receipt", {
      ...input,
      isReceipt: true,
      syncChildrenPaidBy: true,
    })
    expect(rpc).toHaveBeenCalledWith(
      "update_expense_item_hierarchical",
      expect.objectContaining({
        p_paid_by_member_id: "member-1",
        p_sync_children_paid_by: true,
      })
    )
  })

  it("rejects a payerless normal item and child before calling an RPC", async () => {
    await expect(
      createExpenseItem("list-1", { ...input, paidByMemberId: null })
    ).rejects.toThrow("wer bezahlt hat")
    await expect(
      updateExpenseItem("child", {
        ...input,
        paidByMemberId: null,
        parentItemId: "receipt",
      })
    ).rejects.toThrow("wer bezahlt hat")
    expect(rpc).not.toHaveBeenCalled()
  })

  it("detects only unambiguous complete payer assignments", () => {
    expect(
      getCompletelyAssignedMemberId(
        { mode: "complete", memberId: "member-1" },
        500
      )
    ).toBe("member-1")
    expect(
      getCompletelyAssignedMemberId(
        {
          mode: "percentage",
          shares: [{ memberId: "member-1", basisPoints: 10000 }],
        },
        500
      )
    ).toBe("member-1")
    expect(
      getCompletelyAssignedMemberId(
        {
          mode: "fixed",
          shares: [{ memberId: "member-1", amountCents: 500 }],
        },
        500
      )
    ).toBe("member-1")
  })

  it("converts supported German dates and rejects invalid dates", () => {
    expect(germanToIsoDateTime("03.01.2026")).toBe(
      new Date(2026, 0, 3, 0, 0, 0).toISOString()
    )
    expect(germanToIsoDateTime("03.01.2026 12:30")).toBe(
      new Date(2026, 0, 3, 12, 30, 0).toISOString()
    )
    expect(germanToIsoDateTime("31.02.2026")).toBeNull()
    expect(germanToIsoDateTime()).toBeNull()
  })

  it("loads an item split rule through the authorized database function", async () => {
    rpc.mockResolvedValue({ data: { mode: "equal" }, error: null })

    await expect(getExpenseItemSplitRule("item-1")).resolves.toEqual({
      mode: "equal",
    })
    expect(rpc).toHaveBeenCalledWith("get_item_split_rule", {
      p_item_id: "item-1",
    })
  })

  it("loads all split rules of a list in one call", async () => {
    rpc.mockResolvedValue({
      data: [
        { item_id: "item-1", split_rule: { mode: "equal" } },
        {
          item_id: "item-2",
          split_rule: { mode: "complete", memberId: "member-1" },
        },
      ],
      error: null,
    })

    await expect(getExpenseListSplitRules("list-1")).resolves.toEqual({
      "item-1": { mode: "equal" },
      "item-2": { mode: "complete", memberId: "member-1" },
    })
    expect(rpc).toHaveBeenCalledWith("get_list_split_rules", {
      p_list_id: "list-1",
    })
  })

  it("loads completed-list member names from the stored snapshot RPC", async () => {
    rpc.mockResolvedValue({
      data: [
        { member_id: "member-1", display_name: "Alter Anzeigename" },
        { member_id: "removed-1", display_name: "Ehemaliges Mitglied" },
      ],
      error: null,
    })

    await expect(getExpenseListMemberNames("list-1")).resolves.toEqual({
      "member-1": "Alter Anzeigename",
      "removed-1": "Ehemaliges Mitglied",
    })
    expect(rpc).toHaveBeenCalledWith("get_list_member_names", {
      p_list_id: "list-1",
    })
  })

  it("deletes an item through the authorized database function", async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await deleteExpenseItem("item-1")

    expect(rpc).toHaveBeenCalledWith("delete_expense_item", {
      p_item_id: "item-1",
    })
  })

  it("passes database errors on to the caller", async () => {
    const error = new Error("You are not allowed to perform this action.")
    rpc.mockResolvedValue({ data: null, error })

    await expect(deleteExpenseItem("item-1")).rejects.toBe(error)
  })

  describe("getReceiptImage", () => {
    it("fetches receipt image URL and detects image vs pdf", async () => {
      invoke.mockResolvedValue({
        data: { url: "https://example.com/receipt.png" },
        error: null,
      })

      const imageResult = await getReceiptImage("item-1")
      expect(invoke).toHaveBeenCalledWith("get-receipt-image", {
        body: { item_id: "item-1" },
      })
      expect(imageResult).toEqual({
        url: "https://example.com/receipt.png",
        isPdf: false,
      })

      clearReceiptImageCache()
      invoke.mockResolvedValue({
        data: { signedUrl: "https://example.com/doc.pdf?token=123" },
        error: null,
      })

      const pdfResult = await getReceiptImage("item-2")
      expect(pdfResult).toEqual({
        url: "https://example.com/doc.pdf?token=123",
        isPdf: true,
      })
    })

    it("returns null for a missing image and surfaces other retrieval errors", async () => {
      invoke.mockResolvedValue({
        data: null,
        error: null,
      })
      await expect(getReceiptImage("item-empty")).resolves.toBeNull()

      invoke.mockResolvedValue({
        data: null,
        error: Object.assign(new Error("Receipt not found"), {
          context: new Response("", { status: 404 }),
        }),
      })

      await expect(getReceiptImage("item-missing")).resolves.toBeNull()

      invoke.mockResolvedValue({
        data: null,
        error: new Error("Network error"),
      })
      await expect(getReceiptImage("item-failed")).rejects.toThrow(
        "Die Belegdatei konnte nicht geladen werden"
      )
    })

    it("fetches a fresh URL when explicitly requested", async () => {
      invoke
        .mockResolvedValueOnce({
          data: { url: "https://example.com/expired.jpg" },
          error: null,
        })
        .mockResolvedValueOnce({
          data: { url: "https://example.com/fresh.jpg" },
          error: null,
        })

      await getReceiptImage("item-1")
      const refreshed = await getReceiptImage("item-1", true)

      expect(refreshed).toEqual({
        url: "https://example.com/fresh.jpg",
        isPdf: false,
      })
      expect(invoke).toHaveBeenCalledTimes(2)
    })
  })
})
