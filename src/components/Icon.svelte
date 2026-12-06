<script lang="ts" module>
  import type { IconName } from '../util/icons';

  // Each icon's Lucide name, so it plays its own motion when pressed
  // (startIconMotion, style.md §11.5).
  const LUCIDE: Record<IconName, string> = {
    menu: 'menu',
    grid: 'layout-grid',
    list: 'list',
    eye: 'eye',
    eyeOff: 'eye-off',
    search: 'search',
    x: 'x',
    plus: 'plus',
    trash: 'trash-2',
    settings: 'settings',
    star: 'star',
    bookmark: 'bookmark',
    library: 'library',
    book: 'book-open',
    film: 'film',
    tv: 'tv',
    quote: 'quote',
    progress: 'clock',
    stop: 'ban',
    calendar: 'calendar',
    chevronLeft: 'chevron-left',
    chevronRight: 'chevron-right',
    check: 'check',
    checkAll: 'check-check',
    edit: 'pencil',
    share: 'share-2',
    chart: 'chart-column',
    barcode: 'scan-barcode',
    queue: 'list-ordered',
    grip: 'grip-vertical',
    arrowUp: 'arrow-up',
    arrowDown: 'arrow-down',
    shuffle: 'shuffle',
    select: 'square-check',
    tag: 'tag'
  };
</script>

<script lang="ts">
  import { icons } from '../util/icons';

  let { name }: { name: IconName } = $props();
</script>

<!-- Trusted, inlined Lucide markup (src/util/icons.ts), never external data. -->
<!-- eslint-disable-next-line svelte/no-at-html-tags -->
{@html icons[name]().replace('<svg ', `<svg data-icon="${LUCIDE[name]}" `)}
