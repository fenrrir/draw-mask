import type { TextInput } from '../draw/tools/text';

/**
 * Barra de digitação no alto da tela (acima do teclado do iPad): campo, ✅ e ✖️.
 * O campo aceita várias linhas; o texto aparece no papel enquanto a criança digita.
 */
export class TextBar implements TextInput {
  private readonly bar: HTMLDivElement;
  private readonly field: HTMLTextAreaElement;
  private onInput: (text: string) => void = () => {};
  private onDone: (commit: boolean) => void = () => {};

  constructor() {
    this.bar = document.createElement('div');
    this.bar.className = 'text-bar hidden';
    const icon = document.createElement('span');
    icon.className = 'text-bar-icon';
    icon.textContent = '📝';
    this.field = document.createElement('textarea');
    this.field.rows = 1;
    this.field.setAttribute('aria-label', 'Texto');
    this.field.setAttribute('autocapitalize', 'characters');
    this.field.addEventListener('input', () => {
      this.fit();
      this.onInput(this.field.value);
    });
    const ok = document.createElement('button');
    ok.className = 'tool';
    ok.textContent = '✅';
    ok.setAttribute('aria-label', 'Escrever no desenho');
    ok.addEventListener('click', () => this.onDone(true));
    const cancel = document.createElement('button');
    cancel.className = 'tool';
    cancel.textContent = '✖️';
    cancel.setAttribute('aria-label', 'Descartar o texto');
    cancel.addEventListener('click', () => this.onDone(false));
    this.bar.append(icon, this.field, ok, cancel);
    document.body.append(this.bar);
  }

  open(onInput: (text: string) => void, onDone: (commit: boolean) => void): void {
    this.onInput = onInput;
    this.onDone = onDone;
    this.field.value = '';
    this.fit();
    this.bar.classList.remove('hidden');
    // Foco dentro do gesto do usuário, para o iOS abrir o teclado.
    this.field.focus();
  }

  close(): void {
    this.bar.classList.add('hidden');
    this.field.blur();
    this.onInput = () => {};
    this.onDone = () => {};
  }

  /** Cresce até 3 linhas. */
  private fit(): void {
    this.field.rows = Math.min(3, Math.max(1, this.field.value.split('\n').length));
  }
}
