<script lang="ts">
  // ═══════════════════════════════════════════════════════════
  // 1. SVELTE IMPORTS
  // ═══════════════════════════════════════════════════════════
  import { onDestroy, tick } from 'svelte';

  // ═══════════════════════════════════════════════════════════
  // 2. THIRD-PARTY IMPORTS
  // ═══════════════════════════════════════════════════════════
  import { ChevronDown } from 'lucide-svelte';

  // ═══════════════════════════════════════════════════════════
  // 8. TYPE DEFINITIONS
  // ═══════════════════════════════════════════════════════════
  interface CheckboxDropdownItem {
    value: string;
    label: string;
  }

  // ═══════════════════════════════════════════════════════════
  // 9. PROPS
  // ═══════════════════════════════════════════════════════════
  /** Available options. */
  export let items: CheckboxDropdownItem[] = [];
  /** Selected values. An empty array means "All" (no filtering). */
  export let selected: string[] = [];
  /** Label shown when nothing is selected, e.g. "All Shots". */
  export let allLabel: string = 'All';
  /** Plural noun used in the summary, e.g. "shots" → "3 shots". */
  export let pluralLabel: string = 'items';
  /** Show a search field once the list is longer than this. */
  export let searchThreshold: number = 8;
  export let onChange: (selected: string[]) => void = () => {};

  // ═══════════════════════════════════════════════════════════
  // 11. LOCAL STATE
  // ═══════════════════════════════════════════════════════════
  let open = false;
  let search = '';
  let root: HTMLDivElement;
  let trigger: HTMLButtonElement;
  let searchInput: HTMLInputElement;
  let panelStyle = '';

  // ═══════════════════════════════════════════════════════════
  // 12. REACTIVE DECLARATIONS
  // ═══════════════════════════════════════════════════════════
  $: selectedSet = new Set(selected);
  $: summary = getSummary(selected, items);
  $: showSearch = items.length > searchThreshold;
  $: visibleItems = search
    ? items.filter((item) =>
        item.label.toLowerCase().includes(search.toLowerCase()),
      )
    : items;

  // ═══════════════════════════════════════════════════════════
  // 13. FUNCTIONS
  // ═══════════════════════════════════════════════════════════
  const getSummary = (
    values: string[],
    options: CheckboxDropdownItem[],
  ): string => {
    if (values.length === 0) return allLabel;
    if (values.length === 1) {
      return options.find((o) => o.value === values[0])?.label ?? values[0];
    }
    return `${values.length} ${pluralLabel}`;
  };

  const setSelected = (values: string[]) => {
    selected = values;
    onChange(selected);
  };

  const toggleValue = (value: string) => {
    if (selectedSet.has(value)) {
      setSelected(selected.filter((v) => v !== value));
    } else {
      // Keep the order of the options list
      const next = new Set([...selected, value]);
      setSelected(items.map((i) => i.value).filter((v) => next.has(v)));
    }
  };

  // The list is position: fixed so it can't be clipped by scrolling parents
  const positionPanel = () => {
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const maxHeight = Math.max(120, window.innerHeight - rect.bottom - 12);
    panelStyle = `top:${rect.bottom + 2}px; left:${rect.left}px; min-width:${rect.width}px; max-height:${maxHeight}px;`;
  };

  const openPanel = async () => {
    positionPanel();
    open = true;
    document.addEventListener('pointerdown', handlePointerDownOutside, true);
    window.addEventListener('resize', closePanel);
    await tick();
    searchInput?.focus();
  };

  const closePanel = () => {
    open = false;
    search = '';
    document.removeEventListener('pointerdown', handlePointerDownOutside, true);
    window.removeEventListener('resize', closePanel);
  };

  const togglePanel = () => (open ? closePanel() : openPanel());

  const handlePointerDownOutside = (event: PointerEvent) => {
    if (root && !root.contains(event.target as Node)) {
      closePanel();
    }
  };

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      closePanel();
      trigger?.focus();
    }
  };

  // ═══════════════════════════════════════════════════════════
  // 14. LIFECYCLE HOOKS
  // ═══════════════════════════════════════════════════════════
  onDestroy(closePanel);
</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="checkbox-dropdown" bind:this={root} on:keydown={handleKeydown}>
  <button
    type="button"
    class="trigger"
    class:active={selected.length > 0}
    bind:this={trigger}
    disabled={items.length === 0}
    title={selected.length > 1 ? selected.join(', ') : summary}
    on:click={togglePanel}
  >
    <span class="summary">{summary}</span>
    <ChevronDown size={14} strokeWidth={2.5} />
  </button>

  {#if open}
    <div class="panel" style={panelStyle}>
      {#if showSearch}
        <input
          class="search"
          type="text"
          placeholder="Search…"
          bind:this={searchInput}
          bind:value={search}
        />
      {/if}
      <ul>
        <li>
          <label>
            <input
              type="checkbox"
              checked={selected.length === 0}
              on:change={() => setSelected([])}
            />
            <span>{allLabel}</span>
          </label>
        </li>
        {#each visibleItems as item (item.value)}
          <li>
            <label>
              <input
                type="checkbox"
                checked={selectedSet.has(item.value)}
                on:change={() => toggleValue(item.value)}
              />
              <span>{item.label}</span>
            </label>
          </li>
        {/each}
        {#if visibleItems.length === 0}
          <li class="empty">No match</li>
        {/if}
      </ul>
    </div>
  {/if}
</div>

<style lang="scss">
  @use '../../variables.scss' as *;

  .checkbox-dropdown {
    position: relative;
    width: 100%;
    min-width: 0;
  }

  .trigger {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    width: 100%;
    height: 24px;
    padding: 0 6px;
    border: 1px solid $dimmed-font-color;
    border-radius: 4px;
    background-color: $extra-dark;
    color: inherit;
    cursor: pointer;

    &.active {
      border-color: #1473e6;
    }

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }
  }

  .summary {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .panel {
    position: fixed;
    z-index: 10000;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 4px;
    border: 1px solid $dimmed-font-color;
    border-radius: 4px;
    background-color: $extra-dark;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
  }

  .search {
    margin-bottom: 4px;
  }

  ul {
    overflow-y: auto;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li label {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 6px;
    padding: 3px 4px;
    white-space: nowrap;
    cursor: pointer;

    &:hover {
      background-color: $dimmed-font-color;
    }
  }

  li.empty {
    padding: 3px 4px;
    opacity: 0.6;
  }

  // The global `input` style (index.scss) adds padding and a min-height,
  // reset them so the box stays a 12px square.
  input[type='checkbox'] {
    box-sizing: border-box;
    flex: 0 0 12px;
    width: 12px;
    min-width: 12px;
    max-width: 12px;
    height: 12px;
    min-height: 12px;
    max-height: 12px;
    padding: 0;
    margin: 0;
    border: 1px solid $dimmed-font-color;
    border-radius: 0;
    background-color: $darkest;
    appearance: none;
    -webkit-appearance: none;
    cursor: pointer;

    &:checked {
      background-color: #1473e6;
    }
  }
</style>
