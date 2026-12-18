import { beforeEach, describe, expect, it, vi } from "vitest"
import { getSupabaseClient } from "@/lib/supabase"
import {
  acceptGroupInvitation,
  addGroupMember,
  archiveGroup,
  createGroup,
  createGroupInvitation,
  createPersonalContact,
  getGroupInvitation,
  getGroupMembers,
  getGroupSplitDefault,
  getMyContacts,
  getMyGroups,
  removeGroupMember,
  removePersonalContact,
  renameGroup,
  renamePersonalContact,
  saveMyGroupOrder,
  setGroupMemberAdmin,
  setGroupSplitDefault,
  setMyDisplayName,
  updateGroupMemberPermissions,
} from "./groupService"

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: vi.fn(),
}))

const rpc = vi.fn()
const query = {
  select: vi.fn(),
  insert: vi.fn(),
  delete: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  order: vi.fn(),
  single: vi.fn(),
  then: vi.fn(),
}
const from = vi.fn(() => query)
const auth = {
  updateUser: vi.fn(),
}

function memberRows(statuses: string[]) {
  return statuses.map((membership_status, index) => ({
    member_id: `member-${index + 1}`,
    member_user_id: null,
    display_name: `Mitglied ${index + 1}`,
    member_email: null,
    member_role: "member",
    membership_status,
    can_create_items: false,
    can_edit_items: false,
    can_delete_items: false,
    can_edit_splits: false,
    can_close_lists: false,
  }))
}

beforeEach(() => {
  vi.clearAllMocks()
  query.select.mockReturnValue(query)
  query.insert.mockResolvedValue({ error: null })
  query.delete.mockReturnValue(query)
  query.update.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.order.mockReturnValue(query)
  query.single.mockResolvedValue({ data: { id: "group-1" }, error: null })
  query.then.mockImplementation(
    (resolve: (value: { data: unknown[]; error: null }) => unknown) =>
      Promise.resolve({ data: [], error: null }).then(resolve)
  )
  auth.updateUser.mockResolvedValue({ error: null })
  vi.mocked(getSupabaseClient).mockReturnValue({
    rpc,
    from,
    auth,
  } as never)
})

