/** What opens a stage: stars from anywhere and, for some, a place among the first on an earlier stage. */
export const needOf = (i, n = 40) => (i < 3 ? 0 : Math.round((i - 2) * 1.9 + (i / (n - 1)) ** 2 * 6));
/** The stage where a place counts, as [stage number, place], or null. First stage of every five: the one before. Fourth of every five, later on: two before. The very last: win. */
export const gateOf = (i, n = 40) => (i === n - 1 ? [i - 1, 1] : i >= 5 && i % 5 === 0 ? [i - 1, 3] : i >= 13 && i % 5 === 3 ? [i - 2, 3] : null);
export const firsts = (n) => (n === 1 ? 'Win' : `Finish in the first ${n}`);

/** Saves from the time of twenty stages: what was open then stays open. */
const OLD = ['meadow', 'coast', 'hillstreet', 'splash', 'hairpins', 'maple', 'garage', 'oldtown', 'powder', 'icerun', 'drain', 'canyon', 'neon', 'quarry', 'coaster', 'midnight', 'tea', 'dam', 'caldera', 'finale'];
export const openBefore = (stars) => OLD.filter((_, i) => i >= 3 && stars >= Math.round((i - 2) * 1.9));
