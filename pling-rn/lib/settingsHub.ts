/* Tiny event hub to open the Home settings sheet from anywhere (the profile sheet's gear / Edit
   schedule) WITHOUT cross-tab navigation. Mirrors lib/linkup.ts.

   Why an event hub instead of router.navigate: the settings sheet is an RN <Modal> living in the
   Home screen, and RN Modals present at the window root — so it appears over whatever tab is focused
   regardless of where it's mounted. The Home screen is always mounted (it's the initial route), so a
   plain event reaches it from any tab. router.navigate, by contrast, switches tabs and was
   interrupting the profile sheet's own Modal exit mid-animation, leaving a stuck transparent scrim
   that froze the screen and swallowed the settings present. */
export type SettingsView = 'schedule' | 'notif' | 'main';

let listener: ((v: SettingsView) => void) | null = null;

/** Home registers here (single subscriber). Returns an unsubscribe. */
export function onOpenSettings(fn: (v: SettingsView) => void): () => void {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}

/** Open the Home settings sheet at a given sub-view (no-op if Home isn't mounted yet). */
export function openSettings(v: SettingsView) { listener?.(v); }
