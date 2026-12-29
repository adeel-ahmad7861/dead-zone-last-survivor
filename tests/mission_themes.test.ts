import { describe, it, expect } from 'vitest';
import { MISSION_THEMES } from '../src/world/MissionThemes';
import { CAMPAIGN_MISSIONS } from '../src/modes/CampaignMissions';

describe('mission themes', () => {
  it('has one distinct theme per campaign mission', () => {
    expect(MISSION_THEMES.length).toBe(CAMPAIGN_MISSIONS.length);
    const ids = new Set(MISSION_THEMES.map((t) => t.id));
    expect(ids.size).toBe(10);
    const looks = new Set(MISSION_THEMES.map((t) => `${t.environment.sky}-${t.groundTint}-${t.weather}`));
    expect(looks.size).toBe(10);
  });
});
