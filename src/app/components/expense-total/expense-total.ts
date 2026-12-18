import { CurrencyPipe } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-expense-total',
  imports: [CurrencyPipe],
  templateUrl: './expense-total.html',
})
export class ExpenseTotalComponent {
  @Input({ required: true }) totalCents = 0;
}
