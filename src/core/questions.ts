/**
 * The questions of the game. Texts live with the client (text/en.ts, text/nl.ts); option
 * 0, 1, 2... here is the same option there. `first` and `again` are the order on screen,
 * the same for everybody so that people can talk about "answer B".
 */
interface Question {
  right: number;
  first: readonly number[];
  /** Order when the question comes back at the end. */
  again?: readonly number[];
}

/** Asked before and after the game, so that the room can see what changed. */
export const CHECKS = ['place', 'contract', 'opposite'] as const;

/** When this part of the room is right in the first vote of level 2, there is nobody left to convince: then no talk and no second vote. */
export const AGREED = 0.85;

export const QUESTIONS = {
  place: { right: 1, first: [1, 0, 2, 3], again: [0, 2, 1, 3] },
  contract: { right: 1, first: [0, 1, 2, 3], again: [1, 2, 0, 3] },
  opposite: { right: 0, first: [1, 2, 0, 3], again: [1, 0, 2, 3] },
  cheapest: { right: 2, first: [0, 1, 2] },
  early: { right: 1, first: [0, 1] },
  late: { right: 0, first: [0, 1] },
  spread: { right: 1, first: [1, 0, 2] },
  latest: { right: 1, first: [0, 1, 2] },
  noord: { right: 1, first: [0, 1] },
} as const satisfies Record<string, Question>;

export type QuestionId = keyof typeof QUESTIONS;
export type CheckId = (typeof CHECKS)[number];
