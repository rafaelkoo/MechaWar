// Rafael's story script, built from STORY_SCRIPT.md by `npm run story` (scripts/story.mjs).
import data from './script.json';

export interface Line { id: string; tags: Record<string, string>; en: string; zh: string; cond?: string }
export const SCRIPT = data as unknown as Record<string, Line[]>;

/**
 * Sample values used to learn each line's Chinese pattern: every placeholder gets a value the translator recognises
 * the same way the real one will be (a name, a game term, a time). `foe` and `ours` are learned twice: as the
 * built-in faction names (game terms) and as a name the player typed.
 */
export const SAMPLE: Record<string, string> = {
  name: 'Kai Morrow', villain: 'Vex Arden', enemy: 'Sable Quinn', friend: 'Dray Holt', teammate: 'Mira Vance', teacher: 'Oren Kessler',
  squad: 'Tessa Okoro', sector: 'E-5', foe: 'Crimson League', ours: 'Northern Accord', frame: 'General', weapon: 'Beam rifle', time: '1:23',
};
/** Placeholders that stand for names (left as they are in Chinese); the rest are game terms or numbers. */
export const NAME_KEYS = ['name', 'villain', 'enemy', 'friend', 'teammate', 'teacher', 'squad', 'sector'];
export const SAMPLE_TYPED: Record<string, string> = { foe: 'Zed Union', ours: 'Pell Concord' };
/** Every sector code the mission map can show (screens.ts `missionSpot`), so the translator treats them as names. */
export const SECTORS = [...'ABCDEFGHIJ'].flatMap(a => [1, 2, 3, 4, 5, 6, 7].map(n => `${a}-${n}`));
