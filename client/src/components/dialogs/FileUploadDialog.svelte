<script>
  import { api } from '$api';
  import LoadingState from '$components/LoadingState.svelte';
  import {
    formatBytes,
    formatEta,
    formatRate,
    uploadProgress
  } from '$lib/uploadProgress.js';

  // ---------------------------------------------------------------------------
  // Properties
  // ---------------------------------------------------------------------------

  // The game whose Files tab opened the dialog; the slug or ID identifies it to
  // the asset API and the name is shown as context.
  export let game = '';
  export let gameName = '';

  // Invoked when the dialog closes; the detail is { result } where result is
  // the uploaded asset record, or { result: null } on cancellation.
  export let onclose = undefined;

  // ---------------------------------------------------------------------------

  // The Web Awesome file input and progress bar are only used here, so they are
  // loaded on demand instead of joining the initial application bundle.
  //
  // The form waits for both imports to finish before rendering its custom
  // elements. An element that is in the page before its definition arrives
  // receives attributes instead of properties; for a boolean property such as
  // disabled that leaves disabled="false" on the element, which upgrades to a
  // disabled control with a not-allowed cursor.
  let componentsReady = false;
  let componentsFailed = false;

  Promise.all([
    import('@awesome.me/webawesome-pro/dist/components/file-input/file-input.js'),
    import('@awesome.me/webawesome-pro/dist/components/progress-bar/progress-bar.js')
  ]).then(() => { componentsReady = true; })
    .catch(() => { componentsFailed = true; });

  // The selected file and its description, as entered in the form.
  let fileInput = null;
  let file = null;
  let description = '';

  // True while the upload request is in flight; keeps the dialog open and
  // holds the Upload button in its loading state.
  let uploading = false;

  // The error from the last failed upload, or null.
  let warning = null;

  // The live transfer state while the upload runs.
  const emptyProgress = () => ({ loaded: 0, total: null, percent: 0, speed: 0, eta: null });
  let progress = emptyProgress();
  let startedAt = 0;

  // Ensure we only report a close once, no matter how the dialog goes away. The
  // parent mounts a fresh dialog for each open, so initial state is clean.
  let settled = false;

  const finish = detail => {
    if (settled === false) {
      settled = true;
      onclose?.(detail);
    }
  };

  // Abort the dialog, returning back that no upload took place.
  const abort = () => {
    if (uploading === true) {
      return;
    }

    finish({ result: null });
  };

  // Close only when the dialog itself hides (escape, overlay click).
  const dismissed = event => {
    if (event.target === event.currentTarget) {
      // A request in flight must not be interrupted; cancelling the hide keeps
      // the dialog on screen and its controlled open prop in sync with us.
      if (uploading === true) {
        event.preventDefault();
        return;
      }

      abort();
    }
  };

  // The file input emits a change event after adding or removing a file; the
  // selected files are on the element rather than in the event detail.
  const fileChanged = () => {
    file = fileInput?.files?.[0] ?? null;

    if (file !== null) {
      warning = null;
    }
  };

  const descriptionChanged = event => description = event.target.value;

  // The upload can start only when a file and a description are both present.
  $: canUpload = file !== null && description.trim() !== '' && uploading === false &&
    componentsReady === true && componentsFailed === false;

  // Upload the selected file through the asset API, tracking the multipart
  // body's progress as it is sent to the server.
  const upload = async () => {
    if (uploading === true || file === null || componentsReady === false ||
        componentsFailed === true) {
      return;
    }

    const text = description.trim();
    if (text === '') {
      return;
    }

    uploading = true;
    warning = null;
    startedAt = performance.now();
    progress = emptyProgress();

    try {
      const result = await api.game.assets.upload(game, file, {
        description: text,
        onProgress: event => {
          progress = uploadProgress({
            loaded: event.loaded,
            total: event.total,
            elapsedMs: performance.now() - startedAt
          });
        }
      });

      finish({ result });
    }
    catch (error) {
      warning = error.message ?? 'unable to upload the file';
    }
    finally {
      uploading = false;
    }
  };

  // Labels shown while the file is in flight. The ETA is omitted until the
  // browser has reported enough progress to estimate a speed.
  $: etaText = progress.total === null
    ? ''
    : (progress.eta === null ? 'Estimating time left…' : formatEta(progress.eta));
  $: rateText = formatRate(progress.speed);
</script>

<wa-dialog open label="Upload File" style="min-width: min(520px, 92vw)"
           on:wa-hide={dismissed}>
  <h3 slot="header">Upload File</h3>

  {#if componentsFailed}
    <wa-callout variant="warning">
      The file upload component could not be loaded. Reload the page and try again.
    </wa-callout>
  {:else if warning !== null}
    <wa-callout variant="warning">{warning}</wa-callout>
  {/if}

  <div class="stack">
    {#if gameName !== ''}
      <div class="muted">Attach a file to <strong>{gameName}</strong>.</div>
    {/if}

    {#if componentsReady === true}
      <wa-file-input bind:this={fileInput} label="File" required
                     hint="Choose one file or drop it here."
                     disabled={uploading} on:change={fileChanged}>
      </wa-file-input>

      <wa-input label="Description" required placeholder="Game Rules"
                value={description} disabled={uploading}
                on:input={descriptionChanged} on:change={descriptionChanged}>
        <span slot="hint">Shown in the Files list.</span>
      </wa-input>

      {#if uploading}
        <div class="upload-status" aria-live="polite">
          <div class="upload-status-head">
            <span class="upload-name">{file?.name ?? 'File'}</span>
            {#if progress.total !== null}
              <strong>{progress.percent}%</strong>
            {/if}
          </div>

          <wa-progress-bar value={progress.percent}
                           indeterminate={progress.total === null}
                           label="Upload progress"></wa-progress-bar>

          <div class="upload-status-meta">
            {#if progress.total !== null}
              <span>{formatBytes(progress.loaded)} of {formatBytes(progress.total)}</span>
            {:else if progress.loaded > 0}
              <span>{formatBytes(progress.loaded)} sent</span>
            {:else}
              <span>Starting upload…</span>
            {/if}

            {#if rateText !== ''}
              <span>{rateText}</span>
            {/if}

            {#if etaText !== ''}
              <span>{etaText}</span>
            {/if}
          </div>
        </div>
      {/if}
    {:else if componentsFailed === false}
      <LoadingState label="Loading file upload" />
    {/if}
  </div>

  <div slot="footer" class="dialog-actions">
    <!-- wa-button wraps a real <button>; the a11y warnings are false positives. -->
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <wa-button appearance="outlined" variant="neutral" on:click={abort}
               disabled={uploading}>Cancel</wa-button>
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <wa-button appearance="filled" variant="brand" on:click={upload}
               loading={uploading} disabled={!canUpload}>Upload</wa-button>
  </div>
</wa-dialog>


<style>
  .dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    width: 100%;
  }

  .upload-status {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    background: var(--wa-color-surface-lowered);
  }

  .upload-status wa-progress-bar {
    --track-height: 0.75rem;
  }

  .upload-status-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  .upload-name {
    font-size: var(--wa-font-size-s);
    font-weight: var(--wa-font-weight-semibold);
    overflow-wrap: anywhere;
  }

  .upload-status-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
</style>
