<script lang="ts">
  import { Zap } from '@lucide/svelte';
  import { ruleDescriptions, rulePrefs, type RulePrefs } from '../features/automation/rules.svelte';

  const rules = Object.keys(ruleDescriptions) as Array<keyof RulePrefs>;
</script>

<section class="automation-section" aria-labelledby="automation-settings-title">
  <div class="panel-section-label" id="automation-settings-title"><Zap size={15} /> AUTOMATION</div>
  <p class="weather-setting-description">Small rules that run on this screen. They react to the UPS and to new notifications; each screen applies its own toggles.</p>

  {#each rules as rule (rule)}
    <div class="rule-row">
      <span class="rule-text">
        <strong>{ruleDescriptions[rule].title}</strong>
        <small>{ruleDescriptions[rule].body}</small>
      </span>
      <button
        type="button"
        class="settings-switch"
        role="switch"
        aria-checked={rulePrefs.prefs[rule]}
        aria-label={ruleDescriptions[rule].title}
        onclick={() => rulePrefs.set(rule, !rulePrefs.prefs[rule])}
      ></button>
    </div>
  {/each}
</section>
