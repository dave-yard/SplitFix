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

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'border-0 bg-[var(--accent)] px-[.9rem] py-[.55rem] text-white enabled:hover:bg-[var(--accent-hover)]',
  secondary: 'border border-[var(--border)] bg-white px-[.9rem] py-[.55rem] text-[var(--accent-strong)]',
  danger: 'border border-[var(--border)] bg-white px-[.9rem] py-[.55rem] text-[#991b1b]',
  text: 'mx-auto mt-[.8rem] block border-0 bg-transparent p-[.3rem] text-[var(--accent)]',
  icon: 'min-w-[2.4rem] border border-[var(--border)] bg-white p-[.35rem] text-[1.1rem] text-[var(--accent-strong)]',
  'icon-danger': 'min-w-[2.4rem] border border-[var(--border)] bg-white p-[.35rem] text-[1.1rem] text-[#991b1b]',
  list: 'flex min-w-[12rem] flex-1 items-center justify-between gap-4 border-0 bg-transparent px-[.9rem] py-[.55rem] text-left text-[1.15rem] font-bold',
  'group-open': 'flex w-full min-h-0 items-center gap-4 border-0 bg-transparent p-0 text-left text-inherit',
};

@Component({
  selector: 'app-button',
  host: { class: 'app-button-host contents' },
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
      'cursor-pointer rounded-[.7rem]',
      this.variant === 'group-open' ? '' : 'min-h-[2.55rem]',
      this.variant === 'list' ? '' : 'font-[650]',
      BUTTON_VARIANTS[this.variant],
      this.fullWidth ? 'app-button--full-width mt-4 w-full' : '',
      this.cssClass,
    ].filter(Boolean).join(' ');
  }
}
