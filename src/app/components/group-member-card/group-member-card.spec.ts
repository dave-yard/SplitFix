import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GroupMemberCardComponent } from './group-member-card';

describe('GroupMemberCardComponent', () => {
  let component: GroupMemberCardComponent;
  let fixture: ComponentFixture<GroupMemberCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GroupMemberCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(GroupMemberCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('member', {
      id: 'member-1',
      userId: 'user-1',
      displayName: 'Testperson',
      email: 'test@example.com',
      role: 'member',
      membershipStatus: 'active',
      canCreateItems: true,
      canEditItems: false,
      canDeleteItems: false,
      canEditSplits: false,
      canCloseLists: false,
    });
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
