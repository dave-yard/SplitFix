import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  templateUrl: './empty-state.html',
})
export class EmptyStateComponent {
  @Input({ required: true }) heading = '';
  @Input({ required: true }) description = '';
}
