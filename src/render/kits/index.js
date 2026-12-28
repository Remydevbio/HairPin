import * as C from './city.js';
import * as B from './build.js';
import * as N from './nature.js';
import * as X from './more.js';
/** Special builders by name; each gets the stage context and adds to its group. An entry of `look.kit` is a name or [name, options]. */
export const KITS = {
  gallery: B.gallery, garage: B.garage, supports: B.supports, trestle: B.trestle, bulbs: B.edgeBulbs, ice: B.iceHouse, drain: B.drainCity, dam: B.damWorks, skyline: C.skyline, lamps: C.streetLamps,
  hamlet: N.hamlet, shrine: N.shrine, tea: N.tea, arches: N.arches, clouds: N.cloudSea, plumes: N.plumes, fence: N.fence, parasols: N.parasols,
  containers: X.containers, cave: X.cave, turbines: X.turbines, falls: X.falls, lightning: X.lightning, lanterns: X.lanterns, flags: X.flags, ruins: X.ruins, deck: X.deck, roofs: X.roofs, hoops: X.hoops, vines: X.vines, giants: X.giants, embers: X.embers,
  async street(ctx, o) { ctx.near = [...(ctx.near ?? []), ...(await C.street(ctx, o))]; },
  async signs(ctx, o) { const l = await C.signs(ctx, ctx.near ?? [], o); C.lights(ctx, l.map((s) => ({ ...s, size: 2.2, k: 0.8 })), { power: 46, reach: 16, halo: 0.35, bulb: false }); },
  async wet(ctx) { await C.wetFronts(ctx); },
  fair(ctx, o = {}) { const b = ctx.land.box, x = (b.x0 + b.x1) / 2 + (o.dx ?? 0), z = (b.z0 + b.z1) / 2 + (o.dz ?? 0); B.fair(ctx, { x, z, y: Math.max(ctx.land.h(x, z), (ctx.land.sea ?? -1e9) + 1), ...o }); },
};
