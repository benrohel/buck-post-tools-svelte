<script lang="ts">
  import { onMount } from 'svelte';

  import { RefreshCcw, Download, CircleX } from 'lucide-svelte';
  import { SyncLoader } from 'svelte-loading-spinners';
  import path from 'path';

  import CheckboxDropdown from '@/components/MultiSelect/CheckboxDropdown.svelte';
  import Toggle from '@/components/Toggle/Toggle.svelte';
  import FileBrowser from '@/components/FileBrowser/FileBrowser.svelte';

  import { buck5Server } from '@/stores/server-store';
  import { appStore, type AppStore } from '@/stores/app-store';
  import { createShotBins, localAppStore } from '@/stores/local-storage';
  import { buck5ShotLibraryStore } from '@/stores/buck5-shot-library-store';
  import { notifications } from '@/stores/notifications-store';

  import {
    getShotFilesTree,
    collectFolderNamesByLevel,
    filterByDepth,
    SHOT_VIDEO_EXTENSIONS,
    SHOT_IMAGE_EXTENSIONS,
  } from '@/api/files/buck5-file-browser';
  import { PROJECT_ROOT } from '@/api/files/files';
  import { evalES } from '@/lib/utils/bolt';
  import { openFile, revealInFinder } from '@/lib/utils/utils';
  import type { PathItem } from '@/api/exporter';

  import { logModule } from '@/lib/logger';
  const log = logModule('shot-explorer');

  // tif/tiff and jpg/jpeg are matched together, see filterByExtension
  const extensionNames = [...SHOT_VIDEO_EXTENSIONS, ...SHOT_IMAGE_EXTENSIONS]
    .map((ext) => ext.slice(1))
    .filter((ext) => ext !== 'tiff' && ext !== 'jpeg')
    .map((ext) => ({ value: ext, label: ext }));

  let filteredItems: PathItem[] = [];
  let isLoading = false;
  let prefix = '';
  let isBuck5 = true;
  let fileBrowserRef: FileBrowser;
  let selectedItemIds: Set<string> = new Set();
  let onlyShowLatestVersions = true;
  let flattenView = false;
  $: isPremiere = $appStore.appId === 'PPRO';
  // Selected values per filter, an empty list means "All"
  let selectedSequences: string[] = [];
  let selectedShots: string[] = [];
  let selectedTasks: string[] = [];
  let selectedExtensions: string[] = [];

  // The store lists start with an "All ..." entry (value ''), the dropdowns
  // have their own "All" row so it is dropped here.
  const toDropdownItems = (options: { value: string; label: string }[]) =>
    options
      .filter((o) => o.value !== '')
      .map((o) => ({ value: o.value, label: o.label }));

  $: shotNames = toDropdownItems($buck5ShotLibraryStore.shotNames);
  $: sequenceNames = toDropdownItems($buck5ShotLibraryStore.sequenceNames);
  $: taskNames = toDropdownItems($buck5ShotLibraryStore.taskNames);
  $: pathStructure = $buck5ShotLibraryStore.pathStructure;
  $: existingMediaFiles = $buck5ShotLibraryStore.existingMediaFiles;

  const matchesSelection = (selection: string[], name: string): boolean =>
    selection.length === 0 || selection.includes(name);

  $: depthFilters = [
    (node: PathItem) => node.name.match('Shots'), // Level 0: only folders containing 'Shots'
    (node: PathItem) => matchesSelection(selectedSequences, node.name), // Level 1: sequences
    (node: PathItem) => matchesSelection(selectedShots, node.name), // Level 2: shots
    (node: PathItem) => matchesSelection(selectedTasks, node.name), // Level 3: tasks
  ];

  $: filteredItemsAfterDepth = filterByDepth(
    pathStructure,
    depthFilters,
    onlyShowLatestVersions,
  );

  // Additional filtering by extension
  $: filteredItems = filterByExtension(
    filteredItemsAfterDepth,
    selectedExtensions,
  );

  // Flat view: every visible file at the root, in tree order, without folders.
  // Node ids are unchanged so selection and import handlers keep working.
  $: displayedItems = flattenView
    ? getAllFilesFromTree(filteredItems).map((node) => ({
        ...node,
        parentId: null,
      }))
    : filteredItems;

  const saveFilterSettings = () => {
    appStore.update((s: AppStore) => ({
      ...s,
      latestBuck5LibrarySettings: {
        sequenceName: selectedSequences,
        shotName: selectedShots,
        taskName: selectedTasks,
        extensionName: selectedExtensions,
      },
    }));
    localAppStore.set($appStore);
  };

  /**
   * Saved filters are lists of values. Older versions saved a single string
   * ('' or e.g. 'All Shots' meaning everything), so both shapes are accepted.
   * Values that no longer exist in the library are dropped.
   */
  const normalizeFilterSelection = (
    saved: unknown,
    options: { value: string }[],
  ): string[] => {
    const values = Array.isArray(saved)
      ? saved
      : typeof saved === 'string' && saved !== ''
        ? [saved]
        : [];
    const available = new Set(options.map((o) => o.value));
    return values.filter(
      (v): v is string => typeof v === 'string' && available.has(v),
    );
  };

  const loadShotLibrary = async (settings?: any) => {
    const projectFile = await evalES(`getProjectFile()`, false);

    // if (!PROJECT_ROOT(projectFile)) {

    //   notifications.error(
    //     'You need to be connected to a Buck 5 server to use this feature',
    //     3000,
    //   );
    //   return;
    // }
    // isLoading = true;

    const existingMediaFilesData = JSON.parse(
      await evalES(`collectAllFilePaths()`, false),
    ) as string[];
    const rootFolder = PROJECT_ROOT(projectFile);

    if (!rootFolder) {
      notifications.error(
        'You need to be connected to a Buck 5 server to use this feature',
        3000,
      );
      return;
    }
    const res = await getShotFilesTree(rootFolder, isBuck5, prefix);

    const folderNames = collectFolderNamesByLevel(res);

    const shotNamesData = [
      { value: '', label: 'All Shots', selected: true },
      ...(folderNames[2] || []).map((shotName) => ({
        value: shotName,
        label: shotName,
        selected: true,
      })),
    ];
    const sequenceNamesData = [
      { value: '', label: 'All Sequences', selected: true },
      ...(folderNames[1] || []).map((sequenceName) => ({
        value: sequenceName,
        label: sequenceName,
        selected: true,
      })),
    ];
    const taskNamesData = [
      { value: '', label: 'All Tasks', selected: true },
      ...(folderNames[3] || []).map((taskName) => ({
        value: taskName,
        label: taskName,
        selected: true,
      })),
    ];

    // Update the store with new data
    buck5ShotLibraryStore.update((store) => ({
      ...store,
      pathStructure: res,
      shotNames: shotNamesData,
      sequenceNames: sequenceNamesData,
      taskNames: taskNamesData,
      existingMediaFiles: existingMediaFilesData,
      lastUpdated: new Date(),
      isLoaded: true,
    }));

    applyStoredFilterSettings(settings, {
      sequences: sequenceNamesData,
      shots: shotNamesData,
      tasks: taskNamesData,
    });
    isLoading = false;
  };

  // Apply saved filter settings from appStore. Options are passed explicitly
  // right after a load, since the reactive lists are not updated yet.
  const applyStoredFilterSettings = (
    settings: any,
    options: {
      sequences: { value: string }[];
      shots: { value: string }[];
      tasks: { value: string }[];
    } = { sequences: sequenceNames, shots: shotNames, tasks: taskNames },
  ) => {
    selectedSequences = normalizeFilterSelection(
      settings?.sequenceName,
      options.sequences,
    );
    selectedShots = normalizeFilterSelection(settings?.shotName, options.shots);
    selectedTasks = normalizeFilterSelection(settings?.taskName, options.tasks);
    selectedExtensions = normalizeFilterSelection(
      settings?.extensionName,
      extensionNames,
    );
  };

  // Function to filter files by extension, an empty list keeps every file
  const filterByExtension = (
    items: PathItem[],
    extensionFilters: string[],
  ): PathItem[] => {
    if (extensionFilters.length === 0) {
      return items; // No filter applied, return all items
    }

    const accepted = extensionFilters.flatMap((ext) => {
      const e = ext.toLowerCase();
      if (e === 'tif') return ['.tif', '.tiff'];
      if (e === 'jpg') return ['.jpg', '.jpeg'];
      return [`.${e}`];
    });

    const filterNodeRecursively = (node: PathItem): PathItem | null => {
      if (node.type === 'file') {
        // Sequence names end with the frame range, so match on the pattern
        const fileName = (node.metadata?.pattern ?? node.name).toLowerCase();
        const hasExtension = accepted.some((ext) => fileName.endsWith(ext));
        return hasExtension ? node : null;
      } else if (node.type === 'folder') {
        // For folders, recursively filter children
        const filteredChildren = node.children
          ? (node.children
              .map((child) => filterNodeRecursively(child))
              .filter((child) => child !== null) as PathItem[])
          : [];

        // Keep folder if it has any matching children
        if (filteredChildren.length > 0) {
          return {
            ...node,
            children: filteredChildren,
          };
        }
      }
      return null;
    };

    return items
      .map((item) => filterNodeRecursively(item))
      .filter((item) => item !== null) as PathItem[];
  };

  const clearFilters = () => {
    // Reset all filters to "All"
    selectedSequences = [];
    selectedShots = [];
    selectedTasks = [];
    selectedExtensions = [];
    saveFilterSettings();
  };

  // Image sequences are imported from their first frame with isSequence set,
  // everything else (videos, stills) is imported as a single file.
  const getImportOptions = (
    node: PathItem | null,
    fallbackPath: string,
  ): { filepath: string; isSequence: boolean } => {
    const firstFrame = node?.metadata?.isSequence
      ? node.metadata.files?.[0]
      : undefined;
    return firstFrame
      ? { filepath: firstFrame, isSequence: true }
      : { filepath: node?.path ?? fallbackPath, isSequence: false };
  };

  // ".../shots/{sequence}/{shot}/{task}/..." -> "{shot}"
  const getShotName = (filePath: string): string | undefined => {
    const parts = filePath.split(/[\\/]/);
    const shotsIndex = parts.findIndex((p) => p.toLowerCase() === 'shots');
    return shotsIndex >= 0 ? parts[shotsIndex + 2] || undefined : undefined;
  };

  // Imports go into the bin selected in the Project panel (Premiere),
  // inside a sub bin named after the shot when "shot folders" is on.
  // Read once per import batch, the selected bin changes after each import
  const getTargetBinId = async (): Promise<string | undefined> =>
    isPremiere ? (await evalES('getImportTargetBinId()')) || undefined : undefined;

  const importNode = (
    node: PathItem | null,
    fallbackPath: string,
    targetBinNodeId?: string,
  ) => {
    const importOptions = {
      ...getImportOptions(node, fallbackPath),
      targetBinNodeId,
      subBinName:
        isPremiere && $createShotBins
          ? getShotName(node?.path ?? fallbackPath)
          : undefined,
    };
    evalES(`importMediaFile(${JSON.stringify(importOptions)})`).then((res) => {
      res ? true : false;
    });
  };

  const findFileNode = (nodes: PathItem[], id: string): PathItem | null => {
    for (const node of nodes) {
      if (node.id === id) return node;
      if (node.children && node.children.length > 0) {
        const found = findFileNode(node.children, id);
        if (found) return found;
      }
    }
    return null;
  };

  // Handler for file browser events
  const handleOpenFile = (
    event: CustomEvent<{ fileId: string; filePath: string }>,
  ) => {
    const node = findFileNode(filteredItems, event.detail.fileId);
    openFile(getImportOptions(node, event.detail.filePath).filepath);
  };

  // Sequences are revealed through their first frame (the node path is a #### pattern)
  const handleRevealFile = (
    event: CustomEvent<{ fileId: string; filePath: string }>,
  ) => {
    const node = findFileNode(filteredItems, event.detail.fileId);
    revealInFinder(getImportOptions(node, event.detail.filePath).filepath);
  };

  const handleImportFile = async (
    event: CustomEvent<{ fileId: string; filePath: string }>,
  ) => {
    importNode(
      findFileNode(filteredItems, event.detail.fileId),
      event.detail.filePath,
      await getTargetBinId(),
    );
  };

  const handleImportFiles = async (
    event: CustomEvent<{ fileIds: string[]; filePaths: string[] }>,
  ) => {
    const targetBinNodeId = await getTargetBinId();
    for (let i = 0; i < event.detail.filePaths.length; i++) {
      importNode(
        findFileNode(filteredItems, event.detail.fileIds[i]),
        event.detail.filePaths[i],
        targetBinNodeId,
      );
    }
  };

  const handleSelectionChange = (
    event: CustomEvent<{ selectedIds: Set<string> }>,
  ) => {
    selectedItemIds = event.detail.selectedIds;
  };

  const importAllVisible = async () => {
    if (fileBrowserRef) {
      const targetBinNodeId = await getTargetBinId();
      for (const node of getAllFilesFromTree(filteredItems)) {
        importNode(node, node.path, targetBinNodeId);
      }
    }
  };

  const importSelectedItems = async () => {
    if (fileBrowserRef && selectedItemIds.size > 0) {
      const targetBinNodeId = await getTargetBinId();
      for (const node of fileBrowserRef.getSelectedItems()) {
        importNode(node, node.path, targetBinNodeId);
      }
    }
  };

  // Helper to get all file nodes from tree recursively
  const getAllFilesFromTree = (nodes: PathItem[]): PathItem[] => {
    let files: PathItem[] = [];

    for (const node of nodes) {
      if (node.type === 'file') {
        files.push(node);
      }
      if (node.children && node.children.length > 0) {
        files = files.concat(getAllFilesFromTree(node.children));
      }
    }

    return files;
  };

  onMount(() => {
    // Only load if not already loaded
    log.debug('ShotExplorer', 'onMount', 'ShotExplorer mounted', {
      buck5Server: $buck5Server,
      isLoaded: $buck5ShotLibraryStore.isLoaded,
    });
    if ($buck5Server && !$buck5ShotLibraryStore.isLoaded) {
      loadShotLibrary($appStore.latestBuck5LibrarySettings);
    } else {
      // Data is already loaded, just apply stored filter settings
      applyStoredFilterSettings($appStore.latestBuck5LibrarySettings);
    }
  });
