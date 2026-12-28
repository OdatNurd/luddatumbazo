<script>
  import { tick } from 'svelte';
  import { DateTime } from 'luxon';

  import { api } from '$api';
  import { toast } from '$lib/toast.js';
  import Icon from '$components/Icon.svelte';

  // ---------------------------------------------------------------------------
  // Properties
  // ---------------------------------------------------------------------------

  // The name of the game that the file the dialog is for.
  export let gameName = undefined;

  // An object that represents the asset record for this particular file; this
  // can be null while the dialog is closed.
  export let file = null;

  // Invoked when the dialog closes; the detail is always { result: null }
  // (the dialog is informational only).
  export let onclose = undefined;

  // Invoked with the updated asset record after the description is saved, so
  // the owner can refresh its copy of the file and the list around it.
  export let onupdate = undefined;

  // ---------------------------------------------------------------------------

  // Whether the description is being edited, the text in the editor, and the
  // state of the save request. The owner mounts a fresh dialog for each file,
  // so the initial state is clean.
  let editing = false;
  let draft = '';
  let saving = false;
  let warning = null;
  let editInput = null;

  // Whether the draft differs from the saved description; used to keep the Save
  // button disabled while nothing would change.
  $: trimmedDraft = draft.trim();
  $: canSave = file !== null && trimmedDraft !== '' &&
    trimmedDraft !== file.description && saving === false;

  const dismiss = event => {
    // A save in flight must not be interrupted; cancelling the hide keeps the
    // dialog on screen until the request finishes.
    if (saving === true) {
      event?.preventDefault?.();
      return;
    }

    onclose?.({ result: null });
  };

  // The input fires both input and change depending on the interaction; both
  // keep the draft in step with what is shown in the field.
  const descriptionChanged = event => draft = event.target.value;

  // Set a native tooltip as an attribute; a title property assigned before the
  // custom element upgrades never reaches the attribute the browser reads.
  const tooltip = (node, text) => node.setAttribute('title', text);

  // Start editing the description, seeded with the current value, and put the
  // cursor in the field once it renders.
  const startEdit = () => {
    if (file === null) {
      return;
    }

    draft = file.description;
    warning = null;
    editing = true;
    tick().then(() => editInput?.focus?.());
  };

  const cancelEdit = () => {
    if (saving === true) {
      return;
    }

    editing = false;
    draft = '';
    warning = null;
  };

  // Save the new description through the asset API. The parent receives the
  // updated record so the list behind the dialog refreshes in place.
  const saveEdit = async () => {
    if (saving === true || file === null) {
      return;
    }

    const text = draft.trim();
    if (text === '') {
      warning = 'Enter a description before saving.';
      return;
    }

    if (text === file.description) {
      editing = false;
      warning = null;
      return;
    }

    saving = true;
    warning = null;

    try {
      const updated = await api.game.assets.update(file.bucketKey, text);
      editing = false;
      onupdate?.(updated);
    }
    catch (error) {
      warning = error.message ?? 'unable to update the description';
    }
    finally {
      saving = false;
    }
  };

  // Enter saves the description and Escape returns to the display without
  // closing the whole dialog.
  const editKeydown = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelEdit();
      return;
    }

    if (event.key === 'Enter' && event.isComposing === false) {
      event.preventDefault();
      saveEdit();
    }
  };

  // Generate a link to an asset file given its bucket key; the bucket key is
  // relative (it has no leading slash), and the result is always an absolute
  // URL on whichever origin we happen to be running on.
  const fileLink = key => new URL(
    `${process.env.GAME_API_ROOT_URI ?? ''}/${key.replace(/^\/+/, '')}`,
    window.location.origin
  ).href;

  // Fire a toast to provide extra feedback that a link was copied, and then
  // actually copy the link to the clipboard.
  const copyLink = () => {
    toast('Link Copied!', { icon: 'copy', variant: 'success', duration: 1500 });
    navigator.clipboard.writeText(fileLink(file.bucketKey));
  }

</script>

<wa-dialog open label="File Details" style="min-width: min(480px, 90vw)" on:wa-hide={dismiss}>
  {#if file !== null}
    <h3 slot="header">File Details: {file.bucketKey.split('/').at(-1)}</h3>

    <div class="stack">
      {#if warning !== null}
        <wa-callout variant="warning">{warning}</wa-callout>
      {/if}

      <div>
        <strong>Game</strong>
        <div class="muted">{gameName}</div>
      </div>

      <div>
        <strong>Original Name</strong>
        <div class="muted">{file.filename}</div>
      </div>

      <div>
        <strong>Originally Uploaded</strong>
        <div class="muted">{DateTime.fromISO(file.createdAt).toLocaleString(DateTime.DATETIME_SHORT)}</div>
      </div>

      {#if file.updatedAt !== null}
        <div>
          <strong>Re-uploaded</strong>
          <div class="muted">{DateTime.fromISO(file.updatedAt).toLocaleString(DateTime.DATETIME_SHORT)}</div>
        </div>
      {/if}

      {#if editing}
        <div class="description-edit">
          <!-- wa-input wraps a real input; the custom element's keydown is the
               one Svelte cannot see into. -->
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <wa-input label="Description" placeholder="Game Rules"
                    bind:this={editInput}
                    value={draft} disabled={saving}
                    on:input={descriptionChanged} on:change={descriptionChanged}
                    on:keydown={editKeydown}>
          </wa-input>

          <div class="description-actions">
            <!-- wa-button wraps a real <button>; the a11y warnings are false positives. -->
            <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
            <wa-button size="s" appearance="outlined" variant="neutral"
                       on:click={cancelEdit} disabled={saving}>Cancel</wa-button>
            <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
            <wa-button size="s" appearance="filled" variant="brand"
                       loading={saving} disabled={!canSave}
                       on:click={saveEdit}>Save</wa-button>
          </div>
        </div>
      {:else}
        <div>
          <strong>Description</strong>
          <div class="description-row">
            <div class="muted description-text">{file.description}</div>
            <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
            <wa-button size="s" appearance="plain" use:tooltip={'Edit description'}
                       aria-label="Edit description" on:click={startEdit}>
              <Icon name="pencil" />
            </wa-button>
          </div>
        </div>
      {/if}

      <!-- wa-button wraps a real <button>; the a11y warnings are false positives. -->
      <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
      <wa-button appearance="outlined" variant="neutral" on:click={copyLink}>
        Copy File Link
      </wa-button>
    </div>
  {/if}
</wa-dialog>

<style>
  .description-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }

  .description-text {
    flex: 1 1 auto;
    min-width: 0;
    padding-top: 4px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .description-edit {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .description-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
