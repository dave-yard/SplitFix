import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

type ClockMode = 'hour' | 'minute';

@Component({
  selector: 'app-date-time-picker',
  imports: [FormsModule],
  templateUrl: './date-time-picker.html',
})
export class DateTimePickerComponent {
  @Input() id = 'date-time';
  @Input() value = '';
  @Output() readonly valueChange = new EventEmitter<string>();
  @ViewChild('pickerDialog') private pickerDialog?: ElementRef<HTMLDialogElement>;

  readonly weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  readonly monthFormatter = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });
  readonly dateFormatter = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long' });
  draft = new Date();
  visibleMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  clockMode: ClockMode = 'hour';
  keyboardMode = false;
  hourText = '';
  minuteText = '';
  error = '';

  get calendarDays(): Array<number | null> {
    const firstWeekday = (new Date(this.visibleMonth.getFullYear(), this.visibleMonth.getMonth(), 1).getDay() + 6) % 7;
    const daysInMonth = new Date(this.visibleMonth.getFullYear(), this.visibleMonth.getMonth() + 1, 0).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - firstWeekday + 1;
      return day > 0 && day <= daysInMonth ? day : null;
    });
  }

  get clockValues(): number[] {
    return this.clockMode === 'hour'
      ? Array.from({ length: 24 }, (_, index) => index)
      : Array.from({ length: 12 }, (_, index) => index * 5);
  }

  get selectedClockValue(): number {
    return this.clockMode === 'hour' ? this.draft.getHours() : this.draft.getMinutes();
  }

  get clockHandDegrees(): number {
    return this.clockMode === 'hour'
      ? (this.draft.getHours() % 12) * 30
      : this.draft.getMinutes() * 6;
  }

  get displayValue(): string {
    const date = new Date(this.value);
    return this.value && !Number.isNaN(date.getTime())
      ? new Intl.DateTimeFormat('de-DE', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).format(date).replace(',', '')
      : 'Datum und Uhrzeit auswählen';
  }

  open(): void {
    this.draft = this.value && !Number.isNaN(new Date(this.value).getTime())
      ? new Date(this.value)
      : new Date();
    this.visibleMonth = new Date(this.draft.getFullYear(), this.draft.getMonth(), 1);
    this.clockMode = 'hour';
    this.keyboardMode = false;
    this.error = '';
    this.hourText = String(this.draft.getHours()).padStart(2, '0');
    this.minuteText = String(this.draft.getMinutes()).padStart(2, '0');
    this.pickerDialog?.nativeElement.showModal();
  }

  shiftMonth(offset: number): void {
    this.visibleMonth = new Date(this.visibleMonth.getFullYear(), this.visibleMonth.getMonth() + offset, 1);
  }

  selectDay(day: number): void {
    this.draft = new Date(
      this.visibleMonth.getFullYear(),
      this.visibleMonth.getMonth(),
      day,
      this.draft.getHours(),
      this.draft.getMinutes(),
    );
  }

  selectClockValue(value: number): void {
    const next = new Date(this.draft);
    if (this.clockMode === 'hour') {
      next.setHours(value);
      this.clockMode = 'minute';
    } else {
      next.setMinutes(value);
    }
    this.draft = next;
  }

  clockPosition(value: number): Record<string, string> {
    const step = this.clockMode === 'minute' ? value / 5 : value % 12;
    const angle = (step / 12) * Math.PI * 2 - Math.PI / 2;
    const innerHour = this.clockMode === 'hour' && value >= 12;
    const radius = innerHour ? 23 : 42;
    return {
      left: `${50 + Math.cos(angle) * radius}%`,
      top: `${50 + Math.sin(angle) * radius}%`,
    };
  }

  toggleKeyboardMode(): void {
    if (!this.keyboardMode) {
      this.hourText = String(this.draft.getHours()).padStart(2, '0');
      this.minuteText = String(this.draft.getMinutes()).padStart(2, '0');
    }
    this.keyboardMode = !this.keyboardMode;
    this.error = '';
  }

  cancel(): void {
    this.pickerDialog?.nativeElement.close();
  }

  confirm(): void {
    if (this.keyboardMode &&
        (!/^\d{1,2}$/.test(String(this.hourText)) ||
         !/^\d{1,2}$/.test(String(this.minuteText)))) {
      this.error = 'Bitte eine gültige Uhrzeit eingeben.';
      return;
    }
    const hour = this.keyboardMode ? Number(this.hourText) : this.draft.getHours();
    const minute = this.keyboardMode ? Number(this.minuteText) : this.draft.getMinutes();
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 ||
        !Number.isInteger(minute) || minute < 0 || minute > 59) {
      this.error = 'Bitte eine gültige Uhrzeit eingeben.';
      return;
    }
    this.draft.setHours(hour, minute, 0, 0);
    this.valueChange.emit(this.draft.toISOString());
    this.pickerDialog?.nativeElement.close();
  }

  dayLabel(day: number): string {
    return this.dateFormatter.format(new Date(this.visibleMonth.getFullYear(), this.visibleMonth.getMonth(), day));
  }
}
