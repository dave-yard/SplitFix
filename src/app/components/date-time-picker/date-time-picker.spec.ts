import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DateTimePickerComponent } from './date-time-picker';

describe('DateTimePickerComponent', () => {
  let fixture: ComponentFixture<DateTimePickerComponent>;
  let component: DateTimePickerComponent;

  beforeEach(async () => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); }),
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); }),
    });
    await TestBed.configureTestingModule({ imports: [DateTimePickerComponent] }).compileComponents();
    fixture = TestBed.createComponent(DateTimePickerComponent);
    component = fixture.componentInstance;
    component.value = '2026-10-28T13:33:00.000Z';
    fixture.detectChanges();
  });

  it('opens a calendar and commits the picked local date and time as ISO', () => {
    const emitted = vi.fn();
    component.valueChange.subscribe(emitted);
    expect(component.displayValue).toContain('2026');
    component.open();
    expect(fixture.nativeElement.querySelector('.date-time-picker').hasAttribute('open')).toBe(true);
    expect(component.calendarDays).toHaveLength(42);
    component.shiftMonth(1);
    component.selectDay(5);
    component.selectClockValue(14);
    component.selectClockValue(35);
    component.confirm();
    expect(emitted).toHaveBeenCalledOnce();
    expect(new Date(emitted.mock.calls[0][0]).getMinutes()).toBe(35);
    expect(fixture.nativeElement.querySelector('.date-time-picker').hasAttribute('open')).toBe(false);
  });

  it('rejects invalid manually entered time without changing the value', () => {
    const emitted = vi.fn();
    component.valueChange.subscribe(emitted);
    component.open();
    component.toggleKeyboardMode();
    component.hourText = '24';
    component.minuteText = '90';
    component.confirm();
    expect(component.error).toContain('gültige Uhrzeit');
    expect(emitted).not.toHaveBeenCalled();
  });
});
