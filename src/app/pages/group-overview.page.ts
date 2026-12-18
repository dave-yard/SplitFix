import { Component, OnInit, inject, signal } from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import type { Group, GroupInvitation } from '../../types/group';
import {
  acceptGroupInvitation,
  createGroup,
  getGroupInvitation,
  getMyGroups,
  saveMyGroupOrder,
} from '../../services/groupService';
import { EmptyStateComponent } from '../components/empty-state/empty-state';
import { GroupCardComponent } from '../components/group-card/group-card';
import { ButtonComponent } from '../components/button/button';

@Component({
  selector: 'app-group-overview',
  imports: [FormsModule, EmptyStateComponent, GroupCardComponent, ButtonComponent, CdkDrag, CdkDragHandle, CdkDropList],
  template: `
    <section class="page-heading">
      <div>
        <p class="eyebrow">Dein Überblick</p>
        <h1>Deine Gruppen</h1>
      </div>
      <form class="inline-form" (ngSubmit)="addGroup()" #groupForm="ngForm">
        <label class="sr-only" for="group-name">Gruppenname</label>
        <input id="group-name" name="groupName" [(ngModel)]="groupName"
          required maxlength="80" placeholder="Neue Gruppe" />
        <app-button variant="primary" type="submit" [disabled]="groupForm.invalid || busy() || sorting()">
          {{ busy() ? 'Wird erstellt ...' : 'Gruppe erstellen' }}
        </app-button>
      </form>
    </section>

    @if (invitationToken()) {
      <section class="card invite-card">
        <h2>Gruppeneinladung</h2>
        @if (invitationLoading()) {
          <p class="muted" role="status">Einladung wird geladen ...</p>
        } @else if (invitation()) {
          <p>{{ invitation()!.displayName }} lädt dich in die Gruppe
            <strong>{{ invitation()!.groupName }}</strong> ein.</p>
          <app-button variant="primary" [disabled]="busy() || sorting()"
            (click)="acceptInvitation()">Einladung annehmen</app-button>
          <app-button variant="text" (click)="dismissInvitation()">Abbrechen</app-button>
        }
      </section>
    }

    @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> }
    @if (loading()) {
      <p class="muted" role="status">Gruppen werden geladen ...</p>
    } @else if (groups().length === 0) {
      <app-empty-state
        heading="Noch keine Gruppe"
        description="Erstelle eine Gruppe für deine WG, Reise oder gemeinsamen Ausgaben." />
    } @else {
      <p id="group-sort-help" class="sr-only">Zum Sortieren ziehen oder die Pfeiltasten nach oben und unten verwenden.</p>
      <p class="sr-only" role="status" aria-live="polite">{{ sortStatus() }}</p>
      <div class="card-grid" cdkDropList cdkDropListOrientation="mixed"
        (cdkDropListDropped)="dropGroup($event)">
        @for (group of groups(); track group.id; let index = $index) {
          <div class="sortable-group" cdkDrag [cdkDragDisabled]="sorting() || busy() || groups().length < 2">
            <app-group-card
              [group]="group"
              (open)="openGroup($event)"
              (manage)="manageGroup($event)" />
            @if (groups().length > 1) {
              <button type="button" class="group-card__grip" cdkDragHandle
                [attr.aria-label]="'Gruppe sortieren: ' + group.name"
                aria-describedby="group-sort-help" [attr.aria-disabled]="sorting() || busy()"
                (keydown.arrowup)="moveGroupByKeyboard($event, index, -1)"
                (keydown.arrowdown)="moveGroupByKeyboard($event, index, 1)">
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                  <circle cx="5" cy="4" r="1.25" /><circle cx="11" cy="4" r="1.25" />
                  <circle cx="5" cy="8" r="1.25" /><circle cx="11" cy="8" r="1.25" />
                  <circle cx="5" cy="12" r="1.25" /><circle cx="11" cy="12" r="1.25" />
                </svg>
              </button>
            }
          </div>
        }
      </div>
    }
  `,
})
export class GroupOverviewPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly groups = signal<Group[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly sorting = signal(false);
  readonly sortStatus = signal('');
  readonly error = signal('');
  readonly invitationToken = signal<string | null>(null);
  readonly invitation = signal<GroupInvitation | null>(null);
  readonly invitationLoading = signal(false);
  groupName = '';

  ngOnInit(): void {
    void this.load();
    const token = this.route.snapshot.queryParamMap.get('invite');
    if (token) {
      this.invitationToken.set(token);
      void this.loadInvitation(token);
    }
  }

  private async loadInvitation(token: string): Promise<void> {
    this.invitationLoading.set(true);
    try {
      this.invitation.set(await getGroupInvitation(token));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Die Einladung konnte nicht geladen werden.');
    } finally {
      this.invitationLoading.set(false);
    }
  }

  async acceptInvitation(): Promise<void> {
    const token = this.invitationToken();
    if (!token) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await acceptGroupInvitation(token);
      await this.load();
      await this.dismissInvitation();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Die Einladung konnte nicht angenommen werden.');
    } finally {
      this.busy.set(false);
    }
  }

  async dismissInvitation(): Promise<void> {
    this.invitationToken.set(null);
    this.invitation.set(null);
    await this.router.navigate([], {
      queryParams: { invite: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.groups.set(await getMyGroups());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Die Gruppen konnten nicht geladen werden.');
    } finally {
      this.loading.set(false);
    }
  }

  async addGroup(): Promise<void> {
    const name = this.groupName.trim();
    if (!name) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const id = await createGroup(name);
      this.groupName = '';
      await this.load();
      await this.router.navigate(['/groups', id]);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Die Gruppe konnte nicht erstellt werden.');
    } finally {
      this.busy.set(false);
    }
  }

  openGroup(group: Group): void {
    void this.router.navigate(['/groups', group.id]);
  }

  manageGroup(group: Group): void {
    void this.router.navigate(['/groups', group.id, 'admin']);
  }

  dropGroup(event: CdkDragDrop<Group[]>): void {
    if (event.isPointerOverContainer) {
      void this.reorderGroups(event.previousIndex, event.currentIndex);
    }
  }

  moveGroupByKeyboard(event: Event, index: number, offset: number): void {
    event.preventDefault();
    void this.reorderGroups(index, index + offset);
  }

  async reorderGroups(from: number, to: number): Promise<void> {
    const previous = this.groups();
    if (this.busy() || this.sorting() || from === to ||
        from < 0 || to < 0 || from >= previous.length || to >= previous.length) return;
    const reordered = [...previous];
    moveItemInArray(reordered, from, to);
    this.sorting.set(true);
    this.error.set('');
    this.sortStatus.set('');
    this.groups.set(reordered);
    try {
      await saveMyGroupOrder(reordered.map((group) => group.id));
      this.sortStatus.set(`${reordered[to].name} ist jetzt an Position ${to + 1} von ${reordered.length}.`);
    } catch (error) {
      this.groups.set(previous);
      this.error.set(error instanceof Error ? error.message : 'Die Reihenfolge konnte nicht gespeichert werden.');
    } finally {
      this.sorting.set(false);
    }
  }
}
