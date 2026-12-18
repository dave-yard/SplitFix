import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type {
  ExpenseItem,
  ExpenseList,
  ExpenseListPayment,
  Group,
  GroupMember,
} from '../../types/group';
import { getGroupMembers, getMyGroups } from '../../services/groupService';
import {
  createExpenseItem,
  completeReceiptManually,
  deleteExpenseItem,
  getExpenseItemSplitRule,
  getExpenseItemTransferPairs,
  getExpenseItems,
  retryReceiptProcessing,
  transferExpenseItemToList,
  uploadAndProcessReceipt,
  uploadReceiptForExistingItem,
  updateExpenseItem,
} from '../../services/itemService';
import {
  getExpenseListPayments,
  getExpenseLists,
  markExpenseListPaymentPaid,
} from '../../services/listService';
import { parseSignedAmountToCents } from '../../lib/money';
import { getActionErrorMessage } from '../../lib/errorMessage';
import { buildItemNodes, filterItemNodes, sumTopLevelCents } from '../../lib/itemHierarchy';
import { AuthService } from '../auth/auth.service';
import type { ExpenseSplitRule } from '../../lib/expenseSplit';
import { ButtonComponent } from '../components/button/button';
import { ExpenseTotalComponent } from '../components/expense-total/expense-total';
import { SearchHighlightPipe } from '../components/search-highlight/search-highlight';

