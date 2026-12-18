import { Component, EventEmitter, Input, Output } from '@angular/core';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'text'
  | 'icon'
  | 'icon-danger'
  | 'list'
  | 'group-open';

export type ButtonType = 'button' | 'submit' | 'reset';

@Component({
  selector: 'app-button',
  host: { class: 'app-button-host' },
  templateUrl: './button.html',
})
export class ButtonComponent {
  @Input() variant: ButtonVariant = 'secondary';
  @Input() type: ButtonType = 'button';
  @Input() disabled = false;
  @Input() ariaLabel: string | null = null;
  @Input() ariaExpanded: boolean | null = null;
  @Input() ariaPressed: boolean | null = null;
  @Input() fullWidth = false;
  @Input() cssClass = '';
  @Output() readonly activated = new EventEmitter<MouseEvent>();

  get classes(): string {
    return [
      'app-button',
      `app-button--${this.variant}`,
      this.fullWidth ? 'app-button--full-width' : '',
      this.cssClass,
    ].filter(Boolean).join(' ');
  }
}
