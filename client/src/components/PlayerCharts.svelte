<script>
  import Panel from '$components/Panel.svelte';
  import Chart from '$components/Chart.svelte';

  // The page builds the charts because only it knows the report; this component
  // decides how to present them. Tabs are only worth their chrome when there is
  // an alternative view, so a single chart is shown on its own.
  export let charts = [];

  // Only the active tab's chart is mounted. A chart built inside a hidden panel
  // measures zero and cannot lay itself out again, so it is created the first
  // time its tab is shown instead.
  let picked = charts[0]?.id ?? null;

  // A new set of charts can lose the one the current tab shows: the Scores tab
  // only exists while a game and at least one person are in scope. Without a
  // fallback the panel would sit empty until a tab was clicked, so the chart
  // that is actually drawn falls back to the first one that still exists. The
  // tab group follows the same value, which also keeps its highlight in step
  // when the tab it was showing is gone.
  $: shown = charts.some(chart => chart.id === picked)
    ? picked
    : (charts[0]?.id ?? null);

  const tabShown = event => {
    picked = event.detail.name;
  };
</script>


{#if charts.length > 0}
  <Panel title="Charts" note="From the same filtered sessions as the tables">
    {#if charts.length === 1}
      <Chart config={charts[0].config} caption={charts[0].caption}
             empty={charts[0].empty} />
    {:else}
      <wa-tab-group active={shown} on:wa-tab-show={tabShown}>
        {#each charts as chart (chart.id)}
          <wa-tab slot="nav" panel={chart.id}>{chart.label}</wa-tab>
        {/each}

        {#each charts as chart (chart.id)}
          <wa-tab-panel name={chart.id}>
            {#if chart.id === shown}
              <Chart config={chart.config} caption={chart.caption} empty={chart.empty} />
            {/if}
          </wa-tab-panel>
        {/each}
      </wa-tab-group>
    {/if}
  </Panel>
{/if}


<style>
  /* Web Awesome's tab panel pads its slot contents; the panel body already
     supplies the padding. */
  wa-tab-panel::part(base) {
    padding: 0;
  }
</style>
