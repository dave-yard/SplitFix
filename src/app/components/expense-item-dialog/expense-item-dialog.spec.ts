import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpenseItem, ExpenseList } from '../../../types/group';
import { ExpenseItemDialogComponent } from './expense-item-dialog';

const item: ExpenseItem = {
  id: 'item-1', listId: 'list-1', name: 'Supermarkt', amountCents: 1250,
  paidByMemberId: 'member-1', isPayerAllocation: false, isReceipt: false,
  processingStatus: 'completed_manual', parentItemId: null, comment: null,
  item_date: '2026-01-01', createdAt: '2026-01-01',
};
const targets: ExpenseList[] = [{
  id: 'list-2', groupId: 'group-1', name: 'Dezember', status: 'open',
  createdAt: '2026-01-01', completedAt: null, paidAt: null,
}];

describe('ExpenseItemDialogComponent', () => {
  let fixture: ComponentFixture<ExpenseItemDialogComponent>;
  let component: ExpenseItemDialogComponent;

  beforeEach(async () => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); }),
    });
    await TestBed.configureTestingModule({ imports: [ExpenseItemDialogComponent] }).compileComponents();
    fixture = TestBed.createComponent(ExpenseItemDialogComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('canTransfer', true);
    fixture.componentRef.setInput('transferTargets', targets);
    fixture.componentRef.setInput('canEditSplits', true);
    fixture.componentRef.setInput('splitRule', { mode: 'equal' });
    fixture.componentRef.setInput('groupDefaultSplitRule', { mode: 'equal' });
  });

  it('opens as a modal and submits edited values', () => {
    const saved = vi.fn();
    component.save.subscribe(saved);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog').hasAttribute('open')).toBe(true);
    component.name = '  Markt  ';
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    expect(saved).toHaveBeenCalledWith(expect.objectContaining({ name: 'Markt' }));
  });

  it('places transfer inside edit mode and emits only a valid target', () => {
    const transferred = vi.fn();
    component.transfer.subscribe(transferred);
    fixture.detectChanges();
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons.find((button) => button.textContent.includes('In andere Liste übertragen'))!.click();
    fixture.detectChanges();
    component.targetListId = 'list-2';
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    expect(transferred).toHaveBeenCalledWith('list-2');
  });

  it('offers the full-amount allocation below an equal distribution', () => {
    const changed = vi.fn();
    component.splitRuleChange.subscribe(changed);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Gleichmäßig auf alle Gruppenmitglieder');
    expect(fixture.nativeElement.textContent).toContain('Übernimmt den gesamten Betrag');
    component.setCompleteMember('member-1');
    expect(changed).toHaveBeenCalledWith({ mode: 'complete', memberId: 'member-1' });
  });
});
