/**
 * What the shop sells, for coins from the road only. A run that ignores coins brings about 10, one that goes for them 20 to 35:
 * the first hat after two or three runs, the crown after a long season.
 * over: worn on top of the race helmet; loose: how much it wobbles; spin: turns a second at rest and per m/s.
 */
export const HATS = [
  { id: 'cap', name: 'Propeller Cap', price: 60, note: 'Spins faster the faster you go. Adds no lift.', spin: [0.4, 0.45] },
  { id: 'cone', name: 'Traffic Cone', price: 80, note: 'Borrowed from the roadworks on Stage 10.', over: true, loose: 1 },
  { id: 'duck', name: 'Rubber Duck', price: 90, note: 'Sits on your helmet and looks ahead, so you can look sideways.', over: true, loose: 1.3 },
  { id: 'chef', name: "Chef's Hat", price: 100, note: 'For well done corners.', loose: 0.5 },
  { id: 'cowboy', name: 'Cowboy Hat', price: 120, note: 'With a red kerchief against the dust.', loose: 0.4 },
  { id: 'box', name: 'Cardboard Box', price: 130, note: 'This side up. Mostly.', loose: 0.5 },
  { id: 'aviator', name: 'Aviator', price: 150, note: 'Leather, brass goggles and a silk scarf in the wind.' },
  { id: 'cross', name: 'Motocross Helmet', price: 160, note: 'Long peak, in the colours of your suit.' },
  { id: 'viking', name: 'Viking', price: 180, note: 'Horns, beard and two plaits.' },
  { id: 'pirate', name: 'Pirate', price: 200, note: 'Skull and bones at the back, so rivals see it too.' },
  { id: 'tophat', name: 'Top Hat', price: 220, note: 'Bow tie, monocle, moustache. Drift like a gentleman.', loose: 0.4 },
  { id: 'pumpkin', name: 'Pumpkin', price: 240, note: 'Glows in the dark and grins to both sides.', loose: 0.3 },
  { id: 'wizard', name: 'Wizard', price: 260, note: 'You shall pass.', loose: 0.5 },
  { id: 'shark', name: 'Shark', price: 300, note: 'It has already had lunch: you.' },
  { id: 'unicorn', name: 'Unicorn', price: 340, note: 'Golden horn and a rainbow mane that flies behind you.' },
  { id: 'diver', name: "Diver's Helmet", price: 380, note: 'Copper and brass, 18 kg. Good in the pipes.' },
  { id: 'knight', name: 'Knight', price: 420, note: 'Polished steel with a plume in your colour.' },
  { id: 'astro', name: 'Space Helmet', price: 500, note: 'Gold visor, two lamps and your race number.' },
  { id: 'disco', name: 'Disco Ball', price: 650, note: 'Four hundred mirrors. Keeps turning when the music stops.', spin: [0.12, 0.004] },
  { id: 'crown', name: 'Crown', price: 900, note: 'Gold, velvet and rubies, for the king or queen of the mountain.', over: true, loose: 0.3 },
].map((o) => ({ ...o, kind: 'hat', key: 'hat_' + o.id }));
/** Shelves of the shop: what is worn there when nothing is bought, and what can be had. */
export const SHELVES = [{ kind: 'hat', name: 'Helmets and hats', own: { id: '', kind: 'hat', key: 'hat_none', name: 'Race Helmet', price: 0, note: 'Light, safe and in the colours of your suit.' }, goods: HATS }];
export const shelfOf = (kind) => SHELVES.find((s) => s.kind === kind) ?? SHELVES[0];
export const wareOf = (kind, id) => shelfOf(kind).goods.find((o) => o.id === id);
