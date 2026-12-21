import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../auth/auth.service';
import { ExpenseListsPage } from './expense-lists.page';

const showModalDescriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
const closeDescriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');

describe('ExpenseListsPage create dialog', () => {
  let fixture: ComponentFixture<ExpenseListsPage>;
  let page: ExpenseListsPage;
  let dialog: HTMLDialogElement;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.restoreAllMocks();
    globalThis.__SPLITFIX_SUPABASE_CONFIG__ = { url: 'https://example.invalid', publishableKey: 'test-key' };
    fetchMock = vi.fn().mockResolvedValue(new Response('"list-1"', {
      status: 200, headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); }),
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); }),
    });
    await TestBed.configureTestingModule({
      imports: [ExpenseListsPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['groupId', 'group-1']]) } } },
        { provide: AuthService, useValue: { session: () => null } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ExpenseListsPage);
    page = fixture.componentInstance;
    vi.spyOn(page, 'load').mockResolvedValue();
    page.group.set({
      id: 'group-1', name: 'Home', sortNr: 0, memberCount: 2,
      currentUserIsAdmin: true, archivedAt: null,
    });
    page.loading.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    dialog = fixture.nativeElement.querySelector('dialog');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete globalThis.__SPLITFIX_SUPABASE_CONFIG__;
    if (showModalDescriptor) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', showModalDescriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    if (closeDescriptor) Object.defineProperty(HTMLDialogElement.prototype, 'close', closeDescriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  });

  it('opens the creation form only on request and keeps it unavailable to non-admins', () => {
    expect(dialog.open).toBe(false);
    const trigger = fixture.nativeElement.querySelector('app-button button') as HTMLButtonElement;
    trigger.click();
    expect(dialog.open).toBe(true);

    page.group.update((group) => group && { ...group, currentUserIsAdmin: false });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
  });

  it('creates a recurring list and closes the dialog on success', async () => {
    page.openCreateDialog(dialog);
    page.listName = '  Einkäufe  ';
    page.listType = 'recurring';
    page.interval = 'quarterly';
    page.dayOfMonth = 31;
    page.autoClose = true;

    await page.addList(dialog);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('create_expense_list');
    expect(JSON.parse(options.body)).toEqual({
      p_group_id: 'group-1', p_name: 'Einkäufe', p_list_type: 'recurring',
      p_interval: 'quarterly', p_day_of_month: 31, p_auto_close: true,
    });
    expect(dialog.open).toBe(false);
    expect(page.listName).toBe('');
    expect(page.message()).toContain('erstellt');
  });

  it('keeps the dialog open while saving and displays a creation error inside it', async () => {
    let resolveSave!: (response: Response) => void;
    fetchMock.mockImplementation(() => new Promise((resolve) => {
      resolveSave = resolve;
    }));
    page.openCreateDialog(dialog);
    page.listName = 'Einkäufe';
    const pending = page.addList(dialog);
    const cancel = new Event('cancel', { cancelable: true });
    page.cancelCreateDialog(cancel, dialog);
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(true);

    await vi.waitFor(() => expect(resolveSave).toBeTypeOf('function'));
    resolveSave(new Response(JSON.stringify({ message: 'Netzwerkfehler' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    }));
    await pending;
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Netzwerkfehler');
  });
});
