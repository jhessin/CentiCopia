/**
 * View switching. Controls which panel is visible and the mobile menu.
 * Side effects: toggles DOM classes/hidden attributes on static elements.
 */
import { menuToggle, viewMenu } from './dom';
import { state } from './state';

/** Wire the mobile menu toggle button once. */
export function setupMenuToggle(): void {
  menuToggle.addEventListener('click', (): void => {
    const open: boolean = menuToggle.getAttribute('aria-expanded') === 'true';
    menuToggle.setAttribute('aria-expanded', String(!open));
    viewMenu.classList.toggle('is-open', !open);
  });
}

/** Show one view panel and mark its tab active. */
export function showView(name: string): void {
  const viewTabs = document.querySelectorAll<HTMLButtonElement>('.view-tab');
  const views = document.querySelectorAll<HTMLElement>(
    '#view-accounts, #view-parties, #view-categories, #view-import',
  );
  for (const tab of viewTabs) {
    const isAccountsTab = tab.dataset.view === 'accounts';
    const active =
      tab.dataset.view === name &&
      !(
        isAccountsTab &&
        name === 'accounts' &&
        state.selectedAccountId !== null
      );
    tab.classList.toggle('is-active', active);
  }
  for (const view of views) view.hidden = view.id !== `view-${name}`;
  viewMenu.classList.remove('is-open');
  menuToggle.setAttribute('aria-expanded', 'false');
}

/** Wire the view tabs to showView; accounts tab clears any selection first. */
export function setupViewTabs(onAccounts: () => void): void {
  const viewTabs = document.querySelectorAll<HTMLButtonElement>('.view-tab');
  for (const tab of viewTabs) {
    tab.addEventListener('click', (): void => {
      const name: string = tab.dataset.view ?? 'accounts';
      if (name === 'accounts') onAccounts();
      showView(name);
    });
  }
}
