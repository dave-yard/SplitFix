import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Group } from '../../../types/group';
import { GroupOverviewPage } from './group-overview.page';

const groups: Group[] = ['Alpha', 'Beta', 'Gamma'].map((name, index) => ({
  id: `group-${index + 1}`, name, sortNr: index, memberCount: 1,
  currentUserIsAdmin: false, archivedAt: null,
}));

describe('GroupOverviewPage sorting', () => {
  let fixture: ComponentFixture<GroupOverviewPage>;
  let page: GroupOverviewPage;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(GroupOverviewPage.prototype, 'ngOnInit').mockImplementation(() => {});
    globalThis.__SPLITFIX_SUPABASE_CONFIG__ = { url: 'https://example.invalid', publishableKey: 'test-key' };
    fetchMock = vi.fn().mockResolvedValue(new Response('null', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await TestBed.configureTestingModule({
      imports: [GroupOverviewPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: new Map() } } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GroupOverviewPage);
    page = fixture.componentInstance;
    page.loading.set(false);
    page.groups.set([...groups]);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete globalThis.__SPLITFIX_SUPABASE_CONFIG__;
  });

  it('saves the order when a group is dropped in the grid', async () => {
    const list = fixture.debugElement.query(By.directive(CdkDropList)).injector.get(CdkDropList);
    const drag = fixture.debugElement.query(By.directive(CdkDrag)).injector.get(CdkDrag);
    const event: CdkDragDrop<Group[]> = {
      previousIndex: 0, currentIndex: 2, item: drag, container: list,
      previousContainer: list, isPointerOverContainer: true,
      distance: { x: 0, y: 0 }, dropPoint: { x: 0, y: 0 }, event: new MouseEvent('mouseup'),
    };
    list.dropped.emit(event);
    await fixture.whenStable();
    expect(page.groups().map((group) => group.name)).toEqual(['Beta', 'Gamma', 'Alpha']);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('set_my_group_order');
    expect(JSON.parse(options.body)).toEqual({ p_group_ids: ['group-2', 'group-3', 'group-1'] });
    expect(page.sortStatus()).toContain('Position 3');
  });

  it('moves a group by keyboard and does not save at the boundary', async () => {
    const root: HTMLElement = fixture.nativeElement;
    const handle = root.querySelector<HTMLButtonElement>('button[aria-label="Gruppe sortieren: Beta"]')!;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await fixture.whenStable();
    expect(page.groups().map((group) => group.name)).toEqual(['Beta', 'Alpha', 'Gamma']);
    expect(fetchMock).toHaveBeenCalledOnce();
    await page.reorderGroups(0, -1);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('restores the original order and reports a failed save', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: 'Save failed' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    }));
    await page.reorderGroups(0, 2);
    expect(page.groups().map((group) => group.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(page.error()).toBeTruthy();
  });
});
