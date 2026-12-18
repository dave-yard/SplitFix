import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  completeExpenseList,
  createExpenseList,
  getExpenseLists,
} from "@/services/listService"
import {
  createExpenseItem,
  getExpenseItems,
  getExpenseListSplitRules,
} from "@/services/itemService"
import type { ExpenseItem, ExpenseList } from "@/types/group"
import {
  copyItemsToNextPeriod,
  processRecurringExpenseLists,
} from "./recurringService"

vi.mock("@/services/listService", () => ({
  getExpenseLists: vi.fn(),
  createExpenseList: vi.fn(),
  completeExpenseList: vi.fn(),
}))

vi.mock("@/services/itemService", () => ({
  getExpenseItems: vi.fn(),
  getExpenseListSplitRules: vi.fn(),
  createExpenseItem: vi.fn(),
}))

const recurringList: ExpenseList = {
  id: "list-rec-1",
  groupId: "group-1",
  name: "Miete (Januar 2026)",
  status: "open",
  createdAt: "2026-01-01T10:00:00.000Z",
  completedAt: null,
  paidAt: null,
  listType: "recurring",
  interval: "monthly",
  dayOfMonth: 1,
  autoClose: true,
}

const mockItems: ExpenseItem[] = [
  {
    id: "item-parent-1",
    listId: "list-rec-1",
    name: "Kaltmiete & Nebenkosten",
    amountCents: 100000,
    paidByMemberId: "m1",
    isPayerAllocation: false,
    isReceipt: true,
    processingStatus: "completed",
    parentItemId: null,
    comment: null,
    item_date: "2026-01-01",
    createdAt: "2026-01-01T10:00:00.000Z",
  },
  {
    id: "item-child-1",
    listId: "list-rec-1",
    name: "Heizkosten",
    amountCents: 15000,
    paidByMemberId: "m2",
    isPayerAllocation: false,
    isReceipt: false,
    processingStatus: "completed",
    parentItemId: "item-parent-1",
    comment: null,
    item_date: "2026-01-01",
    createdAt: "2026-01-01T10:05:00.000Z",
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(createExpenseList).mockResolvedValue("list-rec-2")
  vi.mocked(completeExpenseList).mockResolvedValue(undefined)
  vi.mocked(createExpenseItem).mockImplementation(
    async (_listId, input) => (input.isReceipt ? "new-parent-id" : "new-child-id")
  )
  vi.mocked(getExpenseItems).mockResolvedValue(mockItems)
  vi.mocked(getExpenseListSplitRules).mockResolvedValue({
    "item-parent-1": { mode: "equal" },
    "item-child-1": { mode: "percentage", shares: [{ memberId: "m2", basisPoints: 10000 }] },
  })
})

