type Child = Node | string | null | false | undefined;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, className = '', ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const c of children) if (c !== null && c !== false && c !== undefined) node.append(c);
  return node;
}

export function img(src: string, alt: string, className = ''): HTMLImageElement {
  const node = el('img', className);
  node.src = src;
  node.alt = alt;
  node.draggable = false;
  return node;
}

/** Events the HUD and the input layer use to talk without knowing about each other. */
export const PAUSE_EVENT = 'safari:pause';

/** Toggles a layout class on <html> and lets the canvas refit to the new free space. */
export function setRootClass(name: string, on: boolean): void {
  const list = document.documentElement.classList;
  if (list.contains(name) === on) return;
  list.toggle(name, on);
  window.dispatchEvent(new Event('resize'));
}
