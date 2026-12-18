import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GroupCardComponent } from './group-card';

describe('GroupCardComponent', () => {
  let component: GroupCardComponent;
  let fixture: ComponentFixture<GroupCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GroupCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(GroupCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('group', {
      id: 'group-1',
      name: 'Testgruppe',
      sortNr: 1,
      memberCount: 2,
      currentUserIsAdmin: true,
      archivedAt: null,
    });
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('emits navigation actions from the buttons', () => {
    const opened = vi.fn();
    const managed = vi.fn();
    component.open.subscribe(opened);
    component.manage.subscribe(managed);

    const buttons = fixture.nativeElement.querySelectorAll('button');
    buttons[0].click();
    buttons[1].click();

    expect(opened).toHaveBeenCalledWith(component.group);
    expect(managed).toHaveBeenCalledWith(component.group);
  });
});