describe("recurringService", () => {
  describe("copyItemsToNextPeriod", () => {
    it("copies top-level items and subpositions with their split rules", async () => {
      await copyItemsToNextPeriod("list-rec-1", "list-rec-2")

      expect(getExpenseItems).toHaveBeenCalledWith("list-rec-1")
      expect(getExpenseListSplitRules).toHaveBeenCalledWith("list-rec-1")

      // Erst Parent angelegt
      expect(createExpenseItem).toHaveBeenNthCalledWith(1, "list-rec-2", {
        name: "Kaltmiete & Nebenkosten",
        amountCents: 100000,
        paidByMemberId: "m1",
        splitRule: { mode: "equal" },
        isReceipt: true,
        item_date: expect.any(String),
      })

      // Dann Child mit neuer Parent-ID angelegt
      expect(createExpenseItem).toHaveBeenNthCalledWith(2, "list-rec-2", {
        name: "Heizkosten",
        amountCents: 15000,
        paidByMemberId: "m2",
        splitRule: {
          mode: "percentage",
          shares: [{ memberId: "m2", basisPoints: 10000 }],
        },
        isReceipt: false,
        parentItemId: "new-parent-id",
        item_date: expect.any(String),
      })
    })

    it("übernimmt Aufgeteilt und kopiert erzeugte Ausgleichspositionen nicht", async () => {
      vi.mocked(getExpenseItems).mockResolvedValue([
        { ...mockItems[0], isPayerAllocation: true },
        mockItems[1],
        {
          ...mockItems[1],
          id: "adjustment",
          name: "Ausgleich Zahlung 1",
          amountCents: -500,
          isPayerAllocation: true,
        },
      ])

      await copyItemsToNextPeriod("list-rec-1", "list-rec-2")

      expect(createExpenseItem).toHaveBeenCalledTimes(2)
      expect(createExpenseItem).toHaveBeenNthCalledWith(
        1,
        "list-rec-2",
        expect.objectContaining({
          isReceipt: true,
          paidByMemberId: null,
        })
      )
      expect(createExpenseItem).not.toHaveBeenCalledWith(
        "list-rec-2",
        expect.objectContaining({ name: "Ausgleich Zahlung 1" })
      )
    })
  })

  describe("processRecurringExpenseLists", () => {
    it("does not generate list if next period is not yet due", async () => {
      vi.mocked(getExpenseLists).mockResolvedValue([recurringList])

      // Referenzdatum: 15. Januar 2026 (nächste Periode ist am 1. Februar fällig)
      const refDate = new Date(2026, 0, 15)
      const result = await processRecurringExpenseLists("group-1", refDate)

      expect(result.generatedListsCount).toBe(0)
      expect(createExpenseList).not.toHaveBeenCalled()
    })

    it("generates next period and automatically closes previous list if autoClose is true", async () => {
      vi.mocked(getExpenseLists).mockResolvedValue([recurringList])

      // Referenzdatum: 2. Februar 2026 -> fällig!
      const refDate = new Date(2026, 1, 2)
      const result = await processRecurringExpenseLists("group-1", refDate)

      expect(result.generatedListsCount).toBe(1)
      expect(result.autoClosedListsCount).toBe(1)
      expect(createExpenseList).toHaveBeenCalledWith("group-1", {
        name: "Miete (Februar 2026)",
        listType: "recurring",
        interval: "monthly",
        dayOfMonth: 1,
        autoClose: true,
      })

      // Vorperiode automatisch abgeschlossen (FR-5.3)
      expect(completeExpenseList).toHaveBeenCalledWith("list-rec-1")

      // Positionen übernommen (FR-5.2)
      expect(createExpenseItem).toHaveBeenCalled()
    })

    it("does not auto-close previous period if autoClose is false", async () => {
      vi.mocked(getExpenseLists).mockResolvedValue([
        {
          ...recurringList,
          autoClose: false,
        },
      ])

      const refDate = new Date(2026, 1, 2)
      const result = await processRecurringExpenseLists("group-1", refDate)

      expect(result.generatedListsCount).toBe(1)
      expect(result.autoClosedListsCount).toBe(0)
      expect(completeExpenseList).not.toHaveBeenCalled()
    })

    it("does not recreate if next period already exists", async () => {
      const februaryList: ExpenseList = {
        ...recurringList,
        id: "list-rec-2",
        name: "Miete (Februar 2026)",
        createdAt: "2026-02-01T10:00:00.000Z",
      }
      vi.mocked(getExpenseLists).mockResolvedValue([februaryList, recurringList])

      const refDate = new Date(2026, 1, 2)
      const result = await processRecurringExpenseLists("group-1", refDate)

      expect(result.generatedListsCount).toBe(0)
      expect(createExpenseList).not.toHaveBeenCalled()
    })

    it("creates the December period after a November period created late", async () => {
      const november: ExpenseList = {
        ...recurringList,
        name: "Miete (November 2026)",
        status: "completed",
        createdAt: "2026-12-18T07:00:00.000Z",
        dayOfMonth: 2,
      }
      vi.mocked(getExpenseLists).mockResolvedValue([november])

      const result = await processRecurringExpenseLists("group-1", new Date(2026, 11, 18))

      expect(result.generatedListsCount).toBe(1)
      expect(createExpenseList).toHaveBeenCalledWith(
        "group-1",
        expect.objectContaining({ name: "Miete (Dezember 2026)", dayOfMonth: 2 })
      )
      expect(getExpenseItems).toHaveBeenCalledWith(november.id)
      expect(completeExpenseList).not.toHaveBeenCalled()
    })

    it("catches up each due monthly period in order and copies from the preceding list", async () => {
      vi.mocked(getExpenseLists).mockResolvedValue([{
        ...recurringList,
        name: "Miete (Oktober 2026)",
        createdAt: "2026-10-02T10:00:00.000Z",
        dayOfMonth: 2,
        autoClose: false,
      }])
      vi.mocked(createExpenseList)
        .mockResolvedValueOnce("november-id")
        .mockResolvedValueOnce("december-id")
      vi.mocked(getExpenseItems).mockResolvedValue([])

      const result = await processRecurringExpenseLists("group-1", new Date(2026, 11, 18))

      expect(result.generatedListIds).toEqual(["november-id", "december-id"])
      expect(createExpenseList).toHaveBeenNthCalledWith(
        1, "group-1", expect.objectContaining({ name: "Miete (November 2026)" })
      )
      expect(createExpenseList).toHaveBeenNthCalledWith(
        2, "group-1", expect.objectContaining({ name: "Miete (Dezember 2026)" })
      )
      expect(getExpenseItems).toHaveBeenNthCalledWith(2, "november-id")
    })

    it("does not create December before the configured day", async () => {
      vi.mocked(getExpenseLists).mockResolvedValue([{
        ...recurringList,
        name: "Miete (November 2026)",
        createdAt: "2026-12-01T10:00:00.000Z",
        dayOfMonth: 2,
      }])

      await processRecurringExpenseLists("group-1", new Date(2026, 11, 1, 23, 59))

      expect(createExpenseList).not.toHaveBeenCalled()
    })

    it("uses the newest period rather than the most recently created older period", async () => {
      vi.mocked(getExpenseLists).mockResolvedValue([
        { ...recurringList, name: "Miete (November 2026)", createdAt: "2026-12-18T10:00:00.000Z", dayOfMonth: 2 },
        { ...recurringList, id: "december-id", name: "Miete (Dezember 2026)", createdAt: "2026-12-02T10:00:00.000Z", dayOfMonth: 2 },
      ])

      await processRecurringExpenseLists("group-1", new Date(2026, 11, 18))

      expect(createExpenseList).not.toHaveBeenCalled()
    })

    it("does not create a period when the previous items cannot be loaded", async () => {
      vi.mocked(getExpenseLists).mockResolvedValue([recurringList])
      vi.mocked(getExpenseItems).mockRejectedValueOnce(new Error("Positionen nicht verfügbar"))

      await expect(
        processRecurringExpenseLists("group-1", new Date(2026, 1, 2))
      ).rejects.toThrow("Positionen nicht verfügbar")
      expect(createExpenseList).not.toHaveBeenCalled()
    })
  })
})
