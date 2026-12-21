/**
 * Small UI helpers shared by views: action buttons, local date, and amount /
 * account-type formatting. Inputs are plain strings; outputs are DOM nodes or
 * display strings. No DB or app-state access.
 */

/**
 * Create a small secondary action button wired to an onClick handler.
 * Inputs: visible label and callback. Output: button element.
 */
export function makeActionButton(
  label: string,
  onClick: () => void,
): HTMLButtonElement {
  const button: HTMLButtonElement = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary-button';
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

/**
 * Return today's date in local time as YYYY-MM-DD.
 * Inputs: none. Output: en-CA formatted date string.
 */
export function todayLocal(): string {
  // en-CA formats as YYYY-MM-DD in the user's local time zone.
  return new Date().toLocaleDateString('en-CA');
}

/**
 * Turn typed cents digits into a dollars-and-cents display string.
 * Input: digit string. Output: formatted string, or empty for invalid input.
 */
export function formatAmountFromDigits(digits: string): string {
  const cents = Number.parseInt(digits, 10);
  if (Number.isNaN(cents)) return '';
  return (cents / 100).toFixed(2);
}

/**
 * Human label for an account subtype key.
 * Input: subtype string. Output: display label, falling back to the input.
 */
export function formatAccountType(subtype: string): string {
  const labels: Record<string, string> = {
    checking: 'Checking',
    savings: 'Savings',
    cash: 'Cash',
    gift_card: 'Gift Card',
    credit_card: 'Credit Card',
    loan: 'Loan',
    other: 'Other',
  };
  return labels[subtype] ?? subtype;
}
