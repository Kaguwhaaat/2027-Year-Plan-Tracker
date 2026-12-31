import { addDays } from "./dates";
import { PLAN_YEAR, type ISODate } from "./types";

export interface Brick { x: number; y: number; date: ISODate; digit: number }

/** The numerals 2-0-2-7 drawn in exactly 365 bricks, one per day, laid from the ground up. */
const two = (x: number, y: number) => y < 3 || (y >= 6 && y < 9) || y >= 11 || (y < 6 ? x >= 6 : x < 3); // 96
const zero = (x: number, y: number) => {
  const corner = (x === 0 || x === 9) && (y === 0 || y === 13);
  return !corner && (x < 3 || x >= 7 || y < 3 || y >= 11); // 104
};
const seven = (x: number, y: number) => y < 3 || x >= 6 || (x < 3 && y < 6); // 69
const DIGITS = [
  { w: 9, f: two }, { w: 10, f: zero }, { w: 9, f: two }, { w: 9, f: seven },
];
export const WALL_H = 14;
export const WALL_W = 9 + 10 + 9 + 9 + 3 * 2;

export const BRICKS: Brick[] = (() => {
  const out: Brick[] = [];
  let ox = 0;
  DIGITS.forEach(({ w, f }, digit) => {
    for (let y = WALL_H - 1; y >= 0; y--)
      for (let x = 0; x < w; x++)
        if (f(x, y)) out.push({ x: ox + x, y, digit, date: addDays(`${PLAN_YEAR}-01-01`, out.length) });
    ox += w + 2;
  });
  return out;
})();
