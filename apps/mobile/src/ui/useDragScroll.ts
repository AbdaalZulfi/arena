import { useCallback, useRef, type ComponentRef } from 'react';
import { Platform, type ScrollView } from 'react-native';

type Scroller = ComponentRef<typeof ScrollView>;

/** How far the mouse moves before it's a drag and not a click. */
const SLOP = 6;

/**
 * A sideways swiper you can also drag with a mouse (owner 2026-12-22: "i cant swipe in the your turn
 * section"). Touch and trackpads already scroll it; a browser gives a mouse nothing without a scrollbar.
 * Give `ref` to the horizontal ScrollView; letting go lands on a card, and a drag never presses what's
 * under it. Does nothing on phones and tablets.
 */
export function useDragScroll() {
  const scroll = useRef<Scroller | null>(null);
  const detach = useRef<(() => void) | null>(null);
  const ref = useCallback((view: Scroller | null) => {
    scroll.current = view;
    if (Platform.OS !== 'web') return;
    detach.current?.();
    detach.current = view ? attach(view.getScrollableNode() as unknown as HTMLElement) : null;
  }, []);
  return { ref, scroll };
}

function attach(node: HTMLElement): () => void {
  let from: { x: number; left: number; page: number } | null = null;
  let dragging = false;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const snap = node.style.scrollSnapType;
  /** Where each card comes to rest, by the same alignment the browser snaps to. */
  const stops = (): number[] => {
    const max = node.scrollWidth - node.clientWidth;
    return [...(node.firstElementChild?.children ?? [])].map((c) => {
      const card = c as HTMLElement;
      const centred = getComputedStyle(card).scrollSnapAlign.includes('center');
      const left = centred ? card.offsetLeft - (node.clientWidth - card.offsetWidth) / 2 : card.offsetLeft;
      return Math.max(0, Math.min(max, left));
    });
  };
  const nearest = (left: number): number =>
    stops().reduce((best, s, i, all) => (Math.abs(s - left) < Math.abs((all[best] ?? 0) - left) ? i : best), 0);

  let page = 0;
  /** Where the card it's heading for is now: a sheet can change width while its cards move. */
  const target = (): number => stops()[page] ?? 0;
  /** Hands the swiper back to the browser's own snapping, once it is on its card. */
  const rest = () => {
    clearTimeout(settle);
    node.removeEventListener('scrollend', ended);
    if (Math.abs(node.scrollLeft - target()) > 1) node.scroll({ left: target(), behavior: 'instant' });
    node.style.scrollSnapType = snap;
  };
  // The drag's own last step ends a scroll too: only the one that reached the card counts, or the
  // browser snaps back to the card it came from.
  const ended = () => {
    if (Math.abs(node.scrollLeft - target()) <= 1) rest();
  };

  const move = (e: PointerEvent) => {
    if (!from) return;
    const dx = e.clientX - from.x;
    if (!dragging) {
      if (Math.abs(dx) < SLOP) return;
      dragging = true;
      clearTimeout(settle);
      node.removeEventListener('scrollend', ended);
      node.style.setProperty('scroll-snap-type', 'none', 'important');
      node.style.cursor = 'grabbing';
      document.body.style.userSelect = 'none';
    }
    node.scrollLeft = from.left - dx;
  };
  const up = (e: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    const start = from;
    from = null;
    if (!start || !dragging) return;
    dragging = false;
    node.style.cursor = '';
    document.body.style.userSelect = '';
    // The click that follows a drag isn't a press on the card.
    const swallow = (c: MouseEvent) => {
      c.stopPropagation();
      c.preventDefault();
    };
    node.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => node.removeEventListener('click', swallow, { capture: true }), 0);
    // A short flick still turns one card; a long drag lands on the nearest.
    const dx = e.clientX - start.x;
    page = nearest(node.scrollLeft);
    if (page === start.page && Math.abs(dx) > 40) page = Math.max(0, Math.min(stops().length - 1, page + (dx < 0 ? 1 : -1)));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Not every browser says when a scroll ends, and one already on its card never does.
    // scroll(), not scrollTo(): React Native Web puts its own scrollTo({ x, y }) on the element.
    node.addEventListener('scrollend', ended);
    settle = setTimeout(rest, 900);
    node.scroll({ left: target(), behavior: still ? 'auto' : 'smooth' });
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || node.scrollWidth <= node.clientWidth + 1) return;
    from = { x: e.clientX, left: node.scrollLeft, page: nearest(node.scrollLeft) };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  // A picture under the mouse would be picked up and dragged instead.
  const noGhost = (e: DragEvent) => e.preventDefault();
  node.addEventListener('pointerdown', down);
  node.addEventListener('dragstart', noGhost);
  return () => {
    clearTimeout(settle);
    node.removeEventListener('scrollend', ended);
    node.removeEventListener('pointerdown', down);
    node.removeEventListener('dragstart', noGhost);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
  };
}