@Component({
  selector: 'app-expense-detail',
  imports: [
    CurrencyPipe, DatePipe, NgTemplateOutlet, FormsModule, RouterLink,
    ButtonComponent, ExpenseTotalComponent, SearchHighlightPipe,
  ],
  template: `
    <a class="back-link" [routerLink]="['/groups', groupId]">← Zurück zu den Listen</a>
    @if (loading()) {
      <p class="muted" role="status">Positionen werden geladen ...</p>
    } @else if (list()) {
      <section class="page-heading">
        <div>
          <p class="eyebrow">{{ group()?.name }} · {{ list()!.status === 'open' ? 'Offen' : 'Abgeschlossen' }}</p>
          <h1>{{ list()!.name }}</h1>
        </div>
      </section>
      @if (error()) { <p class="notice error" role="alert">{{ error() }}</p> }
      @if (message()) { <p class="notice success" role="status">{{ message() }}</p> }
      @if (warning()) { <p class="notice" role="status">{{ warning() }}</p> }

      <label class="sr-only" for="item-search">Positionen suchen</label>
      <input id="item-search" class="search-input" type="search"
        [(ngModel)]="searchText" placeholder="Positionen suchen ..." />

      <section class="card">
        <div class="section-heading expense-toolbar">
          <div class="expense-toolbar__title">
            <h2>Positionen</h2>
            <strong>{{ totalCents() / 100 | currency:'EUR':'symbol':'1.2-2':'de-DE' }}</strong>
          </div>
          <div class="expense-toolbar__actions">
            @if (list()!.status === 'open' && canDelete()) {
              <app-button variant="icon-danger" ariaLabel="Löschmodus umschalten"
                [ariaPressed]="deleteMode()" [disabled]="busy()"
                (activated)="deleteMode.set(!deleteMode())">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 10v7m4-7v7" />
                </svg>
              </app-button>
            }
            @if (list()!.status === 'open' && canCreate()) {
              <details class="scan-options">
                <summary>Bon einscannen</summary>
                <div class="scan-options__menu">
                  <label>
                    Kamera
                    <input class="sr-only" type="file" accept="image/*" capture="environment"
                      [disabled]="busy()" (change)="uploadReceipt($event)" />
                  </label>
                  <label>
                    Datei auswählen
                    <input class="sr-only" type="file" accept="image/*,application/pdf"
                      [disabled]="busy()" (change)="uploadReceipt($event)" />
                  </label>
                  <small>Bild oder PDF, maximal 3 PDF-Seiten</small>
                </div>
              </details>
              <app-button variant="primary" ariaLabel="Position hinzufügen"
                [ariaExpanded]="showItemForm()" [disabled]="busy()"
                (activated)="showItemForm.set(!showItemForm())">+</app-button>
            }
          </div>
        </div>
      @if (list()!.status === 'open' && canCreate() && showItemForm()) {
        <form class="card item-form" (ngSubmit)="addItem()" #itemForm="ngForm">
          <h2>Position hinzufügen</h2>
          <label for="item-kind">Art der Position</label>
          <select id="item-kind" name="itemKind" [(ngModel)]="itemIsReceipt">
            <option [ngValue]="false">Einzelposition</option>
            <option [ngValue]="true">Bon / Überposition</option>
          </select>
          <div class="form-grid">
            <div>
              <label for="item-name">Bezeichnung</label>
              <input id="item-name" name="itemName" [(ngModel)]="itemName"
                required maxlength="120" placeholder="z. B. Einkauf" />
            </div>
            <div>
              <label for="item-amount">Betrag (€)</label>
              <input id="item-amount" name="itemAmount" [(ngModel)]="itemAmount"
                required inputmode="decimal" placeholder="12,50" />
            </div>
            <div>
              <label for="item-payer">Bezahlt von</label>
              <select id="item-payer" name="payer" [(ngModel)]="payerId" required>
                <option value="">Mitglied auswählen</option>
                @for (member of members(); track member.id) {
                  <option [value]="member.id">{{ member.displayName }}</option>
                }
              </select>
            </div>
          </div>
          <app-button variant="primary" type="submit"
            [disabled]="itemForm.invalid || busy()">Position speichern</app-button>
          <app-button [disabled]="busy()" (activated)="showItemForm.set(false)">Abbrechen</app-button>
        </form>
      }

        @if (items().length === 0) {
          <p class="muted">Noch keine Positionen in dieser Liste.</p>
        } @else {
          <div class="item-stack">
            @for (node of visibleNodes(); track node.item.id) {
              <div>
                <ng-container [ngTemplateOutlet]="itemRow"
                  [ngTemplateOutletContext]="{ $implicit: node.item }" />
                @if (node.item.isReceipt && isReceiptComplete(node.item)) {
                  <details class="item-children" [open]="!!searchText.trim()">
                    <summary>
                      Bon · {{ childCount(node.item.id) }}
                      {{ childCount(node.item.id) === 1 ? 'Unterposition' : 'Unterpositionen' }} ·
                      <span [class.remainder-warning]="node.remainderCents > 0">
                        Rest {{ node.remainderCents / 100 | currency:'EUR':'symbol':'1.2-2':'de-DE' }}
                      </span>
                    </summary>
                    @if ((node.item.amountCents >= 0 && node.remainderCents < 0) ||
                         (node.item.amountCents < 0 && node.remainderCents > 0)) {
                      <p class="notice error" role="alert">Die Unterpositionen übersteigen die Bon-Summe. Der Abschluss ist bis zur Korrektur gesperrt.</p>
                    }
                    @for (child of node.children; track child.id) {
                      @if (!child.isPayerAllocation) {
                        <ng-container [ngTemplateOutlet]="itemRow"
                          [ngTemplateOutletContext]="{ $implicit: child }" />
                      }
                    }
                    @if (list()!.status === 'open' && canCreate() && !isTransferLocked(node.item)) {
                      @if (addingChildToId() === node.item.id) {
                        <form class="child-form" (ngSubmit)="addChild(node.item)" #childForm="ngForm">
                          <h3>Unterposition hinzufügen</h3>
                          <label [for]="'child-name-' + node.item.id">Bezeichnung</label>
                          <input [id]="'child-name-' + node.item.id" name="childName" [(ngModel)]="childName" required maxlength="120" />
                          <label [for]="'child-amount-' + node.item.id">Betrag (€)</label>
                          <input [id]="'child-amount-' + node.item.id" name="childAmount" [(ngModel)]="childAmount" required inputmode="decimal" />
                          <label [for]="'child-payer-' + node.item.id">Bezahlt von</label>
                          <select [id]="'child-payer-' + node.item.id" name="childPayer" [(ngModel)]="childPayerId" required>
                            <option value="">Mitglied auswählen</option>
                            @for (member of members(); track member.id) {
                              <option [value]="member.id">{{ member.displayName }}</option>
                            }
                          </select>
                          <div class="item-actions">
                            <app-button variant="primary" type="submit" [disabled]="childForm.invalid || busy()">Unterposition speichern</app-button>
                            <app-button [disabled]="busy()" (activated)="addingChildToId.set(null)">Abbrechen</app-button>
                          </div>
                        </form>
                      } @else {
                        <app-button [disabled]="busy()" (activated)="startAddChild(node.item)">Unterposition hinzufügen</app-button>
                      }
                    }
                  </details>
                }
              </div>
            } @empty {
              <p class="muted">Keine passenden Positionen gefunden.</p>
            }
          </div>
          <ng-template #itemRow let-item>
              <article class="item-row">
                <div class="grow">
                  @if (editingItemId() === item.id) {
                    <form class="edit-item-form" (ngSubmit)="saveEdit(item)" #editForm="ngForm">
                      <label [for]="'edit-name-' + item.id">Bezeichnung</label>
                      <input [id]="'edit-name-' + item.id" [name]="'edit-name-' + item.id"
                        [(ngModel)]="editName" required maxlength="120" />
                      <label [for]="'edit-amount-' + item.id">Betrag (€)</label>
                      <input [id]="'edit-amount-' + item.id" [name]="'edit-amount-' + item.id"
                        [(ngModel)]="editAmount" required inputmode="decimal" />
                      <label [for]="'edit-payer-' + item.id">Bezahlt von</label>
                      <select [id]="'edit-payer-' + item.id" [name]="'edit-payer-' + item.id"
                        [(ngModel)]="editPayerId" [required]="!editIsReceipt">
                        @if (editIsReceipt && !item.parentItemId) {
                          <option value="">Aufgeteilt</option>
                        }
                        @for (member of members(); track member.id) {
                          <option [value]="member.id">{{ member.displayName }}</option>
                        }
                      </select>
                      <label [for]="'edit-comment-' + item.id">Kommentar</label>
                      <input [id]="'edit-comment-' + item.id" [name]="'edit-comment-' + item.id"
                        [(ngModel)]="editComment" maxlength="2000" />
                      @if (!item.parentItemId) {
                        <label [for]="'edit-kind-' + item.id">Art der Position</label>
                        <select [id]="'edit-kind-' + item.id" [name]="'edit-kind-' + item.id"
                          [(ngModel)]="editIsReceipt">
                          <option [ngValue]="false" [disabled]="hasChildren(item)">Einzelposition</option>
                          <option [ngValue]="true">Bon / Überposition</option>
                        </select>
                      }
                      <app-button variant="primary" type="submit"
                        [disabled]="editForm.invalid || busy()">Änderungen speichern</app-button>
                      <app-button (click)="cancelEdit()">Abbrechen</app-button>
                    </form>
                  } @else {
                    <h3>@for (part of item.name | searchHighlight:searchText; track $index) {
                      @if (part.matched) { <mark>{{ part.text }}</mark> } @else { {{ part.text }} }
                    } @if (item.parentItemId) { <span class="muted">· Unterposition</span> }</h3>
                    @if (isTransferLocked(item)) { <span class="badge neutral">Übertrag · geschützt</span> }
                    <p class="muted">
                      {{ payerName(item.paidByMemberId) }} · {{ item.item_date | date:'mediumDate':'':'de-DE' }}
                      @if (item.comment) { · {{ item.comment }} }
                    </p>
                    @if (item.isReceipt && !isReceiptComplete(item)) {
                      <p class="notice">Belegstatus: {{ item.processingStatus }}</p>
                      @if (list()!.status === 'open' && canCreate()) {
                        <app-button [disabled]="busy()" (click)="retryReceipt(item)">Erneut verarbeiten</app-button>
                        <label>
                          Belegdatei erneut hochladen
                          <input type="file" accept="image/*,application/pdf" [disabled]="busy()"
                            (change)="replaceReceiptFile(item, $event)" />
                        </label>
                        <form class="inline-form manual-receipt" (ngSubmit)="completeReceipt(item)" #receiptForm="ngForm">
                          <label class="sr-only" [for]="'receipt-amount-' + item.id">Bonbetrag in Euro</label>
                          <input [id]="'receipt-amount-' + item.id" [name]="'receipt-amount-' + item.id"
                            [(ngModel)]="receiptAmount" required inputmode="decimal" placeholder="Betrag in €" />
                          <app-button type="submit" [disabled]="receiptForm.invalid || busy()">Betrag manuell speichern</app-button>
                        </form>
                      }
                    }
                    @if (transferringItemId() === item.id) {
                      <form class="transfer-form" (ngSubmit)="transferItem(item)" #transferForm="ngForm">
                        <label [for]="'transfer-list-' + item.id">Zielliste</label>
                        <select [id]="'transfer-list-' + item.id" name="targetList" [(ngModel)]="targetListId" required>
                          <option value="">Liste auswählen</option>
                          @for (target of transferTargets(); track target.id) {
                            <option [value]="target.id">{{ target.name }}</option>
                          }
                        </select>
                        <p class="muted">In dieser Liste wird eine Gegenposition angelegt; die Position wird in die Zielliste kopiert.</p>
                        <div class="item-actions">
                          <app-button variant="primary" type="submit" [disabled]="transferForm.invalid || busy()">Übertragen</app-button>
                          <app-button [disabled]="busy()" (activated)="transferringItemId.set(null)">Abbrechen</app-button>
                        </div>
                      </form>
                    }
                  }
                </div>
                @if (!item.isReceipt || isReceiptComplete(item)) {
                  <strong>{{ item.amountCents / 100 | currency:'EUR':'symbol':'1.2-2':'de-DE' }}</strong>
                }
                @if (list()!.status === 'open' && canCreate() && !isTransferLocked(item) && isReceiptCompleteOrSingle(item) && editingItemId() !== item.id && transferTargets().length) {
                  <app-button [disabled]="busy()" (activated)="startTransfer(item)">Übertragen</app-button>
                }
                @if (list()!.status === 'open' && canEdit() && !isTransferLocked(item) && editingItemId() !== item.id) {
                  <app-button variant="icon" [ariaLabel]="'Position bearbeiten: ' + item.name"
                    [disabled]="busy()" (click)="startEdit(item)">✎</app-button>
                }
                @if (list()!.status === 'open' && canDelete() && deleteMode() && !isTransferLocked(item) && editingItemId() !== item.id) {
                  <app-button variant="icon-danger" [ariaLabel]="'Position löschen: ' + item.name"
                    [disabled]="busy()" (click)="removeItem(item)">×</app-button>
                }
              </article>
          </ng-template>
        }
        <app-expense-total [totalCents]="totalCents()" />
      </section>
      @if (payments().length) {
        <section class="card payment-section">
          <h2>Erstattungen</h2>
          @for (payment of payments(); track payment.id) {
            <article class="item-row">
              <p class="grow">
                {{ payerName(payment.fromMemberId) }} erstattet {{ payerName(payment.toMemberId) }}
              </p>
              <strong>{{ payment.amountCents / 100 | currency:'EUR':'symbol':'1.2-2':'de-DE' }}</strong>
              @if (payment.status === 'paid') {
                <span class="badge">Bezahlt</span>
              } @else if (canConfirmPayment(payment)) {
                <app-button [disabled]="busy()"
                  (click)="confirmPayment(payment)">Zahlung bestätigen</app-button>
              } @else {
                <span class="badge neutral">Ausstehend</span>
              }
            </article>
          }
        </section>
      }
    } @else {
      <p class="notice error" role="alert">Liste nicht gefunden.</p>
    }
  `,
})
export class ExpenseDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  readonly groupId = this.route.snapshot.paramMap.get('groupId') ?? '';
  private readonly listId = this.route.snapshot.paramMap.get('listId') ?? '';
  readonly group = signal<Group | null>(null);
  readonly list = signal<ExpenseList | null>(null);
  readonly members = signal<GroupMember[]>([]);
  readonly items = signal<ExpenseItem[]>([]);
  readonly payments = signal<ExpenseListPayment[]>([]);
  readonly transferTargets = signal<ExpenseList[]>([]);
  readonly transferLockedIds = signal<Set<string>>(new Set());
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly warning = signal('');
  readonly deleteMode = signal(false);
  readonly showItemForm = signal(false);
  readonly canCreate = signal(false);
  readonly canEdit = signal(false);
  readonly canEditSplits = signal(false);
  readonly canDelete = signal(false);
  readonly totalCents = computed(() => sumTopLevelCents(buildItemNodes(this.items())));
  visibleNodes() {
    return filterItemNodes(buildItemNodes(this.items()), this.searchText);
  }
  readonly editingItemId = signal<string | null>(null);
  readonly addingChildToId = signal<string | null>(null);
  readonly transferringItemId = signal<string | null>(null);
  searchText = '';
  itemName = '';
  itemAmount = '';
  itemIsReceipt = false;
  payerId = '';
  childName = '';
  childAmount = '';
  childPayerId = '';
  targetListId = '';
  editName = '';
  editAmount = '';
  editPayerId = '';
  editComment = '';
  editIsReceipt = false;
  private editSplitRule: ExpenseSplitRule = { mode: 'equal' };
  receiptAmount = '';

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [groups, lists] = await Promise.all([
        getMyGroups(),
        getExpenseLists(this.groupId, 'all'),
      ]);
      const group = groups.find((candidate) => candidate.id === this.groupId) ?? null;
      const list = lists.find((candidate) => candidate.id === this.listId) ?? null;
      this.group.set(group);
      this.list.set(list);
      this.transferTargets.set(
        lists.filter((candidate) => candidate.id !== this.listId && candidate.status === 'open'),
      );
      if (!group || !list) return;

      const [members, items, payments] = await Promise.all([
        getGroupMembers(group.id),
        getExpenseItems(list.id),
        getExpenseListPayments(list.id),
      ]);
      const transferPairs = await getExpenseItemTransferPairs(items.map((item) => item.id));
      this.members.set(members);
      this.items.set(items);
      this.payments.set(payments);
      this.transferLockedIds.set(new Set(transferPairs.flatMap((pair) => [
        pair.sourceItemId, pair.offsetItemId, pair.targetItemId,
      ])));
      const currentMember = members.find(
        (member) => member.userId === this.auth.session()?.user.id,
      );
      const canChange = list.status === 'open' && !group.archivedAt;
      this.canCreate.set(
        canChange &&
          (group.currentUserIsAdmin || currentMember?.canCreateItems === true),
      );
      this.canEdit.set(
        canChange &&
          (group.currentUserIsAdmin || currentMember?.canEditItems === true),
      );
      this.canEditSplits.set(
        canChange &&
          (group.currentUserIsAdmin || currentMember?.canEditSplits === true),
      );
      this.canDelete.set(
        canChange &&
          (group.currentUserIsAdmin || currentMember?.canDeleteItems === true),
      );
      if (!this.payerId) this.payerId = currentMember?.id ?? members[0]?.id ?? '';
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  payerName(memberId: string | null): string {
    return this.members().find((member) => member.id === memberId)?.displayName ?? 'Unbekannt';
  }

  async addItem(): Promise<void> {
    const cents = parseSignedAmountToCents(this.itemAmount);
    if (cents === null || cents === 0) {
      this.error.set('Bitte einen gültigen Betrag ungleich 0 eingeben.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await createExpenseItem(this.listId, {
        name: this.itemName.trim(),
        amountCents: cents,
        paidByMemberId: this.payerId,
        isReceipt: this.itemIsReceipt,
      });
      this.itemName = '';
      this.itemAmount = '';
      this.itemIsReceipt = false;
      this.showItemForm.set(false);
      await this.load();
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  async removeItem(item: ExpenseItem): Promise<void> {
    const message = this.hasChildren(item)
      ? `Position „${item.name}“ und ihre Unterpositionen löschen?`
      : `Position „${item.name}“ löschen?`;
    if (!confirm(message)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await deleteExpenseItem(item.id);
      await this.load();
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  childCount(parentId: string): number {
    return this.items().filter(
      (child) => child.parentItemId === parentId && !child.isPayerAllocation,
    ).length;
  }

  hasChildren(item: ExpenseItem): boolean {
    return this.items().some((child) => child.parentItemId === item.id && !child.isPayerAllocation);
  }

  isTransferLocked(item: ExpenseItem): boolean {
    return this.transferLockedIds().has(item.id) ||
      this.items().some((child) => child.parentItemId === item.id && this.transferLockedIds().has(child.id));
  }

  isReceiptCompleteOrSingle(item: ExpenseItem): boolean {
    return !item.isReceipt || this.isReceiptComplete(item);
  }

  startAddChild(parent: ExpenseItem): void {
    this.message.set('');
    this.childName = '';
    this.childAmount = '';
    this.childPayerId = parent.paidByMemberId ?? this.payerId;
    this.addingChildToId.set(parent.id);
  }

  async addChild(parent: ExpenseItem): Promise<void> {
    const cents = parseSignedAmountToCents(this.childAmount);
    if (cents === null || cents === 0) {
      this.error.set('Bitte einen gültigen Betrag ungleich 0 eingeben.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await createExpenseItem(this.listId, {
        name: this.childName.trim(),
        amountCents: cents,
        paidByMemberId: this.childPayerId,
        parentItemId: parent.id,
      });
      this.addingChildToId.set(null);
      await this.load();
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  startTransfer(item: ExpenseItem): void {
    this.message.set('');
    this.targetListId = '';
    this.transferringItemId.set(item.id);
  }

  async transferItem(item: ExpenseItem): Promise<void> {
    if (!this.transferTargets().some((target) => target.id === this.targetListId)) {
      this.error.set('Bitte eine offene Zielliste auswählen.');
      return;
    }
    if (!confirm(`Position „${item.name}“ in die ausgewählte Liste übertragen?`)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await transferExpenseItemToList(item.id, { targetListId: this.targetListId });
      this.transferringItemId.set(null);
      await this.load();
      if (!this.error()) this.message.set('Die Position wurde übertragen.');
    } catch (error) {
      this.error.set(getActionErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

    isReceiptComplete(item: ExpenseItem): boolean {
      return (
        item.processingStatus === 'completed' ||
        item.processingStatus === 'completed_ai' ||
        item.processingStatus === 'completed_manual'
      );
    }

    async startEdit(item: ExpenseItem): Promise<void> {
      this.error.set('');
      try {
        this.editSplitRule = this.canEditSplits()
          ? await getExpenseItemSplitRule(item.id)
          : { mode: 'equal' };
        this.editingItemId.set(item.id);
        this.editName = item.name;
        this.editAmount = (item.amountCents / 100).toLocaleString('de-DE', {
          minimumFractionDigits: 2,
        });
        this.editPayerId = item.paidByMemberId ?? '';
        this.editComment = item.comment ?? '';
        this.editIsReceipt = item.isReceipt;
      } catch (error) {
        this.error.set(getActionErrorMessage(error));
      }
    }

    cancelEdit(): void {
      this.editingItemId.set(null);
    }

    async saveEdit(item: ExpenseItem): Promise<void> {
      const cents = parseSignedAmountToCents(this.editAmount);
      if (cents === null || cents === 0) {
        this.error.set('Bitte einen gültigen Betrag ungleich 0 eingeben.');
        return;
      }
      this.busy.set(true);
      this.error.set('');
      try {
        await updateExpenseItem(item.id, {
          name: this.editName.trim(),
          amountCents: cents,
          paidByMemberId: this.editPayerId || null,
          splitRule: this.canEditSplits() ? this.editSplitRule : null,
          isReceipt: this.editIsReceipt,
          parentItemId: item.parentItemId,
          comment: this.editComment.trim() || null,
          item_date: item.item_date,
          syncChildrenPaidBy: false,
        });
        this.editingItemId.set(null);
        await this.load();
      } catch (error) {
        this.error.set(getActionErrorMessage(error));
      } finally {
        this.busy.set(false);
      }
    }

    async uploadReceipt(event: Event): Promise<void> {
      const input = event.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      this.busy.set(true);
      this.error.set('');
      this.warning.set('');
      try {
        const result = await uploadAndProcessReceipt(this.listId, file);
        await this.load();
        this.showReceiptWarning(result);
      } catch (error) {
        await this.reloadAfterReceiptFailure(error);
      } finally {
        this.busy.set(false);
        input.value = '';
      }
    }

    async retryReceipt(item: ExpenseItem): Promise<void> {
      this.busy.set(true);
      this.error.set('');
      this.warning.set('');
      try {
        const result = await retryReceiptProcessing(item.id);
        await this.load();
        this.showReceiptWarning(result);
      } catch (error) {
        await this.reloadAfterReceiptFailure(error);
      } finally {
        this.busy.set(false);
      }
    }

    async replaceReceiptFile(item: ExpenseItem, event: Event): Promise<void> {
      const input = event.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      this.busy.set(true);
      this.error.set('');
      this.warning.set('');
      try {
        await uploadReceiptForExistingItem(this.listId, item.id, file);
        const result = await retryReceiptProcessing(item.id);
        await this.load();
        this.showReceiptWarning(result);
      } catch (error) {
        await this.reloadAfterReceiptFailure(error);
      } finally {
        this.busy.set(false);
        input.value = '';
      }
    }

    private showReceiptWarning(result: { status: string; warning?: string }): void {
      if (result.warning) {
        this.warning.set(result.warning);
      } else if (result.status === 'needs_review') {
        this.warning.set('Der Bon muss überprüft oder manuell abgeschlossen werden.');
      } else if (['pending_upload', 'uploaded', 'processing', 'retry_required'].includes(result.status)) {
        this.warning.set('Die Verarbeitung des Bons ist noch nicht abgeschlossen.');
      }
    }

    private async reloadAfterReceiptFailure(error: unknown): Promise<void> {
      const failure = getActionErrorMessage(error);
      await this.load();
      this.error.set(this.error() ? `${failure} ${this.error()}` : failure);
    }

    async completeReceipt(item: ExpenseItem): Promise<void> {
      const amountCents = parseSignedAmountToCents(this.receiptAmount);
      if (amountCents === null || amountCents <= 0) {
        this.error.set('Bitte einen gültigen Bonbetrag größer als 0 eingeben.');
        return;
      }
      this.busy.set(true);
      this.error.set('');
      try {
        await completeReceiptManually(item.id, amountCents);
        this.receiptAmount = '';
        await this.load();
      } catch (error) {
        this.error.set(getActionErrorMessage(error));
      } finally {
        this.busy.set(false);
      }
    }

    canConfirmPayment(payment: ExpenseListPayment): boolean {
      const currentUserId = this.auth.session()?.user.id;
      return this.members().some(
        (member) =>
          member.userId === currentUserId &&
          member.id === payment.toMemberId,
      );
    }

    async confirmPayment(payment: ExpenseListPayment): Promise<void> {
      this.busy.set(true);
      this.error.set('');
      try {
        await markExpenseListPaymentPaid(payment.id);
        await this.load();
      } catch (error) {
        this.error.set(getActionErrorMessage(error));
      } finally {
        this.busy.set(false);
      }
  }
}
