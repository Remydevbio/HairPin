# Hairpin

A downhill drift game for the browser. No engine: the road does the pushing, and you control how far the tail hangs out.
Drift trikes, karts, a bathtub, a sofa and other toys on 40 stages: mountain passes, city streets, water slides, a bobsleigh track, a parking garage, rooftops, a glacier, a volcano. You race seven others.
A driving school with 17 short lessons teaches the bends, the tricks and the combos.

**Play it: <https://remydevbio.github.io/HairPin/>**

It runs on phones (two floating thumb sticks), with a gamepad, or with a keyboard.

## Start

```sh
npm install
npm run dev          # http://localhost:5277
npm run dev:phone    # same, over HTTPS on the local network, to try it on a phone
npm run build        # static site in dist/
npm run preview      # serves dist/ on http://localhost:5278
```

`dev:phone` uses a self-signed certificate, so the phone shows a warning once. HTTPS is needed because browsers only offer WebGPU on secure pages. Without WebGPU the game uses WebGL 2.

## Controls

| | Touch | Gamepad | Keyboard |
|---|---|---|---|
| Steer | Left thumb, sideways | Left stick | A, D |
| Lean forward | Left thumb up | Left stick up | W |
| Push | Left thumb up, then a flick back | Left stick up, then a flick back | W, then tap S |
| Brake | Left thumb down and hold | Left stick down, L2 | S |
| Drift | Right thumb sideways; further is more angle | Right stick | Left and right arrows, Shift for less |
| Countersteer: straighten a slide | Left thumb against the slide | Left stick against it | A or D against it |
| Foot out, in a slide | Left thumb down | Left stick down | S |
| Hang off, in a slide | Left thumb up | Left stick up | W |
| Stunt, on a straight | Right thumb straight up and hold | Right stick up | Up arrow |
| Turn 180 | Right thumb down and hold | Right stick down | Down arrow |
| Spin 360 | Draw a circle with the right thumb | Circle with the right stick | Q, E |
| Backflip, in the air | Left thumb up, then quickly down | Left stick up, then quickly down | W, then quickly S |
| Front flip, in the air | Left thumb down, then quickly up | Left stick down, then quickly up | S, then quickly W |
| Boost | Tap the right side | A, R1, R2 | Space |
| Kick or punch a rival beside you | Tap the left side | B, L1 | X |
| Camera: far, close, low, very close | Pause menu or settings | X | C |
| Full screen | Button in the stage and pause menus | Same menus | F |

The right thumb moves the vehicle, the left thumb moves the rider. The sticks appear wherever the thumbs land. Menus work with all three.

## Driving school

"School" in the stage menu. Steer, brake, slide, slingshot, racing line, countersteer, hairpin, switchback, push, boost, 360, 180, stunt, flip, kick, combo and a final run. The road stands still while a card is up, short words on the road tell you when to push and when to let go, and a miss starts the lesson again. It costs nothing and gives no stars.

## How to be fast

- The dial shows your angle. The yellow zone is the angle this bend wants at this speed. Hold the needle there and the slingshot loads; let go as the road opens and it fires. Three full bars push hardest.
- Two thumbs, one bend: the right one sets the angle, the left one the line. Steer against the slide to run straighter (all the way: straight on, still sideways), with it to turn in harder.
- Always too much angle? The settings have a drift sensitivity, also in the pause menu: it sets how far a full push swings the tail (30 to 74 degrees). "Steering help" keeps a slide on the road while the left thumb rests.
- Swing straight from one slide into the opposite one (a switchback) to keep the chain and the load.
- In a slide, a foot on the road turns tighter. All the way down, the heel digs in and brakes. Hanging off leaves the bend faster, but on a wider line.
- In a 360, lean forward to curl up and spin faster, lean back to stretch the legs and spin slower.
- On straights, push about once a second. Pushes in rhythm get stronger; hurried ones give nothing.
- Every vehicle has its own stunt. It pays more the longer you hold it, but you can hardly steer. Hit something and you fall off and lose the chain.
- In the air you can turn over: up and quickly down on the left stick is a backflip, down and up a front flip. Do it again for a double. Draw a circle with the right stick at the same time and it becomes a backflip 360. Begin right after the take-off, or a moment before: whoever comes down on the head falls off and loses the chain. Roads without a real jump have wooden ramps at the side of the straights, with coins above them.
- Brush the yellow paint on the inside of bends (clipping points), pass close to walls, sit behind a rival for a slipstream.
- Points stay in an open chain until it ends. A hard knock loses it, a light one costs half. A boost pays part of it out early.
- KICK lights up when somebody is beside you: a kick slows them down and pushes them aside, a punch works at arm's length. The angrier ones hit back; you see them lift a leg first.
- The slingshot looks ahead. If the next bend is near, part of it is saved as boost instead of throwing you into the wall.
- Tap boost as the lamps turn green for a flying start.

Coins lie on every road, always in the same places: inside and outside of bends, in waves on straights, in the air behind jumps. Red ones count five. They are yours when you reach the finish.

The shop takes only these coins: 20 helmets and hats, from a propeller cap for 60 to a crown for 900, and 18 suits, from pyjamas with bunny slippers for 100 to solid gold for 1,000. Everything can be tried on before you buy it.

Garage, then "Number, stickers": pick your race number (0 to 99, free) and put stickers on the back, the sides and the front. Five of the 24 are free, the others cost 30 to 120 coins.

Each stage has three stars: a time, a score and a stage goal. Stars unlock stages and vehicles. Some stages also want a place among the first three on an earlier stage, and the last one wants a win. Rivals can be set to easy, normal or hard; a place counts at any level.

