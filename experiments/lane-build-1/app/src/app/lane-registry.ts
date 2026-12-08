// Lane registry (plan step 2): the four lane modules and the C-04 section each one exports.
// Wiring only: which module, which section id, which rules it carries. No business values here.
import * as billing from '../lanes/billing/index.ts';
import * as guests from '../lanes/guests/index.ts';
import * as classes from '../lanes/classes/index.ts';
import * as training from '../lanes/training/index.ts';

export type LaneEntry = {
  lane: 'L-01' | 'L-02' | 'L-03' | 'L-04';
  /** Path of the lane module, relative to the project root. */
  modulePath: string;
  /** C-04 section id the lane's section uses. */
  sectionId: string;
  /** Rules (from the membership.account screen) whose output the section shows. */
  rules: readonly string[];
};

export const LANE_MODULES = { billing, guests, classes, training } as const;

export const LANES: readonly LaneEntry[] = [
  { lane: 'L-01', modulePath: 'src/lanes/billing/index.ts', sectionId: 'billing', rules: ['R-04', 'R-09'] },
  { lane: 'L-02', modulePath: 'src/lanes/guests/index.ts', sectionId: guests.GUESTS_SECTION_ID, rules: ['R-07'] },
  { lane: 'L-03', modulePath: 'src/lanes/classes/index.ts', sectionId: 'classes', rules: ['R-12'] },
  { lane: 'L-04', modulePath: 'src/lanes/training/index.ts', sectionId: training.TRAINING_SECTION_ID, rules: ['R-15'] },
];
