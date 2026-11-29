import { describe, expect, it } from 'vitest';
import { HUB_SECTIONS, isHubSectionId } from '../src/features/hub/hub-nav';

describe('settings hub navigation', () => {
  it('lists the ten primary sections first, in the approved order', () => {
    expect(HUB_SECTIONS.slice(0, 10).map((item) => item.id)).toEqual([
      'widgets',
      'panels',
      'ups-connection',
      'webhooks',
      'notifications',
      'automation',
      'weather',
      'wol',
      'camera',
      'ai-sessions',
    ]);
  });

  it('keeps every old Settings panel section reachable', () => {
    const ids = HUB_SECTIONS.map((item) => item.id);
    // The old panel's sections: branding, weather, calendar, photos
    // (Immich), UPS connection, webhooks and automation.
    for (const id of ['branding', 'weather', 'calendar', 'photos', 'ups-connection', 'webhooks', 'automation']) {
      expect(ids).toContain(id);
    }
  });

  it('has unique ids and a label + icon for every item', () => {
    const ids = HUB_SECTIONS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of HUB_SECTIONS) {
      expect(item.label.length).toBeGreaterThan(0);
      expect(item.icon).toBeTruthy();
    }
  });

  it('recognizes section ids', () => {
    expect(isHubSectionId('weather')).toBe(true);
    expect(isHubSectionId('nope')).toBe(false);
  });
});
