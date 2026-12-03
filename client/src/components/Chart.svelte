<script>
  // ---------------------------------------------------------------------------
  // Properties
  // ---------------------------------------------------------------------------

  // A Chart.js configuration object; the `type` inside it picks the chart. Web
  // Awesome resolves var(--wa-color-*) strings in dataset colors against the
  // page theme, so the charts follow light and dark mode without a second
  // palette living here.
  export let config = undefined;

  // A sentence describing what the chart shows; also its accessible name.
  export let caption = undefined;

  // The message shown instead when the report has nothing to plot.
  export let empty = undefined;

  let element = null;
  let defined = false;
  let failed = false;

  // Chart.js is large and only this panel draws charts, so the component is
  // loaded on demand instead of joining the initial application bundle. The
  // browser caches the import, so every instance shares one copy.
  import('@awesome.me/webawesome-pro/dist/components/chart/chart.js')
    .then(() => { defined = true; })
    .catch(() => { failed = true; });

  // `label` is what names the canvas for assistive technology, but Web Awesome
  // also hands it to Chart.js's title plugin, which draws it inside the canvas
  // and (with its own unpadded default) collapses the plot area entirely. The
  // caption above the chart already says it, so the title is switched off.
  const withoutTitle = source => ({
    ...source,
    options: {
      ...source.options,
      plugins: { ...source.options?.plugins, title: { display: false } }
    }
  });

  // Assigning `config` is also what tells the component to redraw. Its own
  // `type` has to agree with the configuration, because Web Awesome uses the
  // property (not the config) for some axis defaults, such as beginning at zero.
  $: if (defined && element !== null && config !== undefined) {
    element.label = caption ?? 'Chart';
    element.type = config.type;
    element.config = withoutTitle(config);
  }
</script>


{#if empty !== undefined}
  <p class="chart-empty">{empty}</p>
{:else if failed}
  <p class="chart-empty">The chart library could not be loaded.</p>
{:else}
  {#if caption !== undefined}
    <p class="chart-caption">{caption}</p>
  {/if}

  <div class="chart-frame">
    <wa-chart bind:this={element}></wa-chart>
  </div>
{/if}


<style>
  .chart-caption {
    margin: 0 0 8px;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
    line-height: 1.4;
  }

  /* One height for every chart in the panel; the component's stock 16:9 aspect
     ratio would otherwise make a short bar chart taller than a doughnut. */
  .chart-frame {
    height: 280px;
  }

  wa-chart {
    display: block;
    width: 100%;
    height: 100%;
    aspect-ratio: auto;
  }

  .chart-empty {
    margin: 0;
    padding: 20px 0;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
    text-align: center;
  }

  @media (max-width: 720px) {
    .chart-frame {
      height: 240px;
    }
  }
</style>
