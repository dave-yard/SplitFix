import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpenseItem, ExpenseList } from '../../types/group';
import { AuthService } from '../auth/auth.service';
import { ExpenseDetailPage } from './expense-detail.page';

const list: ExpenseList = {
  id: 'list-1', groupId: 'group-1', name: 'Einkauf', status: 'open',
  createdAt: '2026-01-01', completedAt: null, paidAt: null,
};

function item(overrides: Partial<ExpenseItem>): ExpenseItem {
  return {
    id: 'receipt', listId: 'list-1', name: 'Supermarkt', amountCents: 1000,
    paidByMemberId: 'member-1', isPayerAllocation: false, isReceipt: true,
    processingStatus: 'completed_manual', parentItemId: null, comment: null,
    item_date: '2026-01-01', createdAt: '2026-01-01', ...overrides,
  };
}

describe('ExpenseDetailPage', () => {
  let fixture: ComponentFixture<ExpenseDetailPage>;
  let page: ExpenseDetailPage;

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(ExpenseDetailPage.prototype, 'ngOnInit').mockResolvedValue();
    registerLocaleData(localeDe);
    await TestBed.configureTestingModule({
      imports: [ExpenseDetailPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['groupId', 'group-1'], ['listId', 'list-1']]) } } },
        { provide: AuthService, useValue: { session: () => null } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ExpenseDetailPage);
    page = fixture.componentInstance;
    page.list.set(list);
    page.loading.set(false);
    page.canCreate.set(true);
    page.canEdit.set(true);
    page.canDelete.set(true);
    page.items.set([
      item({}),
      item({ id: 'child', name: 'Bio Milch', amountCents: 400, isReceipt: false, parentItemId: 'receipt' }),
      item({ id: 'single', name: 'Brot', amountCents: 250, isReceipt: false }),
    ]);
    fixture.detectChanges();
  });

  it('shows a red remainder while collapsed and totals only top-level items even when searching', () => {
    const root: HTMLElement = fixture.nativeElement;
    const details = root.querySelector('details.item-children') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector('.remainder-warning')?.textContent).toContain('6,00');
    expect(root.querySelector('app-expense-total')?.textContent).toContain('12,50');

    page.searchText = 'milch';
    fixture.detectChanges();
    expect(root.querySelector('details.item-children')?.hasAttribute('open')).toBe(true);
    expect(root.querySelector('mark')?.textContent?.toLowerCase()).toBe('milch');
    expect(root.textContent).toContain('Supermarkt');
    expect(root.textContent).not.toContain('Brot');
    expect(root.querySelector('app-expense-total')?.textContent).toContain('12,50');
  });

  it('only shows delete controls when enabled and permitted', () => {
    const root: HTMLElement = fixture.nativeElement;
    const toggle = root.querySelector<HTMLButtonElement>('button[aria-label="Löschmodus umschalten"]')!;
    expect(root.querySelector('button[aria-label^="Position löschen:"]')).toBeNull();
    toggle.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('button[aria-label^="Position löschen:"]').length).toBe(3);
    page.canDelete.set(false);
    fixture.detectChanges();
    expect(root.querySelector('button[aria-label="Löschmodus umschalten"]')).toBeNull();
    expect(root.querySelector('button[aria-label^="Position löschen:"]')).toBeNull();
  });

  it('offers distinct camera and file inputs', () => {
    const root: HTMLElement = fixture.nativeElement;
    const camera = root.querySelector<HTMLInputElement>('input[capture="environment"]');
    expect(camera?.accept).toBe('image/*');
    expect(root.querySelector<HTMLInputElement>('.scan-options input:not([capture])')?.accept)
      .toBe('image/*,application/pdf');
  });

  it('opens the add form and protects transferred items from modification', () => {
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('button[aria-label="Position hinzufügen"]')!.click();
    page.transferLockedIds.set(new Set(['single']));
    page.deleteMode.set(true);
    fixture.detectChanges();
    expect(root.querySelector('#item-kind')).not.toBeNull();
    expect(root.querySelector('button[aria-label="Position bearbeiten: Brot"]')).toBeNull();
    expect(root.querySelector('button[aria-label="Position löschen: Brot"]')).toBeNull();
    expect(root.textContent).toContain('Übertrag · geschützt');
  });
});
