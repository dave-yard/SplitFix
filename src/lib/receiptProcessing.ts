import type { ExpenseItem } from "@/types/group"

export function isOpenReceipt(
  item: Pick<ExpenseItem, "isReceipt" | "processingStatus">
) {
  return (
    item.isReceipt &&
    [
      "pending_upload",
      "uploaded",
      "processing",
      "retry_required",
      "needs_review",
    ].includes(item.processingStatus)
  )
}
