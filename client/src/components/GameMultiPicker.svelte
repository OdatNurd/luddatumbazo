<script>
  import { foldText } from '$lib/text.js';
  import { isExpansionPickable, pickableExpansionIds } from '$lib/sessionExpansions.js';

  // A multi-select type-ahead over the expansions listed for the main game.
  // Each option is { id, name, owned }, where id is a local game id as a
  // string, or null when the expansion is listed for the game but is not in
  // the local database yet. Those options are shown disabled as a reminder to
  // add the game first.
  export let options = [];
  export let value = [];
  export let emptyText = 'No expansions are listed for this game.';
  export let onchange = undefined;

  let picker = null;

  const nameCompare = (left, right) =>
    left.name.localeCompare(right.name, undefined, { sensitivity: 'base' });

  const heading = text => {
    const node = document.createElement('small');
    node.textContent = text;
    return node;
  };

  const gameOption = (option, index) => {
    const node = document.createElement('wa-option');

    if (isExpansionPickable(option) === true) {
      node.setAttribute('value', String(option.id));
      node.setAttribute('label', option.name);
      node.textContent = option.name;
    }
    else {
      node.setAttribute('value', `unavailable:${index}`);
      node.setAttribute('disabled', '');
      node.setAttribute('label', `${option.name} — add game first`);
      node.textContent = `${option.name} — add game first`;
    }

    return node;
  };

  const dataSource = ({ query }) => {
    const needle = foldText((query ?? '').trim());
    const matching = options.filter(option =>
      needle === '' || foldText(option.name).includes(needle)
    );

    const collection = matching
      .filter(option => isExpansionPickable(option) === true && option.owned === true)
      .sort(nameCompare);
    const others = matching
      .filter(option => isExpansionPickable(option) === false || option.owned !== true)
      .sort(nameCompare);

    const nodes = [];

    if (collection.length > 0) {
      nodes.push(heading('In Collection'), ...collection.map(gameOption));
    }

    if (others.length > 0) {
      if (nodes.length > 0) {
        nodes.push(document.createElement('wa-divider'));
      }
      nodes.push(heading('Other Expansions'), ...others.map(gameOption));
    }

    return nodes;
  };

  $: if (picker !== null) {
    picker.dataSource = dataSource;
  }

  const changed = event => {
    const picked = event.target.value;
    onchange?.((Array.isArray(picked) ? picked : []).map(String));
  };

  // Load the options again and show the current selection. The dialog calls
  // this after loading the expansions for the main game.
  export async function sync() {
    if (picker === null) {
      return;
    }

    await picker.reload();

    const allowed = pickableExpansionIds(options);

    picker.value = (value ?? [])
      .map(String)
      .filter(id => allowed.includes(id));
  }
</script>

<wa-combobox bind:this={picker}
             class="game-multi-picker"
             multiple
             with-clear
             max-options-visible="0"
             label="Expansions"
             placeholder="Type a game name…"
             on:change={changed}>
  <span slot="empty">{emptyText}</span>
  <span slot="no-results">No expansions match.</span>
</wa-combobox>

<div class="picker-hint">
  Optional: Select any expansions used during this play
</div>


<style>
  .game-multi-picker {
    width: 100%;
  }

  .picker-hint {
    margin-top: 4px;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
</style>
