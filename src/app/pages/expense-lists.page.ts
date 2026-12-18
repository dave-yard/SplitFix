import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type {
  ExpenseList,
  ExpenseListType,
  Group,
  RecurringInterval,
} from '../../types/group';
import { getGroupMembers, getMyGroups } from '../../services/groupService';
import {
  completeExpenseList,
  createExpenseList,
  getExpenseLists,
  markExpenseListPaid,
  updateExpenseListType,
  type ExpenseListFilter,
} from '../../services/listService';
import { processRecurringExpenseLists } from '../../services/recurringService';
import { getActionErrorMessage } from '../../lib/errorMessage';
import { AuthService } from '../auth/auth.service';
import { calculateNextPeriodDate, getPeriodStartDate } from '../../lib/recurringSchedule';
import { EmptyStateComponent } from '../components/empty-state/empty-state';
import { ButtonComponent } from '../components/button/button';
import {
  ExpenseListCardComponent,
  type ExpenseListConversion,
} from '../components/expense-list-card/expense-list-card';

@Component({
  selector: 'app-expense-lists',
  imports: [
    FormsModule,
    RouterLink,
    EmptyStateComponent,
    ExpenseListCardComponent,
    ButtonComponent,
  ],
  template: `
    <a class="back-link" routerLink="/">Zur Gruppenübersicht</a>
    @if (loading()) {
      <p class="muted" role="status">Listen werden geladen ...</p>
    } @else if (group()) {
      <section class="page-heading">
        <div>
          <h1>{{ group()!.name }}</h1>
          <p class="muted page-subtitle">Ausgabenlisten</p>
        </div>
        @if (group()!.currentUserIsAdmin && !group()!.archivedAt) {
          <form class="create-list-form" (ngSubmit)="addList()" #listForm="ngForm">
            <div class="inline-form">
              <label class="sr-only" for="list-name">Listenname</label>
              <input id="list-name" name="listName" [(ngModel)]="listName"
                required maxlength="80" placeholder="Neue Liste" />
              <app-button variant="primary" type="submit" [disabled]="listForm.invalid || busy()">
                {{ busy() ? 'Wird erstellt ...' : 'Liste erstellen' }}
              </app-button>
            </div>
            <label class="compact-label" for="list-type">Listentyp</label>
            <select id="list-type" name="listType" [(ngModel)]="listType">
              <option value="one_off">Einmalige Liste</option>
              <option value="recurring">Wiederkehrende Liste</option>
            </select>
            @if (listType === 'recurring') {
              <div class="recurring-options">
                <label for="recurring-interval">Intervall</label>
                <select id="recurring-interval" name="interval" [(ngModel)]="interval">
                  <option value="monthly">Monatlich</option>
                  <option value="quarterly">Quartalsweise</option>
                  <option value="yearly">Jährlich</option>
                </select>
                <label for="recurring-day">Stichtag (1–31)</label>
                <input id="recurring-day" name="dayOfMonth" type="number" min="1" max="31"
                  [(ngModel)]="dayOfMonth" required />
                <p class="help-copy">
                  Gibt es den Tag im Zielmonat nicht, wird der Monatsletzte verwendet.
                </p>
                <label class="checkbox-label">
                  <input type="checkbox" name="autoClose" [(ngModel)]="autoClose" />
                  Am Periodenende automatisch abrechnen
                </label>
                <p class="help-copy">
                  Salden und Ausgleiche werden berechnet; Erstattungen bleiben offen.
                </p>
              </div>
            }
          </form>
        }
      </section>
      @if (group()!.archivedAt) {
        <p class="notice" role="status">Diese Gruppe ist archiviert und kann nur noch gelesen werden.</p>
      }
      <div class="list-toolbar">
        <h2>{{ includePaid() ? 'Bezahlte Listen' : 'Offene und abgeschlossene Listen' }}</h2>
        <label class="filter-row">
          <input type="checkbox" [checked]="includePaid()" (change)="changeFilter($event)" />
          Nur bezahlte anzeigen
        </label>
      </div>
      @if (message()) { <p class="notice success" role="status">{{ message() }}</p> }
      @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> }
      @if (lists().length === 0) {
        <app-empty-state
          [heading]="includePaid() ? 'Keine bezahlten Listen' : 'Noch keine Listen'"
          [description]="emptyStateDescription()" />
      } @else {
        <div class="list-stack">
          @for (list of lists(); track list.id) {
            <app-expense-list-card
              [list]="list"
              [nextPeriodDate]="nextPeriodDate(list)"
              [busy]="busy()"
              [canClose]="canClose()"
              [canAdmin]="!!group()!.currentUserIsAdmin && !group()!.archivedAt"
              [conversionOpen]="convertingListId() === list.id"
              (open)="openList($event)"
              (complete)="complete($event)"
              (markPaid)="markPaid($event)"
              (toggleConversion)="toggleConversion($event)"
              (conversionChanged)="saveConversion($event.list, $event.conversion)" />
          }
        </div>
      }
    } @else {
      <p class="notice error" role="alert">Gruppe nicht gefunden.</p>
    }
  `,
})
export class ExpenseListsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  readonly group = signal<Group | null>(null);
  readonly lists = signal<ExpenseList[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly includePaid = signal(false);
  readonly canClose = signal(false);
  readonly convertingListId = signal<string | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  listName = '';
  listType: ExpenseListType = 'one_off';
  interval: RecurringInterval = 'monthly';
  dayOfMonth = new Date().getDate();
  autoClose = false;
  private groupId = '';

  async ngOnInit(): Promise<void> {
    this.groupId = this.route.snapshot.paramMap.get('groupId') ?? '';
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const groups = await getMyGroups();
      const group = groups.find((candidate) => candidate.id === this.groupId) ?? null;
      this.group.set(group);
      if (!group) {
        this.lists.set([]);
        return;
      }
      const filter: ExpenseListFilter = this.includePaid() ? 'onlyPaid' : 'excludePaid';
      let recurringError = '';
      if (!group.archivedAt) {
        try {
          await processRecurringExpenseLists(group.id);
        } catch (error) {
          recurringError = `Wiederkehrende Listen konnten nicht synchronisiert werden: ${getActionErrorMessage(error)}`;
        }
      }
      const [lists, members] = await Promise.all([
        getExpenseLists(this.groupId, filter),
        getGroupMembers(group.id),
      ]);
      this.lists.set(lists);
      const currentMember = members.find(
        (member) => member.userId === this.auth.session()?.user.id,
      );
      this.canClose.set(
        !group.archivedAt &&
          (group.currentUserIsAdmin ||
            (currentMember?.membershipStatus === 'active' &&
              currentMember.canCloseLists)),
      );
      this.error.set(recurringError);
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  async addList(): Promise<void> {
    const name = this.listName.trim();
    if (!this.group()) return;
    if (!name) {
      this.error.set('Bitte gib einen Listennamen ein.');
      return;
    }
    if (
      this.listType === 'recurring' &&
      (!Number.isInteger(Number(this.dayOfMonth)) ||
        Number(this.dayOfMonth) < 1 ||
        Number(this.dayOfMonth) > 31)
    ) {
      this.error.set('Der Stichtag muss zwischen 1 und 31 liegen.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await createExpenseList(this.groupId, {
        name,
        listType: this.listType,
        interval: this.listType === 'recurring' ? this.interval : null,
        dayOfMonth:
          this.listType === 'recurring' ? Number(this.dayOfMonth) : null,
        autoClose: this.listType === 'recurring' && this.autoClose,
      });
      this.listName = '';
      this.listType = 'one_off';
      this.interval = 'monthly';
      this.dayOfMonth = new Date().getDate();
      this.autoClose = false;
      this.message.set('Die Ausgabenliste wurde erstellt.');
      await this.load();
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  changeFilter(event: Event): void {
    this.includePaid.set((event.target as HTMLInputElement).checked);
    void this.load();
  }

  openList(list: ExpenseList): void {
    void this.router.navigate(['/groups', this.groupId, 'lists', list.id]);
  }

  async complete(list: ExpenseList): Promise<void> {
    if (!confirm(`Liste „${list.name}“ abschließen? Danach kann sie nicht mehr als offen geführt werden.`)) return;
    await this.runAction(
      () => completeExpenseList(list.id),
      'Die Ausgabenliste wurde abgeschlossen.',
    );
  }

  async markPaid(list: ExpenseList): Promise<void> {
    if (!confirm(`Liste „${list.name}“ vollständig als bezahlt markieren? Alle offenen Erstattungen werden dabei ebenfalls als bezahlt bestätigt.`)) return;
    await this.runAction(
      () => markExpenseListPaid(list.id),
      'Die Liste und alle offenen Erstattungen wurden als bezahlt markiert.',
    );
  }

  emptyStateDescription(): string {
    if (this.group()?.currentUserIsAdmin && !this.group()?.archivedAt) {
      return 'Erstelle oben eine Liste für gemeinsame Ausgaben.';
    }
    return this.includePaid()
      ? 'Für diese Gruppe wurden noch keine Listen als bezahlt markiert.'
      : 'Offene und abgeschlossene Listen werden hier angezeigt.';
  }

  nextPeriodDate(list: ExpenseList): Date {
    const interval = list.interval ?? 'monthly';
    return calculateNextPeriodDate(
      getPeriodStartDate(list.name, list.createdAt, interval, list.dayOfMonth),
      interval,
      list.dayOfMonth,
    );
  }

  toggleConversion(list: ExpenseList): void {
    if (this.convertingListId() === list.id) {
      this.convertingListId.set(null);
      return;
    }

    this.convertingListId.set(list.id);
  }

  async saveConversion(
    list: ExpenseList,
    conversion: ExpenseListConversion,
  ): Promise<void> {
    if (
      conversion.listType === 'recurring' &&
      (!Number.isInteger(conversion.dayOfMonth) ||
        conversion.dayOfMonth < 1 ||
        conversion.dayOfMonth > 31)
    ) {
      this.error.set('Der Stichtag muss zwischen 1 und 31 liegen.');
      return;
    }

    await this.runAction(
      () =>
        updateExpenseListType(list.id, {
          listType: conversion.listType,
          interval:
            conversion.listType === 'recurring'
              ? conversion.interval
              : null,
          dayOfMonth:
            conversion.listType === 'recurring'
              ? conversion.dayOfMonth
              : null,
          autoClose:
            conversion.listType === 'recurring' && conversion.autoClose,
        }),
      'Der Listentyp wurde erfolgreich geändert.',
    );
    if (!this.error()) this.convertingListId.set(null);
  }

  private async runAction(
    action: () => Promise<void>,
    successMessage: string,
  ): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await action();
      await this.load();
      if (!this.error()) this.message.set(successMessage);
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }
}
