import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { GroupMember } from '../../../types/group';
import { ButtonComponent } from '../button/button';

@Component({
  selector: 'app-group-member-card',
  imports: [FormsModule, ButtonComponent],
  templateUrl: './group-member-card.html',
})
export class GroupMemberCardComponent {
  @Input({ required: true }) member!: GroupMember;
  @Input() busy = false;

  @Output() readonly toggleAdmin = new EventEmitter<GroupMember>();
  @Output() readonly savePermissions = new EventEmitter<GroupMember>();
  @Output() readonly remove = new EventEmitter<GroupMember>();
}
