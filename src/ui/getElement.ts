/**
 * Required static DOM element lookup shared by the DOM catalogs.
 * Input: CSS selector and expected element type. Output: typed element.
 * Throws early when the page markup is missing an expected control.
 */
export function getElement<T extends Element>(selector: string): T {
  const element: T | null = document.querySelector<T>(selector);
  if (element === null) throw new Error(`Missing UI element: ${selector}`);
  return element;
}