describe("groupService", () => {
  it("uses an equal split when a group has no configured default", async () => {
    rpc.mockResolvedValue({ data: { mode: "equal" }, error: null })

    await expect(getGroupSplitDefault("group-1")).resolves.toEqual({
      mode: "equal",
    })
    expect(rpc).toHaveBeenCalledWith("get_group_split_default", {
      p_group_id: "group-1",
    })
  })

  it("saves an optional custom group split default", async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const rule = {
      mode: "percentage" as const,
      shares: [{ memberId: "member-1", basisPoints: 10000 }],
    }

    await setGroupSplitDefault("group-1", rule)

    expect(rpc).toHaveBeenCalledWith("set_group_split_default", {
      p_group_id: "group-1",
      p_split_rule: rule,
    })
  })

  it("adds a group member through the authorization-checked database function", async () => {
    rpc.mockResolvedValueOnce({ error: null })

    await addGroupMember("group-1", "contact-1")

    expect(rpc).toHaveBeenCalledWith("add_group_member", {
      p_group_id: "group-1",
      p_contact_id: "contact-1",
    })
  })

  it("keeps legacy members and excludes removed members", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          member_id: "child-1",
          member_user_id: null,
          display_name: "Kind",
          member_email: null,
          member_role: "member",
          membership_status: "legacy",
          can_create_items: false,
          can_edit_items: false,
          can_delete_items: false,
          can_edit_splits: false,
          can_close_lists: false,
        },
        {
          member_id: "removed-1",
          member_user_id: "user-1",
          display_name: "Ehemalig",
          member_email: "former@example.com",
          member_role: "member",
          membership_status: "removed",
          can_create_items: true,
          can_edit_items: true,
          can_delete_items: true,
          can_edit_splits: true,
          can_close_lists: true,
        },
      ],
      error: null,
    })

    const members = await getGroupMembers("group-1")

    expect(members.map((member) => member.id)).toEqual(["child-1"])
    expect(members[0]?.membershipStatus).toBe("legacy")
    expect(rpc).toHaveBeenCalledWith("get_group_members", {
      p_group_id: "group-1",
    })
  })

  it("surfaces group member creation errors", async () => {
    rpc.mockResolvedValueOnce({ error: new Error("Not an admin") })

    await expect(addGroupMember("group-1", "contact-1")).rejects.toThrow(
      "Not an admin"
    )
  })

  it("maps archive timestamps to groups while preserving active groups", async () => {
    rpc
      .mockResolvedValueOnce({
        error: null,
      })
      .mockResolvedValueOnce({
        data: [
          {
            group_id: "active-group",
            group_name: "Aktive Gruppe",
            sort_nr: 0,
            member_count: 2,
            current_user_is_admin: true,
          },
          {
            group_id: "archived-group",
            group_name: "Archivierte Gruppe",
            sort_nr: 1,
            member_count: 2,
            current_user_is_admin: false,
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [
          {
            group_id: "archived-group",
            archived_at: "2026-10-26T12:00:00.000Z",
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({
        data: memberRows(["active", "legacy"]),
        error: null,
      })
      .mockResolvedValueOnce({
        data: memberRows(["active", "legacy"]),
        error: null,
      })

    await expect(getMyGroups()).resolves.toEqual([
      {
        id: "active-group",
        name: "Aktive Gruppe",
        sortNr: 0,
        memberCount: 2,
        currentUserIsAdmin: true,
        archivedAt: null,
      },
      {
        id: "archived-group",
        name: "Archivierte Gruppe",
        sortNr: 1,
        memberCount: 2,
        currentUserIsAdmin: false,
        archivedAt: "2026-10-26T12:00:00.000Z",
      },
    ])
    expect(rpc).toHaveBeenNthCalledWith(1, "link_pending_group_members")
    expect(rpc).toHaveBeenNthCalledWith(2, "get_my_groups")
    expect(rpc).toHaveBeenNthCalledWith(3, "get_my_archived_groups")
    expect(rpc).toHaveBeenNthCalledWith(4, "get_group_members", {
      p_group_id: "active-group",
    })
    expect(rpc).toHaveBeenNthCalledWith(5, "get_group_members", {
      p_group_id: "archived-group",
    })
  })

  it("counts active and legacy members but excludes removed member records", async () => {
    rpc
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({
        data: [
          {
            group_id: "group-1",
            group_name: "Test",
            sort_nr: 0,
            member_count: 4,
            current_user_is_admin: true,
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: memberRows(["active", "active", "legacy", "removed"]),
        error: null,
      })

    await expect(getMyGroups()).resolves.toEqual([
      {
        id: "group-1",
        name: "Test",
        sortNr: 0,
        memberCount: 3,
        currentUserIsAdmin: true,
        archivedAt: null,
      },
    ])
  })

  it("archives a group through the authorization-checked database function", async () => {
    rpc.mockResolvedValueOnce({ error: null })

    await archiveGroup("group-1")

    expect(rpc).toHaveBeenCalledWith("archive_group", {
      p_group_id: "group-1",
    })
  })

  it("surfaces archive errors", async () => {
    rpc.mockResolvedValueOnce({ error: new Error("Not an admin") })

    await expect(archiveGroup("group-1")).rejects.toThrow("Not an admin")
  })

  it("normalizes and creates personal contacts", async () => {
    await createPersonalContact("  Alex  ", "  Alex@Example.com  ")

    expect(from).toHaveBeenCalledWith("personal_contacts")
    expect(query.insert).toHaveBeenCalledWith({
      display_name: "Alex",
      email: "alex@example.com",
    })
  })

  it("loads and removes personal contacts", async () => {
    query.then.mockImplementationOnce(
      (resolve: (value: { data: unknown[]; error: null }) => unknown) =>
        Promise.resolve({
          data: [
            {
              id: "contact-1",
              display_name: "Alex",
              email: "alex@example.com",
            },
          ],
          error: null,
        }).then(resolve)
    )

    await expect(getMyContacts()).resolves.toEqual([
      {
        id: "contact-1",
        displayName: "Alex",
        email: "alex@example.com",
      },
    ])
    await removePersonalContact("contact-1")
    expect(query.delete).toHaveBeenCalledOnce()
    expect(query.eq).toHaveBeenCalledWith("id", "contact-1")
  })

  it("renames contacts and saves group ordering and display name", async () => {
    rpc.mockResolvedValue({ error: null })

    await renamePersonalContact("contact-1", "Alex", "alex@example.com")
    await saveMyGroupOrder(["group-2", "group-1"])
    await setMyDisplayName("Neuer Name")

    expect(rpc).toHaveBeenCalledWith("rename_personal_contact", {
      p_contact_id: "contact-1",
      p_display_name: "Alex",
      p_email: "alex@example.com",
    })
    expect(rpc).toHaveBeenCalledWith("set_my_group_order", {
      p_group_ids: ["group-2", "group-1"],
    })
    expect(auth.updateUser).toHaveBeenCalledWith({
      data: { display_name: "Neuer Name" },
    })
    expect(rpc).toHaveBeenCalledWith("set_my_display_name", {
      p_display_name: "Neuer Name",
    })
  })

  it("creates and resolves group invitations", async () => {
    rpc
      .mockResolvedValueOnce({ data: "invite-1", error: null })
      .mockResolvedValueOnce({
        data: [
          {
            group_id: "group-1",
            group_name: "WG",
            display_name: "Alex",
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: "group-1", error: null })

    await expect(createGroupInvitation("group-1", "contact-1")).resolves.toBe(
      "invite-1"
    )
    await expect(getGroupInvitation("token-1")).resolves.toEqual({
      groupId: "group-1",
      groupName: "WG",
      displayName: "Alex",
    })
    await expect(acceptGroupInvitation("token-1")).resolves.toBe("group-1")
  })

  it("rejects missing IDs in invitation and group responses", async () => {
    rpc
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: null, error: null })

    await expect(createGroupInvitation("group-1", "contact-1")).rejects.toThrow(
      "Einladungslink"
    )
    await expect(getGroupInvitation("token-1")).rejects.toThrow(
      "Einladung konnte nicht geladen"
    )
    await expect(acceptGroupInvitation("token-1")).rejects.toThrow("Gruppen-ID")
    await expect(createGroup("WG")).rejects.toThrow("ID fehlt")
  })

  it("renames a group through the Supabase table update", async () => {
    await renameGroup("group-1", "Neue WG")

    expect(from).toHaveBeenCalledWith("groups")
    expect(query.update).toHaveBeenCalledWith({ name: "Neue WG" })
    expect(query.eq).toHaveBeenCalledWith("id", "group-1")
    expect(query.select).toHaveBeenCalledWith("id")
    expect(query.single).toHaveBeenCalledOnce()
  })

  it("updates member roles and permissions and removes members", async () => {
    rpc.mockResolvedValue({ error: null })

    await setGroupMemberAdmin("member-1", true)
    await updateGroupMemberPermissions("member-1", {
      canCreateItems: true,
      canEditItems: false,
      canDeleteItems: true,
      canEditSplits: false,
      canCloseLists: true,
    })
    await removeGroupMember("member-1")

    expect(rpc).toHaveBeenCalledWith("set_group_member_admin", {
      p_member_id: "member-1",
      p_is_admin: true,
    })
    expect(rpc).toHaveBeenCalledWith("update_group_member_permissions", {
      p_member_id: "member-1",
      p_can_create_items: true,
      p_can_edit_items: false,
      p_can_delete_items: true,
      p_can_edit_splits: false,
      p_can_close_lists: true,
    })
    expect(rpc).toHaveBeenCalledWith("remove_group_member", {
      p_member_id: "member-1",
    })
  })
})
