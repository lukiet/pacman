/** The building blocks the screens share. */
export interface Kit {
  button(label: string, onClick: () => void, className?: string): HTMLButtonElement;
  muteButton(): HTMLButtonElement;
  /** A full-screen layer. While one is up the input layer ignores game controls. */
  screen(name: string, label: string): {
    node: HTMLElement;
    onKey(handler: (e: KeyboardEvent) => void): void;
    close(): void;
  };
}
