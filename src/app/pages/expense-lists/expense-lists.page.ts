import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type {
  ExpenseList,
  ExpenseListType,
  Group,
  RecurringInterval,
} from '../../../types/group';
import { getGroupMembers, getMyGroups } from '../../../services/groupService';
import {
  completeExpenseList,
  createExpenseList,
  getExpenseLists,
  markExpenseListPaid,
  updateExpenseListType,
  type ExpenseListFilter,
} from '../../../services/listService';
import { processRecurringExpenseLists } from '../../../services/recurringService';
import { getActionErrorMessage } from '../../../lib/errorMessage';
import { AuthService } from '../../auth/auth.service';
import { calculateNextPeriodDate, getPeriodStartDate } from '../../../lib/recurringSchedule';
import { EmptyStateComponent } from '../../components/empty-state/empty-state';
import { ButtonComponent } from '../../components/button/button';
import {
  ExpenseListCardComponent,
  type ExpenseListConversion,
} from '../../components/expense-list-card/expense-list-card';

@Component({
  selector: 'app-expense-lists',
  imports: [
    FormsModule,
    RouterLink,
    EmptyStateComponent,
    ExpenseListCardComponent,
    ButtonComponent,
  ],
  templateUrl: './expense-lists.page.html',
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
  readonly createError = signal('');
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

  openCreateDialog(dialog: HTMLDialogElement): void {
    this.createError.set('');
    dialog.showModal();
  }

  closeCreateDialog(dialog: HTMLDialogElement): void {
    if (!this.busy()) dialog.close();
  }

  cancelCreateDialog(event: Event, dialog: HTMLDialogElement): void {
    event.preventDefault();
    this.closeCreateDialog(dialog);
  }

  onCreateDialogClick(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) this.closeCreateDialog(dialog);
  }

  async addList(dialog: HTMLDialogElement): Promise<void> {
    if (this.busy()) return;
    const name = this.listName.trim();
    if (!this.group()) return;
    if (!name) {
      this.createError.set('Bitte gib einen Listennamen ein.');
      return;
    }
    if (
      this.listType === 'recurring' &&
      (!Number.isInteger(Number(this.dayOfMonth)) ||
        Number(this.dayOfMonth) < 1 ||
        Number(this.dayOfMonth) > 31)
    ) {
      this.createError.set('Der Stichtag muss zwischen 1 und 31 liegen.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.createError.set('');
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
      dialog.close();
      this.message.set('Die Ausgabenliste wurde erstellt.');
      await this.load();
    } catch (error) {
      this.createError.set(getActionErrorMessage(error));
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
