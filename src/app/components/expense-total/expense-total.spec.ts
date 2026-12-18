import { ComponentFixture, TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { beforeEach, describe, expect, it } from 'vitest';
import { ExpenseTotalComponent } from './expense-total';

describe('ExpenseTotalComponent', () => {
  let fixture: ComponentFixture<ExpenseTotalComponent>;

  beforeEach(async () => {
    registerLocaleData(localeDe);
    await TestBed.configureTestingModule({
      imports: [ExpenseTotalComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ExpenseTotalComponent);
  });

  it('formats the total in euros rather than cents', () => {
    fixture.componentRef.setInput('totalCents', 12345);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('123,45');
  });
});