</script>

<div>
  {#if !$buck5Server}
    <div>You need to be connected to Buck server to use this feature.</div>
  {:else}
    <div>
      <div class="flex-row-between">
        <div class="flex-row-start">
          <Toggle bind:checked={onlyShowLatestVersions} />
          <span>latest versions</span>
          <Toggle bind:checked={flattenView} />
          <span>flatten</span>
          {#if isPremiere}
            <Toggle bind:checked={$createShotBins} />
            <span title="Import each shot into its own bin, inside the bin selected in the Project panel"
              >shot folders</span
            >
          {/if}
        </div>
        <div class="flex-row-end">
          {#if $buck5ShotLibraryStore.lastUpdated}
            <span class="last-updated-text">
              Updated: {$buck5ShotLibraryStore.lastUpdated.toLocaleTimeString()}
            </span>
          {/if}
          <button
            on:click={() =>
              loadShotLibrary($appStore.latestBuck5LibrarySettings)}
          >
            <RefreshCcw size={16} />
          </button>
          <button
            on:click={importSelectedItems}
            disabled={selectedItemIds.size === 0}
            style={`padding: 2px;${selectedItemIds.size === 0 ? 'opacity: 0.5;' : 'background-color:#086ce7;'}`}
            title="Import Selected ({selectedItemIds.size} items)"
          >
            <Download size={16} /> Selected ({selectedItemIds.size})
          </button>
          <button on:click={importAllVisible} title="Import All Visible">
            <Download size={16} /> All
          </button>
        </div>
      </div>
      <div class="flex-row-start">
        {#if !isBuck5}
          <div>
            <input type="text" bind:value={prefix} placeholder="prefix" />
          </div>
          <CheckboxDropdown
            items={sequenceNames}
            allLabel="All Shots"
            pluralLabel="shots"
            bind:selected={selectedSequences}
            onChange={saveFilterSettings}
          />
        {:else}
          <CheckboxDropdown
            items={sequenceNames}
            allLabel="All Sequences"
            pluralLabel="sequences"
            bind:selected={selectedSequences}
            onChange={saveFilterSettings}
          />
          <CheckboxDropdown
            items={shotNames}
            allLabel="All Shots"
            pluralLabel="shots"
            bind:selected={selectedShots}
            onChange={saveFilterSettings}
          />
        {/if}
        <CheckboxDropdown
          items={taskNames}
          allLabel="All Tasks"
          pluralLabel="tasks"
          bind:selected={selectedTasks}
          onChange={saveFilterSettings}
        />
        <CheckboxDropdown
          items={extensionNames}
          allLabel="All Extensions"
          pluralLabel="extensions"
          bind:selected={selectedExtensions}
          onChange={saveFilterSettings}
        />
        <button on:click={clearFilters}>
          <CircleX size={16} />
        </button>
      </div>
      {#if isLoading}
        <div
          style="display: flex; justify-content: center; align-items: center; height: 100%;"
        >
          <SyncLoader color="#adadad" size="20" />
        </div>
      {:else}
        <FileBrowser
          bind:this={fileBrowserRef}
          items={displayedItems}
          existingFiles={existingMediaFiles}
          showFileActions={true}
          allowMultiSelect={true}
          on:openFile={handleOpenFile}
          on:revealFile={handleRevealFile}
          on:importFile={handleImportFile}
          on:importFiles={handleImportFiles}
          on:selectionChange={handleSelectionChange}
        />
      {/if}
    </div>
  {/if}
</div>

<style lang="scss">
  @use '../../variables.scss' as *;

  @import url('https://fonts.googleapis.com/css2?family=Roboto+Mono:ital,wght@0,100..700;1,100..700&display=swap');

  .flex-row-start {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
    position: relative;
  }

  .flex-row-end {
    display: flex;
    flex-direction: row;
    align-items: center;
    margin: 2px;
    position: relative;
  }
  .export-path-builder {
    color: #e0e0e0;
    padding: 4px;
    border-radius: 5px;
    border: 1px solid #444;
    margin-top: 4px;
  }

  .header {
    display: flex;
    flex-direction: column;
    margin-bottom: 8px;
    gap: 4px;
  }

  .header h2 {
    margin: 0;
    font-size: 18px;
  }

  .actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 4px;
    width: 100%;
  }

  select {
    background-color: #3a3a3a;
    border: 1px solid #555;
    color: #e0e0e0;
    padding: 5px;
    border-radius: 3px;
  }
  .last-updated-text {
    font-size: 11px;
    color: #888;
    font-style: italic;
    margin-right: 8px;
  }
</style>
