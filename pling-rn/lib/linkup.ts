/* Tiny event hub for the "You're linking up" celebration screen.
   Anything that learns a pling was accepted calls fireLinkUp(payload);
   the LinkUpHost (mounted once in app/_layout) renders it. Keeping this a
   plain module avoids threading props/context through every screen. */

export type LinkUpPayload = {
  /** sub-line, e.g. "Emily said yes — heading out now" */
  sub: string;
  /** 1–2 avatar initials, viewer first, e.g. ['A', 'EC'] */
  initials: string[];
  /** pill: activity emoji + label, e.g. "☕" + "Thompson Library · 3:30 PM" */
  pillEmoji: string;
  pillText: string;
};

let listener: ((p: LinkUpPayload) => void) | null = null;

/** LinkUpHost registers here (single subscriber). Returns an unsubscribe. */
export function onLinkUp(fn: (p: LinkUpPayload) => void): () => void {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}

/** Show the link-up celebration (no-op if the host isn't mounted yet). */
export function fireLinkUp(p: LinkUpPayload) {
  listener?.(p);
}
