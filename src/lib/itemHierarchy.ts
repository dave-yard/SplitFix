import type { ExpenseItem } from "@/types/group"
import { isOpenReceipt } from "@/lib/receiptProcessing"

function isoToGermanDateTime(isoDate: string) {
  if (!isoDate) return ""

  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return isoDate

  const day = String(date.getDate()).padStart(2, "0")
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const year = date.getFullYear()
  const hours = String(date.getHours()).padStart(2, "0")
  const minutes = String(date.getMinutes()).padStart(2, "0")
  return `${day}.${month}.${year} ${hours}:${minutes}`
}

export interface ItemNode {
  item: ExpenseItem
  children: ExpenseItem[]
  childrenCents: number
  // Bon-Summe minus Unterpositionen; negativ heißt, die Unterpositionen übersteigen die Summe.
  remainderCents: number
}

// Unterpositionen ohne auffindbaren Bon werden wie Einzelpositionen behandelt.
export function buildItemNodes(items: ExpenseItem[]): ItemNode[] {
  const ids = new Set(items.map((item) => item.id))
  const childrenByParent = new Map<string, ExpenseItem[]>()
  for (const item of items) {
    if (item.parentItemId && ids.has(item.parentItemId)) {
      childrenByParent.set(item.parentItemId, [
        ...(childrenByParent.get(item.parentItemId) ?? []),
        item,
      ])
    }
  }

  return items
    .filter((item) => !item.parentItemId || !ids.has(item.parentItemId))
    .map((item) => {
      const children = item.isReceipt
        ? (childrenByParent.get(item.id) ?? [])
        : []
      const childrenCents = children.reduce(
        (sum, child) =>
          sum + (child.isPayerAllocation ? 0 : child.amountCents),
        0
      )

      return {
        item,
        children,
        childrenCents,
        remainderCents: item.amountCents - childrenCents,
      }
    })
}

export function filterItemNodes(nodes: ItemNode[], searchText: string): ItemNode[] {
  const query = searchText.trim().toLocaleLowerCase("de")
  if (!query) return nodes

  return nodes.flatMap((node) => {
    if (node.item.name.toLocaleLowerCase("de").includes(query)) return [node]
    const children = node.children.filter(
      (child) => !child.isPayerAllocation && child.name.toLocaleLowerCase("de").includes(query)
    )
    return children.length ? [{ ...node, children }] : []
  })
}

export function sumTopLevelCents(nodes: ItemNode[]) {
  return nodes.reduce(
    (sum, node) =>
      sum + (isOpenReceipt(node.item) ? 0 : node.item.amountCents),
    0
  )
}

// Automatische Zahler-Ausgleichspositionen bleiben für die Saldenberechnung erhalten.
export function toSettlementItems(nodes: ItemNode[]) {
  return nodes.flatMap((node) => {
    if (isOpenReceipt(node.item)) {
      return []
    }

    if (!node.item.isReceipt) {
      return [node.item]
    }
    if (node.remainderCents < 0) {
      throw new Error(
        `Die Unterpositionen von „${node.item.name} (${isoToGermanDateTime(node.item.item_date)})“ übersteigen die Bon-Summe.`
      )
    }
    return [
      ...(node.remainderCents > 0
        ? [{ ...node.item, amountCents: node.remainderCents }]
        : []),
      ...node.children,
    ]
  })
}
