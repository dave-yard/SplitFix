import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ExpenseListCardComponent } from './expense-list-card';

describe('ExpenseListCardComponent', () => {
  let component: ExpenseListCardComponent;
  let fixture: ComponentFixture<ExpenseListCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpenseListCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ExpenseListCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('list', {
      id: 'list-1',
      groupId: 'group-1',
      name: 'Testliste',
      status: 'open',
      createdAt: '2026-01-01T00:00:00.000Z',
      completedAt: null,
      paidAt: null,
      listType: 'one_off',
    });
    fixture.componentRef.setInput('nextPeriodDate', new Date('2026-02-01'));
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