## Stages

| | Name | Place | Length | Opens with |
|---|---|---|---|---|
| 1 | Meadow Pass | Alps | 1.3 km | from the start |
| 2 | Cypress Coast | Mediterranean | 1.2 km | from the start |
| 3 | Hill Street | Bay city | 1.0 km | from the start |
| 4 | Splash Canyon | Water park | 0.9 km | 2 stars |
| 5 | Vineyard Lane | Golden hills | 1.2 km | 4 stars |
| 6 | Twelve Hairpins | Alps | 1.6 km | 6 stars, first 3 on Vineyard Lane |
| 7 | Blossom Road | Honshu in April | 1.1 km | 8 stars |
| 8 | Maple Touge | Honshu | 1.2 km | 10 stars |
| 9 | Wind Farm | Northern ridge | 1.4 km | 12 stars |
| 10 | Park and Slide | Level 9 to street | 1.5 km | 14 stars |
| 11 | Old Town Drop | Harbour town | 1.0 km | 16 stars, first 3 on Park and Slide |
| 12 | Container Port | Harbour, terminal 4 | 1.1 km | 18 stars |
| 13 | Powder Pass | Alps in January | 1.4 km | 20 stars |
| 14 | Jungle Temple | Lost valley | 1.2 km | 22 stars, first 3 on Container Port |
| 15 | Flyover | Interchange 12 | 1.3 km | 24 stars |
| 16 | Ice Run | Bobsleigh track | 1.2 km | 26 stars, first 3 on Flyover |
| 17 | Storm Drain | Under the city | 1.4 km | 28 stars |
| 18 | Giant Forest | Redwood coast | 1.0 km | 30 stars |
| 19 | Dune Sea | Great sand desert | 1.4 km | 32 stars, first 3 on Storm Drain |
| 20 | Red Canyon | High desert | 1.3 km | 34 stars |
| 21 | Neon Rain | Downtown, 2 am | 1.2 km | 36 stars, first 3 on Red Canyon |
| 22 | Giant Kickers | Snow park | 1.2 km | 38 stars |
| 23 | Big Dig | Open pit mine | 1.2 km | 40 stars |
| 24 | Neon Slide | Night water park | 1.0 km | 42 stars, first 3 on Giant Kickers |
| 25 | Pier Coaster | Old fairground | 1.1 km | 44 stars |
| 26 | Lantern Night | Hill temple town | 1.0 km | 46 stars, first 3 on Pier Coaster |
| 27 | Single Track | Highlands | 1.2 km | 48 stars |
| 28 | Midnight Touge | Honshu, moonlight | 1.2 km | 50 stars |
| 29 | Old Mine | Inside the mountain | 1.1 km | 52 stars, first 3 on Single Track |
| 30 | Tea Terraces | Cloud hills | 1.1 km | 55 stars |
| 31 | Eagle Road | Fjord | 1.4 km | 57 stars, first 3 on Tea Terraces |
| 32 | Dam Buster | Spillway | 1.4 km | 59 stars |
| 33 | Rooftop Run | Above the city | 1.1 km | 61 stars |
| 34 | Storm Pass | Cordillera | 1.2 km | 63 stars, first 3 on Dam Buster |
| 35 | Blue Glacier | Ice field | 1.3 km | 65 stars |
| 36 | Caldera | Volcano rim | 1.1 km | 68 stars, first 3 on Blue Glacier |
| 37 | Lava Tube | Under the volcano | 1.3 km | 70 stars |
| 38 | Midnight Blizzard | High pass, -20 degrees | 1.5 km | 72 stars |
| 39 | Summit to Sea | All of it | 2.2 km | 74 stars, first 3 on Lava Tube |
| 40 | The Long Way Down | Observatory to harbour | 2.2 km | 76 stars, win Summit to Sea |

## Vehicles

| Name | Stars needed | Stunt | Character |
|---|---|---|---|
| Slick Trike | from the start | Superman | Pedal-less trike on plastic rear sleeves. Does everything well. |
| Caster Kart | from the start | Kart surf | Swivel wheels at the back. Swings out at a touch and spins like a top. |
| Soapbox | 4 | Submarine | Long, low and slippery. Fast on straights, slow to turn round. |
| Shopping Trolley | 8 | Scooter | Four wheels, four opinions. Hard to calm down, pays the best style. |
| Office Chair | 12 | Belly flight | Nothing spins faster. Nothing stops spinning slower. |
| Bathtub | 17 | Back scrub | Cast iron on casters. Shrugs off walls and keeps its speed in a slide. |
| Street Luge | 23 | Street surf | Flat on your back, feet first. The fastest thing here, if you hold the line. |
| Sofa | 29 | Beauty pose | Wide, heavy and calm. Slides for ever at big angles. |
| Snow Tube | 35 | Handstand | Inflatable. Bounces off every wall for free, holds on to nothing. |
| Giant Skate | 42 | Flamingo | A roller skate for a very large foot. Sharp, quick and unforgiving. |

## Tests

```sh
npm test             # simulation, scoring, gestures, the lessons, all 40 stages (no browser)
CHROME=<path to Chrome> npm run test:ui   # touch, keyboard, gamepad and graphics loss in a real browser; needs `npm run dev` running
```

Every push to `main` runs `npm test`, builds the game and puts it on GitHub Pages (`.github/workflows/pages.yml`).

The settings show which version is running: the number from `package.json`, then day and commit of the build. "Reload game" next to it asks the host again for every file in use and restarts, for games installed on a phone where the browser has no reload button. Progress stays.

How the code is organised, how assets are made and where they come from: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
