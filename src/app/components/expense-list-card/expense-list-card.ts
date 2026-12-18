import { DatePipe } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent } from '../button/button';
import type {
  ExpenseList,
  ExpenseListType,
  RecurringInterval,
} from '../../../types/group';

export interface ExpenseListConversion {
  listType: ExpenseListType;
  interval: RecurringInterval;
  dayOfMonth: number;
  autoClose: boolean;
}

@Component({
  selector: 'app-expense-list-card',
  imports: [DatePipe, FormsModule, ButtonComponent],
  templateUrl: './expense-list-card.html',
})
export class ExpenseListCardComponent {
  @Input({ required: true }) list!: ExpenseList;
  @Input({ required: true }) nextPeriodDate!: Date;
  @Input() busy = false;
  @Input() canClose = false;
  @Input() canAdmin = false;
  @Input() conversionOpen = false;

  conversionType: ExpenseListType = 'recurring';
  conversionInterval: RecurringInterval = 'monthly';
  conversionDay = new Date().getDate();
  conversionAutoClose = false;

  @Output() readonly open = new EventEmitter<ExpenseList>();
  @Output() readonly complete = new EventEmitter<ExpenseList>();
  @Output() readonly markPaid = new EventEmitter<ExpenseList>();
  @Output() readonly toggleConversion = new EventEmitter<ExpenseList>();
  @Output() readonly conversionChanged =
    new EventEmitter<{ list: ExpenseList; conversion: ExpenseListConversion }>();

  intervalLabel(interval: RecurringInterval): string {
    if (interval === 'monthly') return 'monatlich';
    if (interval === 'quarterly') return 'quartalsweise';
    return 'jährlich';
  }

  beginConversion(): void {
    if (!this.conversionOpen) {
      this.conversionType =
        this.list.listType === 'recurring' ? 'one_off' : 'recurring';
      this.conversionInterval = this.list.interval ?? 'monthly';
      this.conversionDay = this.list.dayOfMonth ?? new Date().getDate();
      this.conversionAutoClose = this.list.autoClose ?? false;
    }
    this.toggleConversion.emit(this.list);
  }

  saveConversion(): void {
    this.conversionChanged.emit({
      list: this.list,
      conversion: {
        listType: this.conversionType,
        interval: this.conversionInterval,
        dayOfMonth: Number(this.conversionDay),
        autoClose: this.conversionAutoClose,
      },
    });
  }
}
