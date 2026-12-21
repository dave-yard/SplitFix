import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { Group, GroupMember, PersonalContact } from '../../../types/group';
import {
  addGroupMember,
  archiveGroup,
  createPersonalContact,
  getGroupMembers,
  getMyContacts,
  getMyGroups,
  removeGroupMember,
  renameGroup,
  setGroupMemberAdmin,
  updateGroupMemberPermissions,
} from '../../../services/groupService';
import { getActionErrorMessage } from '../../../lib/errorMessage';
import { GroupMemberCardComponent } from '../../components/group-member-card/group-member-card';
import { ButtonComponent } from '../../components/button/button';

@Component({
  selector: 'app-group-admin',
  imports: [FormsModule, RouterLink, GroupMemberCardComponent, ButtonComponent],
  templateUrl: './group-admin.page.html',
})
export class GroupAdminPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly groupId = this.route.snapshot.paramMap.get('groupId') ?? '';
  readonly group = signal<Group | null>(null);
  readonly members = signal<GroupMember[]>([]);
  readonly contacts = signal<PersonalContact[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  name = '';
  contactName = '';
  contactEmail = '';

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [groups, members, contacts] = await Promise.all([
        getMyGroups(),
        getGroupMembers(this.groupId),
        getMyContacts(),
      ]);
      const group = groups.find((candidate) => candidate.id === this.groupId) ?? null;
      if (!group?.currentUserIsAdmin || group.archivedAt) {
        this.group.set(null);
        return;
      }
      this.group.set(group);
      this.name = group.name;
      this.members.set(members);
      this.contacts.set(contacts);
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  async saveName(): Promise<void> {
    const name = this.name.trim();
    if (!name) return;
    await this.runAction(async () => {
      await renameGroup(this.groupId, name);
      this.message.set('Der Gruppenname wurde gespeichert.');
      await this.load();
    });
  }

  async addMember(): Promise<void> {
    const email = this.contactEmail.trim().toLowerCase();
    const displayName = this.contactName.trim() || email;
    await this.runAction(async () => {
      let contact = this.contacts().find(
        (entry) => entry.email?.toLowerCase() === email,
      );
      if (!contact) {
        await createPersonalContact(displayName, email);
        const contacts = await getMyContacts();
        contact = contacts.find((entry) => entry.email?.toLowerCase() === email);
      }
      if (!contact) {
        throw new Error('Der neue Kontakt wurde gespeichert, konnte aber nicht gefunden werden.');
      }
      await addGroupMember(this.groupId, contact.id);
      this.contactName = '';
      this.contactEmail = '';
      this.message.set('Das Gruppenmitglied wurde hinzugefügt.');
      await this.load();
    });
  }

  async toggleAdmin(member: GroupMember): Promise<void> {
    await this.runAction(async () => {
      await setGroupMemberAdmin(member.id, member.role !== 'admin');
      this.message.set('Die Admin-Rolle wurde aktualisiert.');
      await this.load();
    });
  }

  async savePermissions(member: GroupMember): Promise<void> {
    await this.runAction(async () => {
      await updateGroupMemberPermissions(member.id, {
        canCreateItems: member.canCreateItems,
        canEditItems: member.canEditItems,
        canDeleteItems: member.canDeleteItems,
        canEditSplits: member.canEditSplits,
        canCloseLists: member.canCloseLists,
      });
      this.message.set('Die Berechtigungen wurden gespeichert.');
    });
  }

  async removeMember(member: GroupMember): Promise<void> {
    if (!confirm(`${member.displayName} aus der Gruppe entfernen?`)) return;
    await this.runAction(async () => {
      await removeGroupMember(member.id);
      this.message.set('Das Mitglied wurde entfernt.');
      await this.load();
    });
  }

  async archive(): Promise<void> {
    if (!confirm('Diese Gruppe archivieren? Sie kann danach nicht mehr bearbeitet werden.')) return;
    await this.runAction(async () => {
      await archiveGroup(this.groupId);
      this.message.set('Die Gruppe wurde archiviert.');
      await this.router.navigate(['/']);
    });
  }

  private async runAction(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await action();
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
