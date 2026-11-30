import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue';

/**
 * Only the rows in view of a big result (TODO §23): a query result can hold up to 50,000 rows, and putting every one in
 * the page made scrolling choppy from 20,000 (450,000 elements at 50,000; 140 ms a frame). The rows above and below the
 * view become two spacer rows of the same height, so the scrollbar, the sticky header and the column widths behave as
 * before. Rows are one line high (`.dv-grid` cells do not wrap); the height is measured from a drawn row.
 *
 * Off below `min` rows: the Data tab's pages (200 rows) and small results render as they always did.
 */
const OVERSCAN = 30;

export function useVirtualRows(count: Ref<number>, scroller: Ref<HTMLElement | null>, min = 300) {
  const on = computed(() => count.value > min);
  const top = ref(0);
  const height = ref(0);
  /** One row's height; 24 px until a drawn row says otherwise. */
  const rowH = ref(24);
  /** The sticky header's height: the first row starts below it. */
  const headH = ref(0);

  let frame = 0;
  const read = () => {
    frame = 0;
    const el = scroller.value;
    if (!el) return;
    top.value = el.scrollTop;
    height.value = el.clientHeight;
    headH.value = el.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    // A drawn data row (not a spacer) gives the real height: fonts and zoom differ.
    const tr = el.querySelector<HTMLElement>('tbody tr[data-vrow]');
    const h = tr?.getBoundingClientRect().height;
    if (h && Math.abs(h - rowH.value) > 0.5) rowH.value = h;
  };
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(read);
  };

  let resize: ResizeObserver | null = null;
  watch(
    scroller,
    (el, old) => {
      old?.removeEventListener('scroll', onScroll);
      resize?.disconnect();
      if (!el) return;
      el.addEventListener('scroll', onScroll, { passive: true });
      resize = new ResizeObserver(onScroll);
      resize.observe(el);
      read();
    },
    { immediate: true, flush: 'post' },
  );
  // A new result, or Load more: measure again once it is drawn.
  watch(count, () => requestAnimationFrame(read), { flush: 'post' });
  onBeforeUnmount(() => {
    scroller.value?.removeEventListener('scroll', onScroll);
    resize?.disconnect();
    if (frame) cancelAnimationFrame(frame);
  });

  /** First and last+1 index drawn. The first is even, so the striped rows keep their colour while scrolling. */
  const range = computed(() => {
    const n = count.value;
    if (!on.value) return { start: 0, end: n };
    const h = rowH.value;
    let start = Math.max(0, Math.floor((top.value - headH.value) / h) - OVERSCAN);
    start -= start % 2;
    const end = Math.min(n, Math.ceil((top.value + height.value) / h) + OVERSCAN);
    return { start, end: Math.max(end, Math.min(n, start + 1)) };
  });
  const padTop = computed(() => (on.value ? range.value.start * rowH.value : 0));
  const padBottom = computed(() => (on.value ? (count.value - range.value.end) * rowH.value : 0));
  /** The indexes to draw, in order. */
  const indexes = computed(() => {
    const { start, end } = range.value;
    return Array.from({ length: end - start }, (_, k) => start + k);
  });
  return { on, indexes, padTop, padBottom };
}
