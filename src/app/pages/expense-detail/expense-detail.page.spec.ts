import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpenseItem, ExpenseList } from '../../../types/group';
import { AuthService } from '../../auth/auth.service';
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
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); }),
    });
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
    expect(root.querySelector('.expense-toolbar__title')?.textContent).toContain('12,50');

    page.searchText = 'milch';
    fixture.detectChanges();
    expect(root.querySelector('details.item-children')?.hasAttribute('open')).toBe(true);
    expect(root.querySelector('mark')?.textContent?.toLowerCase()).toBe('milch');
    expect(root.textContent).toContain('Supermarkt');
    expect(root.textContent).not.toContain('Brot');
    expect(root.querySelector('.expense-toolbar__title')?.textContent).toContain('12,50');
  });

  it('shows a settlement preview for the whole list, including receipt splits, while searching', () => {
    page.members.set([
      { id: 'member-1', displayName: 'Alex' } as never,
      { id: 'member-2', displayName: 'Anna' } as never,
    ]);
    page.splitRules.set({ child: { mode: 'complete', memberId: 'member-2' } });
    page.searchText = 'Brot';
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const details = root.querySelector<HTMLDetailsElement>('.settlement-details')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('Anna erstattet Alex');
    expect(details.textContent).toContain('8,25');
    expect(details.textContent).toContain('Bonbeträge und individuelle Verteilungen');
    expect(details.textContent).not.toContain('noch nicht berücksichtigt');
    expect(root.querySelector('.expense-sticky-header #item-search')).not.toBeNull();
    expect(root.querySelector('.expense-sticky-header .expense-toolbar')).not.toBeNull();
    expect(details.querySelector('summary')?.textContent).toContain('8,25');
    expect(details.querySelector('summary')?.textContent).toContain('ca.');
    expect(root.querySelector('.expense-sticky-footer')?.textContent).not.toContain('Gesamtsumme');
  });

  it('includes the receipt total and calculates individually distributed sub-items separately', () => {
    page.members.set([
      { id: 'member-1', displayName: 'Alex' } as never,
      { id: 'member-2', displayName: 'Anna' } as never,
    ]);
    page.items.set([
      item({ amountCents: 10000 }),
      item({ id: 'personal', amountCents: 2000, isReceipt: false, parentItemId: 'receipt' }),
      item({ id: 'shared', amountCents: 3000, isReceipt: false, parentItemId: 'receipt' }),
    ]);
    page.splitRules.set({
      personal: { mode: 'complete', memberId: 'member-2' },
      shared: { mode: 'percentage', shares: [
        { memberId: 'member-1', basisPoints: 7500 },
        { memberId: 'member-2', basisPoints: 2500 },
      ] },
    });
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.expense-toolbar__title')?.textContent).toContain('100,00');
    expect(root.querySelector('.settlement-details')?.textContent).toContain('Anna erstattet Alex');
    expect(root.querySelector('.settlement-details summary')?.textContent).toContain('52,50');

    page.items.set([item({ amountCents: 10000 })]);
    fixture.detectChanges();
    expect(root.querySelector('.settlement-details summary')?.textContent).toContain('50,00');
  });

  it('warns only when a receipt is still being processed or reviewed', () => {
    page.members.set([
      { id: 'member-1', displayName: 'Alex' } as never,
      { id: 'member-2', displayName: 'Anna' } as never,
    ]);
    page.items.set([
      item({ amountCents: 10000 }),
      item({ id: 'pending', amountCents: 0, processingStatus: 'needs_review' }),
    ]);
    fixture.detectChanges();
    const details: HTMLElement = fixture.nativeElement.querySelector('.settlement-details');
    expect(details.textContent).toContain('muss geprüft werden');
    expect(details.querySelector('summary')?.textContent).toContain('50,00');

    page.items.update((items) => items.map((entry) => entry.id === 'pending'
      ? { ...entry, amountCents: 2000, processingStatus: 'completed_manual' }
      : entry));
    fixture.detectChanges();
    expect(details.textContent).not.toContain('muss geprüft werden');
    expect(details.querySelector('summary')?.textContent).toContain('60,00');
  });

  it('reports invalid settlement data instead of showing an empty or incorrect preview', () => {
    page.members.set([{ id: 'member-1', displayName: 'Alex' } as never]);
    page.items.set([item({}), item({ id: 'child', amountCents: 1100, isReceipt: false, parentItemId: 'receipt' })]);
    fixture.detectChanges();
    const details: HTMLElement = fixture.nativeElement.querySelector('.settlement-details');
    expect(details.querySelector('[role="alert"]')?.textContent).toContain('übersteigen');
    expect(details.querySelector('summary')?.textContent).toContain('nicht verfügbar');
    expect(details.textContent).not.toContain('keine Rückzahlungen');

    page.splitRulesError.set('Aufteilungen konnten nicht geladen werden.');
    fixture.detectChanges();
    expect(details.querySelector('[role="alert"]')?.textContent).toContain('nicht geladen');
  });

  it('uses saved payments for completed lists rather than recalculating them', () => {
    page.list.set({ ...list, status: 'completed' });
    page.members.set([
      { id: 'member-1', displayName: 'Alex' } as never,
      { id: 'member-2', displayName: 'Anna' } as never,
    ]);
    page.payments.set([
      { id: 'payment-1', listId: 'list-1', fromMemberId: 'member-2', toMemberId: 'member-1',
        amountCents: 999, status: 'paid', paidAt: null, paidByUserId: null },
      { id: 'payment-2', listId: 'list-1', fromMemberId: 'member-2', toMemberId: 'member-1',
        amountCents: 321, status: 'pending', paidAt: null, paidByUserId: null },
      { id: 'payment-3', listId: 'list-1', fromMemberId: 'member-2', toMemberId: 'member-1',
        amountCents: 500, status: 'pending', paidAt: null, paidByUserId: null },
    ]);
    page.splitRulesError.set('Aufteilungen konnten nicht geladen werden.');
    fixture.detectChanges();
    const details: HTMLElement = fixture.nativeElement.querySelector('.settlement-details');
    expect(details.textContent).toContain('Anna erstattet Alex');
    expect(details.textContent).toContain('3,21');
    expect(details.querySelector('summary')?.textContent).toContain('5,00');
    expect(details.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Bezahlt');

    page.payments.update((payments) => payments.map((payment) => ({ ...payment, status: 'paid' })));
    fixture.detectChanges();
    expect(details.querySelector('summary')?.textContent).toContain('0,00');
  });

  it('lists completely assigned sub-items first with the payer or own percentage under the price', () => {
    page.items.set([
      item({}),
      item({ id: 'rest', name: 'Rest', amountCents: 100, isReceipt: false, parentItemId: 'receipt' }),
      item({ id: 'split', name: 'Käse', amountCents: 200, isReceipt: false, parentItemId: 'receipt' }),
      item({ id: 'full', name: 'Wein', amountCents: 300, isReceipt: false, parentItemId: 'receipt' }),
    ]);
    page.members.set([{ id: 'member-2', displayName: 'Anna' } as never]);
    page.currentMemberId.set('member-1');
    page.splitRules.set({
      full: { mode: 'complete', memberId: 'member-2' },
      split: { mode: 'percentage', shares: [{ memberId: 'member-1', basisPoints: 5500 }, { memberId: 'member-2', basisPoints: 4500 }] },
    });
    fixture.detectChanges();

    const rows = Array.from(fixture.nativeElement.querySelectorAll('details.item-children .item-row')) as HTMLElement[];
    expect(rows.map((row) => row.querySelector('h3')?.textContent)).toEqual([
      expect.stringContaining('Wein'), expect.stringContaining('Rest'), expect.stringContaining('Käse'),
    ]);
    expect(rows[0].querySelector('.item-assignment')?.textContent).toBe('Anna');
    expect(rows[1].querySelector('.item-assignment')).toBeNull();
    expect(rows[2].querySelector('.item-assignment')?.textContent).toBe('55%');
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

  it('opens editing in a modal and keeps transfer inside that modal', async () => {
    page.canCreate.set(true);
    page.transferTargets.set([{ ...list, id: 'list-2' }]);
    page.editSplitRule = { mode: 'equal' };
    page.editingItemId.set('single');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('app-expense-item-dialog dialog')).not.toBeNull();
    expect(root.querySelector('button[aria-label="Position bearbeiten: Brot"]')).toBeNull();
    expect(root.querySelector('button[aria-label="Position bearbeiten: Supermarkt"]')).not.toBeNull();
    expect(root.textContent).toContain('In andere Liste übertragen');
  });
});
