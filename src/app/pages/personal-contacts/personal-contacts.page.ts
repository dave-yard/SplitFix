import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { PersonalContact } from '../../../types/group';
import {
  createPersonalContact,
  getMyContacts,
  removePersonalContact,
  renamePersonalContact,
} from '../../../services/groupService';
import { getActionErrorMessage } from '../../../lib/errorMessage';
import { EmptyStateComponent } from '../../components/empty-state/empty-state';
import { ButtonComponent } from '../../components/button/button';

@Component({
  selector: 'app-personal-contacts',
  imports: [FormsModule, EmptyStateComponent, ButtonComponent],
  templateUrl: './personal-contacts.page.html',
})
export class PersonalContactsPage implements OnInit {
  readonly contacts = signal<PersonalContact[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  displayName = '';
  email = '';

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.contacts.set(await getMyContacts());
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  async add(): Promise<void> {
    const name = this.displayName.trim();
    const email = this.email.trim();
    if (!name && !email) return;
    await this.runAction(async () => {
      await createPersonalContact(name || email, email || null);
      this.displayName = '';
      this.email = '';
      this.message.set('Der Kontakt wurde gespeichert.');
      await this.load();
    });
  }

  async edit(contact: PersonalContact): Promise<void> {
    const newName = prompt('Name des Kontakts', contact.displayName ?? '');
    if (newName === null) return;
    const newEmail = prompt('E-Mail-Adresse', contact.email ?? '');
    if (newEmail === null) return;
    await this.runAction(async () => {
      await renamePersonalContact(contact.id, newName.trim(), newEmail.trim());
      this.message.set('Der Kontakt wurde aktualisiert.');
      await this.load();
    });
  }

  async remove(contact: PersonalContact): Promise<void> {
    if (!confirm(`Kontakt „${contact.displayName || contact.email}“ löschen?`)) return;
    await this.runAction(async () => {
      await removePersonalContact(contact.id);
      this.message.set('Der Kontakt wurde gelöscht.');
      await this.load();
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
