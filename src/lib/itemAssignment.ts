import type { ExpenseSplitRule } from "@/lib/expenseSplit"
import { getCompletelyAssignedMemberId } from "@/services/itemService"
import type { ExpenseItem } from "@/types/group"

type SplitRules = Record<string, ExpenseSplitRule>

// Komplett zugewiesene Unterpositionen zuerst; die bisherige Reihenfolge bleibt sonst erhalten.
export function orderChildrenByAssignment(
  children: ExpenseItem[],
  rules: SplitRules
): ExpenseItem[] {
  const isAssigned = (child: ExpenseItem) =>
    getCompletelyAssignedMemberId(rules[child.id], child.amountCents) !== null

  return [
    ...children.filter(isAssigned),
    ...children.filter((child) => !isAssigned(child)),
  ]
}

// Name bei vollständiger Zuweisung, sonst der Prozentanteil des angemeldeten Mitglieds.
export function describeItemAssignment(
  item: ExpenseItem,
  rule: ExpenseSplitRule | undefined,
  currentMemberId: string | null,
  memberName: (memberId: string) => string
): string | null {
  const assignedMemberId = getCompletelyAssignedMemberId(rule, item.amountCents)
  if (assignedMemberId) return memberName(assignedMemberId)

  if (rule?.mode === "percentage" && currentMemberId) {
    const share = rule.shares.find((entry) => entry.memberId === currentMemberId)
    if (share && share.basisPoints > 0) {
      const percent = new Intl.NumberFormat("de-DE", {
        maximumFractionDigits: 2,
      }).format(share.basisPoints / 100)
      return `${percent}%`
    }
  }

  return null
}
