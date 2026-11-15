/**
 * The research behind Arbor, as told on the welcome screen.
 *
 * DRAFT: the method line and the four insights below are reconstructed from what the design
 * responds to. Replace them with your own study (method, who took part, what you found) before
 * you submit. `concepts` links each insight to the interaction concepts it led to, by id
 * (see `useConcepts()` in src/designs/ascii/Concepts.tsx).
 */

export type ConceptId =
  | 'linter'
  | 'modeline'
  | 'reveal'
  | 'views'
  | 'time'
  | 'zoom'
  | 'links'
  | 'relabel'
  | 'commands'
  | 'squirrel';

export interface Insight {
  title: string;
  body: string;
  concepts: ConceptId[];
}

export const RESEARCH: { method: string; insights: Insight[]; process: string[] } = {
  method:
    'arbor didn’t start with a tree. it started with user research: how students actually learn with llm chats, where it helps, and where the thinking quietly moves to the ai.',
  insights: [
    {
      title: 'delegation is invisible',
      body: 'after a good answer, it is hard to say which ideas were your own and which were the ai’s.',
      concepts: ['linter', 'modeline', 'relabel'],
    },
    {
      title: 'judging gets switched off',
      body: 'nudges that block or scold feel patronising. people want to stay in charge, and in flow.',
      concepts: ['reveal', 'relabel', 'commands', 'squirrel'],
    },
    {
      title: 'learning scatters',
      body: 'what you learn is spread over dozens of chats, with no overview of what you actually know.',
      concepts: ['views', 'zoom', 'links'],
    },
    {
      title: 'forgetting shows up late',
      body: 'you notice what didn’t stick only when you need it, usually the night before the exam.',
      concepts: ['time', 'reveal'],
    },
  ],
  process: ['user research', '4 insights', '10 hci concepts', '2 design styles', 'wizard-of-oz tests'],
};
