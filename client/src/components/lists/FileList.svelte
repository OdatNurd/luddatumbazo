<script>
  import { api } from '$api';
  import { toast } from '$lib/toast.js';

  import LoadZone from '$components/LoadZone.svelte';
  import DataGrid from '$components/DataGrid.svelte';
  import Confirm from '$components/Confirm.svelte';
  import FileInfoDialog from '$components/dialogs/FileInfoDialog.svelte';
  import FileUploadDialog from '$components/dialogs/FileUploadDialog.svelte';

  import * as cells from '$lib/cells.js';

  // ---------------------------------------------------------------------------
  // Properties
  // ---------------------------------------------------------------------------

  // A key that is provided to the provided loader, to control what it does.
  export let loaderKey = undefined;

  // We can be used to gather session data in a variety of different ways. The
  // component accepts an async callback that is responsible for gathering the
  // data.
  //
  // The result of the callback should be a promise that resolves to an array of
  // short session objects.
  export let loader = async () => [];

  // After making the query, this function is invoked on the dataset that is
  // returned in order to filter the data set into the list of items that should
  // be displayed in the list.
  export let filter = result => result;

  // The number of expansions to display per page
  export let pageSize = 5;

  // The game that the files in the list belong to; its slug or ID is used for
  // the asset API calls and its name is shown in dialogs and confirmations.
  export let game = '';
  export let gameName = undefined;

  // The Files tab is always available; this is what it says when the game has
  // no attached files yet.
  export let emptyMessage = 'No files attached.';


  // ---------------------------------------------------------------------------

  // The file whose details are currently presented in the info dialog, if any.
  let infoFile = null;

  // Whether the upload dialog is open, and the reference to the confirmation
  // dialog used when deleting an existing file.
  let uploadOpen = false;
  let confirmModal = null;
  let deleting = false;
  let actionError = null;

  // Open the upload dialog; the panel header uses this so upload stays
  // available even when the file list itself cannot load.
  export function openUpload() {
    uploadOpen = true;
  }

  // Open the file info dialog for the file in the given row.
  const showInfo = row => infoFile = row;

  // A readable name for a file in confirmations and toasts; include the file
  // name as well as the description when they differ so duplicate descriptions
  // remain distinguishable.
  const fileLabel = row => {
    const description = row.description?.trim() ?? '';
    const filename = row.filename?.trim() ?? '';

    if (description !== '' && filename !== '' && description !== filename) {
      return `${description} (${filename})`;
    }

    return description || filename || row.bucketKey;
  };

  // Fetch the list of data that we need from the back end API, and return
  // the result back after filtering it.
  const loadData = async param => filter (await loader(param));

  // The load zone watches a stored promise so a failed request can be retried
  // in place; a template call to loadData() would leave Retry nothing to rerun.
  let reloadTick = 0;
  const loadRows = async () => loadData(loaderKey);

  $: source = loadRows(reloadTick);
  const reload = () => reloadTick += 1;

  // Delete a file after asking for confirmation. A successful delete reloads
  // the grid so the removed row disappears.
  const removeFile = async row => {
    if (deleting === true) {
      return;
    }

    const label = fileLabel(row);
    const confirmed = await confirmModal.show({
      title: 'Delete file?',
      message: `Delete "${label}" from ${gameName ?? 'this game'}? This cannot be undone.`,
      confirmLabel: 'Delete'
    });

    if (confirmed === false) {
      return;
    }

    deleting = true;
    actionError = null;

    try {
      await api.game.assets.remove(row.bucketKey);
      toast(`Deleted "${label}"`, { icon: 'check', variant: 'success', duration: 2000 });
      reload();
    }
    catch (error) {
      actionError = error.message ?? 'unable to delete the file';
    }
    finally {
      deleting = false;
    }
  };

  // The description of the file in the info dialog was saved; keep the dialog
  // showing the updated record and refresh the grid behind it.
  const fileUpdated = updated => {
    infoFile = updated;
    actionError = null;
    toast('Description updated.', { icon: 'check', variant: 'success', duration: 2000 });
    reload();
  };

  // The upload dialog closed; a successful upload refreshes the grid so the
  // new file appears immediately.
  const uploadClosed = detail => {
    uploadOpen = false;

    if (detail?.result !== null && detail?.result !== undefined) {
      actionError = null;
      toast('File uploaded.', { icon: 'check', variant: 'success', duration: 2000 });
      reload();
    }
  };

  // The columns of the grid; the name links to the underlying file and the
  // info column opens a dialog with the file's details.
  const columns = [
    {
      field: 'id',
      label: 'ID',
      width: 72,
      sortFn: 'alphanumeric'
    },
    {
      field: 'description',
      label: 'Name',
      filterable: true,
      filterType: 'text',
      flex: 1,
      formatter: (value, row) => cells.link(fileLink(row.bucketKey), row.description, { external: true })
    },
    {
      id: 'info',
      label: 'Info',
      width: 72,
      align: 'center',
      sortable: false,
      formatter: (value, row) => {
        const button = document.createElement('wa-button');
        button.setAttribute('appearance', 'plain');
        button.setAttribute('title', 'File details');
        button.append(cells.icon('info-circle-fill'));
        button.addEventListener('click', () => showInfo(row));

        return button;
      }
    },
    {
      id: 'remove',
      label: '',
      width: 56,
      align: 'center',
      sortable: false,
      formatter: (value, row) => {
        const button = document.createElement('wa-button');
        button.setAttribute('appearance', 'plain');
        button.setAttribute('title', 'Delete file');
        button.setAttribute('aria-label', `Delete ${fileLabel(row)}`);
        button.append(cells.icon('trash'));
        button.addEventListener('click', () => removeFile(row));

        return button;
      }
    }
  ];

  // Generate a link to an asset file given its bucket key; the bucket key is
  // relative (it has no leading slash), and the result is always an absolute
  // URL on whichever origin we happen to be running on.
  const fileLink = key => new URL(
    `${process.env.GAME_API_ROOT_URI ?? ''}/${key.replace(/^\/+/, '')}`,
    window.location.origin
  ).href;

</script>

{#if infoFile !== null}
  <FileInfoDialog
    file={infoFile}
    {gameName}
    onupdate={fileUpdated}
    onclose={() => infoFile = null}
  />
{/if}

<Confirm bind:this={confirmModal} />

{#if uploadOpen}
  <FileUploadDialog {game} {gameName} onclose={uploadClosed} />
{/if}

{#if actionError !== null}
  <div class="action-error">
    <wa-callout variant="warning">{actionError}</wa-callout>
  </div>
{/if}

<LoadZone {source} onretry={reload} let:result>
  <DataGrid data={result} {columns} {emptyMessage}
            pageSize={Math.min(Math.max(result.length, 1), pageSize)} />
</LoadZone>


<style>
  .action-error {
    padding: 12px 16px 0;
  }
</style>
