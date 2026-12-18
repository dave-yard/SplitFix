import { describe, expect, it } from "vitest"
import type { ExpenseItem } from "@/types/group"
import { describeItemAssignment, orderChildrenByAssignment } from "./itemAssignment"

function child(id: string, amountCents = 1000): ExpenseItem {
  return {
    id, listId: "list-1", name: id, amountCents, paidByMemberId: "member-1",
    isPayerAllocation: false, isReceipt: false, processingStatus: "completed",
    parentItemId: "receipt", comment: null, item_date: "2026-01-01", createdAt: "2026-01-01",
  }
}

const name = (memberId: string) => (memberId === "member-2" ? "Anna" : "Ben")

describe("itemAssignment", () => {
  it("moves completely assigned children first and keeps the previous order otherwise", () => {
    const ordered = orderChildrenByAssignment(
      [child("a"), child("b"), child("c"), child("d")],
      {
        b: { mode: "complete", memberId: "member-2" },
        c: { mode: "percentage", shares: [{ memberId: "member-1", basisPoints: 5500 }, { memberId: "member-2", basisPoints: 4500 }] },
        d: { mode: "complete", memberId: "member-1" },
      }
    )
    expect(ordered.map((item) => item.id)).toEqual(["b", "d", "a", "c"])
  })

  it("names the person who pays completely and shows the signed-in member's percentage otherwise", () => {
    expect(describeItemAssignment(child("a"), { mode: "complete", memberId: "member-2" }, "member-1", name)).toBe("Anna")
    const percentage = { mode: "percentage" as const, shares: [{ memberId: "member-1", basisPoints: 5500 }, { memberId: "member-2", basisPoints: 4500 }] }
    expect(describeItemAssignment(child("a"), percentage, "member-1", name)).toBe("55%")
    expect(describeItemAssignment(child("a"), percentage, "member-3", name)).toBeNull()
    expect(describeItemAssignment(child("a"), { mode: "equal" }, "member-1", name)).toBeNull()
  })
})
