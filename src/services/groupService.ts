import "@/lib/consoleLogDev"
import { getSupabaseClient } from "@/lib/supabase"
import {
  parseExpenseSplitRule,
  type ExpenseSplitRule,
} from "@/lib/expenseSplit"
import type {
  Group,
  GroupInvitation,
  GroupMember,
  GroupMemberPermissions,
  PersonalContact,
} from "@/types/group"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function readRows(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data) || !data.every(isRecord)) {
    throw new Error(
      "Supabase hat Daten in einem unerwarteten Format geliefert."
    )
  }

  return data
}

function readString(row: Record<string, unknown>, key: string) {
  const value = row[key]
  if (typeof value !== "string") {
    throw new Error(
      `In der Gruppenantwort fehlt ein gültiger Wert für "${key}".`
    )
  }

  return value
}

function readNullableString(row: Record<string, unknown>, key: string) {
  const value = row[key]

  if (value !== null && typeof value !== "string") {
    throw new Error(`In der Gruppenmitglied-Antwort ist "${key}" ungültig.`)
  }

  return value
}

function readBoolean(row: Record<string, unknown>, key: string) {
  const value = row[key]
  if (typeof value !== "boolean") {
    throw new Error(`In der Gruppenmitglied-Antwort fehlt "${key}".`)
  }

  return value
}

export async function getMyGroups(): Promise<Group[]> {
  const { error: linkError } = await getSupabaseClient().rpc(
    "link_pending_group_members"
  )
  if (linkError) {
    throw linkError
  }

  const { data, error } = await getSupabaseClient().rpc("get_my_groups")
  if (error) {
    throw error
  }

  const { data: archivedData, error: archivedError } =
    await getSupabaseClient().rpc("get_my_archived_groups")
  if (archivedError) {
    throw archivedError
  }
  const archivedAtByGroupId = new Map(
    readRows(archivedData).map((row) => [
      readString(row, "group_id"),
      readString(row, "archived_at"),
    ])
  )

  return Promise.all(
    readRows(data).map(async (row) => {
      const groupId = readString(row, "group_id")
      const role = row.current_user_is_admin
      const sortNr = row.sort_nr
      if (typeof role !== "boolean" || typeof sortNr !== "number") {
        throw new Error("Supabase hat ungültige Gruppendaten geliefert.")
      }
      const members = await getGroupMembers(groupId)

      return {
        id: groupId,
        name: readString(row, "group_name"),
        sortNr,
        memberCount: members.length,
        currentUserIsAdmin: role,
        archivedAt: archivedAtByGroupId.get(groupId) ?? null,
      }
    })
  )
}

export async function saveMyGroupOrder(groupIds: string[]) {
  const { error } = await getSupabaseClient().rpc("set_my_group_order", {
    p_group_ids: groupIds,
  })
  if (error) {
    throw error
  }
}

export async function getMyContacts(): Promise<PersonalContact[]> {
  consoleLogDev("getMyContact")

  const { data, error } = await getSupabaseClient()
    .from("personal_contacts")
    .select("id, display_name, email")
    .order("display_name")

  if (error) {
    throw error
  }

  return readRows(data).map((row) => ({
    id: readString(row, "id"),
    displayName: readNullableString(row, "display_name"),
    email: readNullableString(row, "email"),
  }))
}

export async function createPersonalContact(
  displayName: string,
  email?: string | null
): Promise<void> {
  consoleLogDev("createPersonalContact")
  const normalizedEmail = email?.trim().toLowerCase() || null

  const { error } = await getSupabaseClient().from("personal_contacts").insert({
    display_name: displayName.trim(),
    email: normalizedEmail,
  })

  if (error) {
    throw error
  }
}

export async function addGroupMember(
  groupId: string,
  contactId: string
): Promise<void> {
  consoleLogDev("addGroupMember")
  const { error } = await getSupabaseClient().rpc("add_group_member", {
    p_group_id: groupId,
    p_contact_id: contactId,
  })

  if (error) {
    throw error
  }
}

export async function renamePersonalContact(
  contactId: string,
  displayName: string,
  trimmedEmail?: string
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("rename_personal_contact", {
    p_contact_id: contactId,
    p_display_name: displayName,
    p_email: trimmedEmail,
  })

  if (error) {
    throw error
  }
}

export async function setMyDisplayName(displayName: string): Promise<void> {
  const client = getSupabaseClient()
  const { error: profileError } = await client.auth.updateUser({
    data: { display_name: displayName },
  })
  if (profileError) {
    throw profileError
  }

  const { error } = await client.rpc("set_my_display_name", {
    p_display_name: displayName,
  })
  if (error) {
    throw error
  }
}

export async function removePersonalContact(contactId: string): Promise<void> {
  const { error } = await getSupabaseClient()
    .from("personal_contacts")
    .delete()
    .eq("id", contactId)

  if (error) {
    throw error
  }
}

