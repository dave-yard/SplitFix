import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ExpenseItem, ExpenseList, GroupMember } from '../../../types/group';
import type { ExpenseSplitRule } from '../../../lib/expenseSplit';
import { ButtonComponent } from '../button/button';
import { DateTimePickerComponent } from '../date-time-picker/date-time-picker';

export interface ExpenseItemEditValues {
  name: string;
  amount: string;
  payerId: string;
  comment: string;
  isReceipt: boolean;
  itemDate: string;
}

@Component({
  selector: 'app-expense-item-dialog',
  imports: [FormsModule, ButtonComponent, DateTimePickerComponent],
  templateUrl: './expense-item-dialog.html',
})
export class ExpenseItemDialogComponent implements OnInit, AfterViewInit {
  @Input({ required: true }) item!: ExpenseItem;
  @Input() members: GroupMember[] = [];
  @Input() transferTargets: ExpenseList[] = [];
  @Input() hasChildren = false;
  @Input() canTransfer = false;
  @Input() canEditSplits = false;
  @Input() splitRule: ExpenseSplitRule = { mode: 'equal' };
  @Input() groupDefaultSplitRule: ExpenseSplitRule = { mode: 'equal' };
  @Input() busy = false;
  @Input() error = '';
  @Output() readonly save = new EventEmitter<ExpenseItemEditValues>();
  @Output() readonly transfer = new EventEmitter<string>();
  @Output() readonly splitRuleChange = new EventEmitter<ExpenseSplitRule>();
  @Output() readonly closed = new EventEmitter<void>();
  @ViewChild('dialog') private dialog?: ElementRef<HTMLDialogElement>;

  name = '';
  amount = '';
  payerId = '';
  comment = '';
  itemDate = '';
  isReceipt = false;
  completeMemberId = '';
  showTransfer = false;
  targetListId = '';

  ngOnInit(): void {
    this.name = this.item.name;
    this.amount = (this.item.amountCents / 100).toLocaleString('de-DE', {
      minimumFractionDigits: 2,
    });
    this.payerId = this.item.paidByMemberId ?? '';
    this.comment = this.item.comment ?? '';
    this.isReceipt = this.item.isReceipt;
    this.itemDate = this.item.item_date;
    this.completeMemberId = this.splitRule.mode === 'complete'
      ? this.splitRule.memberId
      : '';
  }

  ngAfterViewInit(): void {
    this.dialog?.nativeElement.showModal();
  }

  submitEdit(): void {
    this.save.emit({
      name: this.name.trim(),
      amount: this.amount,
      payerId: this.payerId,
      comment: this.comment.trim(),
      isReceipt: this.isReceipt,
      itemDate: this.itemDate,
    });
  }

  changeSplitMode(mode: string): void {
    if (mode === 'equal') {
      this.completeMemberId = '';
      this.splitRuleChange.emit({ mode: 'equal' });
    } else if (mode === 'complete') {
      this.completeMemberId = this.members.some((member) => member.id === this.completeMemberId)
        ? this.completeMemberId
        : this.item.paidByMemberId ?? this.members[0]?.id ?? '';
      if (this.completeMemberId) {
        this.splitRuleChange.emit({ mode: 'complete', memberId: this.completeMemberId });
      }
    }
  }

  setCompleteMember(memberId: string): void {
    this.completeMemberId = memberId;
    this.splitRuleChange.emit({ mode: 'complete', memberId });
  }

  get groupDefaultLabel(): string {
    return this.groupDefaultSplitRule.mode === 'equal'
      ? 'Gleichmäßig auf alle Gruppenmitglieder'
      : this.groupDefaultSplitRule.mode === 'complete'
        ? 'Komplett für eine Person'
        : this.groupDefaultSplitRule.mode === 'percentage' ? 'Prozentual' : 'Fester Betrag';
  }

  get isGroupDistribution(): boolean {
    if (this.splitRule.mode !== this.groupDefaultSplitRule.mode) return false;
    if (this.splitRule.mode === 'complete' && this.groupDefaultSplitRule.mode === 'complete') {
      return this.splitRule.memberId === this.groupDefaultSplitRule.memberId;
    }
    if (this.splitRule.mode === 'percentage' && this.groupDefaultSplitRule.mode === 'percentage') {
      return this.sameShares(this.splitRule.shares, this.groupDefaultSplitRule.shares, 'basisPoints');
    }
    if (this.splitRule.mode === 'fixed' && this.groupDefaultSplitRule.mode === 'fixed') {
      return this.sameShares(this.splitRule.shares, this.groupDefaultSplitRule.shares, 'amountCents');
    }
    return true;
  }

  private sameShares(
    first: Array<{ memberId: string; basisPoints?: number; amountCents?: number }>,
    second: Array<{ memberId: string; basisPoints?: number; amountCents?: number }>,
    key: 'basisPoints' | 'amountCents',
  ): boolean {
    return first.length === second.length &&
      [...first].sort((a, b) => a.memberId.localeCompare(b.memberId))
        .every((share, index) => {
          const other = [...second].sort((a, b) => a.memberId.localeCompare(b.memberId))[index];
          return share.memberId === other.memberId && share[key] === other[key];
        });
  }

  submitTransfer(): void {
    if (this.transferTargets.some((target) => target.id === this.targetListId)) {
      this.transfer.emit(this.targetListId);
    }
  }

  close(): void {
    if (!this.busy) this.closed.emit();
  }

  onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === this.dialog?.nativeElement) this.close();
  }
}
