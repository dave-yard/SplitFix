import { Component, EventEmitter, Input, Output } from '@angular/core';
import type { Group } from '../../../types/group';
import { ButtonComponent } from '../button/button';

@Component({
  selector: 'app-group-card',
  imports: [ButtonComponent],
  templateUrl: './group-card.html',
})
export class GroupCardComponent {
  @Input({ required: true }) group!: Group;

  @Output() readonly open = new EventEmitter<Group>();
  @Output() readonly manage = new EventEmitter<Group>();
}