export async function createGroupInvitation(
  groupId: string,
  contactId: string
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "create_group_invitation",
    {
      p_group_id: groupId,
      p_contact_id: contactId,
    }
  )

  if (error) {
    throw error
  }
  if (typeof data !== "string") {
    throw new Error("Der Einladungslink konnte nicht erstellt werden.")
  }

  return data
}

export async function getGroupInvitation(
  token: string
): Promise<GroupInvitation> {
  const { data, error } = await getSupabaseClient().rpc(
    "get_group_invitation",
    { p_token: token }
  )

  if (error) {
    throw error
  }

  const row = readRows(data)[0]
  if (!row) {
    throw new Error("Die Einladung konnte nicht geladen werden.")
  }

  return {
    groupId: readString(row, "group_id"),
    groupName: readString(row, "group_name"),
    displayName: readString(row, "display_name"),
  }
}

export async function acceptGroupInvitation(token: string): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc(
    "accept_group_invitation",
    { p_token: token }
  )

  if (error) {
    throw error
  }
  if (typeof data !== "string") {
    throw new Error(
      "Die Einladung wurde angenommen, aber die Gruppen-ID fehlt."
    )
  }

  return data
}

export async function createGroup(name: string): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc("create_group", {
    p_name: name,
  })
  if (error) {
    throw error
  }
  if (typeof data !== "string") {
    throw new Error(
      "Die Gruppe wurde angelegt, aber ihre ID fehlt in der Antwort."
    )
  }

  return data
}

export async function renameGroup(groupId: string, name: string) {
  const { error } = await getSupabaseClient()
    .from("groups")
    .update({ name })
    .eq("id", groupId)
    .select("id")
    .single()

  if (error) {
    throw error
  }
}

export async function archiveGroup(groupId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc("archive_group", {
    p_group_id: groupId,
  })

  if (error) {
    throw error
  }
}

export async function getGroupMembers(groupId: string): Promise<GroupMember[]> {
  const { data, error } = await getSupabaseClient().rpc("get_group_members", {
    p_group_id: groupId,
  })
  if (error) {
    throw error
  }

  return readRows(data)
    .map<GroupMember>((row) => {
      const role = readString(row, "member_role")
      if (role !== "admin" && role !== "member") {
        throw new Error("Supabase hat eine unbekannte Gruppenrolle geliefert.")
      }

      return {
        id: readString(row, "member_id"),
        userId: readNullableString(row, "member_user_id"),
        displayName: readString(row, "display_name"),
        email: readNullableString(row, "member_email"),
        role,
        canCreateItems: readBoolean(row, "can_create_items"),
        canEditItems: readBoolean(row, "can_edit_items"),
        canDeleteItems: readBoolean(row, "can_delete_items"),
        canEditSplits: readBoolean(row, "can_edit_splits"),
        canCloseLists: readBoolean(row, "can_close_lists"),
        membershipStatus: readMembershipStatus(row, "membership_status"),
      }
    })
    .filter((member) => member.membershipStatus !== "removed")
}

function readMembershipStatus(
  row: Record<string, unknown>,
  key: string
): GroupMember["membershipStatus"] {
  const value = readString(row, key)
  if (
    value !== "active" &&
    value !== "pending" &&
    value !== "legacy" &&
    value !== "removed"
  ) {
    throw new Error("Supabase hat einen unbekannten Mitgliedsstatus geliefert.")
  }

  return value
}

export async function getGroupSplitDefault(
  groupId: string
): Promise<ExpenseSplitRule> {
  const { data, error } = await getSupabaseClient().rpc(
    "get_group_split_default",
    { p_group_id: groupId }
  )

  if (error) {
    throw error
  }

  return parseExpenseSplitRule(data)
}

export async function setGroupSplitDefault(
  groupId: string,
  rule: ExpenseSplitRule | null
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("set_group_split_default", {
    p_group_id: groupId,
    p_split_rule: rule,
  })

  if (error) {
    throw error
  }
}

export async function setGroupMemberAdmin(memberId: string, isAdmin: boolean) {
  const { error } = await getSupabaseClient().rpc("set_group_member_admin", {
    p_member_id: memberId,
    p_is_admin: isAdmin,
  })
  if (error) {
    throw error
  }
}

export async function updateGroupMemberPermissions(
  memberId: string,
  permissions: GroupMemberPermissions
) {
  const { error } = await getSupabaseClient().rpc(
    "update_group_member_permissions",
    {
      p_member_id: memberId,
      p_can_create_items: permissions.canCreateItems,
      p_can_edit_items: permissions.canEditItems,
      p_can_delete_items: permissions.canDeleteItems,
      p_can_edit_splits: permissions.canEditSplits,
      p_can_close_lists: permissions.canCloseLists,
    }
  )
  if (error) {
    throw error
  }
}

export async function removeGroupMember(memberId: string) {
  const { error } = await getSupabaseClient().rpc("remove_group_member", {
    p_member_id: memberId,
  })
  if (error) {
    throw error
  }
}
