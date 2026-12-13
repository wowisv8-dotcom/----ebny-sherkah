# 3D city: state of play (written 2026-12-13 ~09:30 EET)

Read this before touching `public/3d.js`. It is the handover for the next run.

## What is live right now
- Live URL: https://br-mute-heart-bddy68r8-ebny.compute-c-8.us-east-2.aws.neon.tech/ (Neon function `ebny`, project `dark-forest-57630632`, branch `production`).
- The city opens, and the six scanned pedestrians (person-01..06.glb) stand on the pavements.
- The yellow taxi is parked at the kerb on both avenues, medium and high only.
- Deployed build: taxi + crowd. The hero is switched OFF in the code.

## The hero: DONE and live (deployed 09:42:18)
`buildHero` now splits the body's own triangles into material groups (skin, jacket, tee neck band, jeans, shoes, hair) and renders them as ONE surface with a material array and `addGroup`. Nothing is duplicated, so nothing can z-fight. The silhouette comes from pieces in clear air: collar ring, wrist cuffs, shoe soles, gold buckle, zip and chest tag. Skin stays on the skin material at face, neck and hands.
Region cuts are calibrated from the mesh: hands hang at y 0.72-0.90 outside |x| 0.20, sleeves are |x| > 0.215, the neck band is |x| < 0.075 above y 1.42, hair is y > 1.735 with an upward or rearward normal.
The garment detail is also material groups on the same surface, never drawn-on geometry: hem band at the hip, yoke across the shoulders, centre seam down the back, outer arm seams, and the gold zip on the front. They come out slightly dashed where the triangles are small, which reads as stitching at gameplay distance.
Palette (main's direction, after the first pass looked like a wetsuit): jacket 0x343a44, trim/seams 0x687385, jeans 0x1f2530, shoes 0x141519, soles 0xdcd8ce, dark shirt at the throat 0x3a3f47. Nothing white on the torso.
What NOT to do: pushing a duplicated copy of the triangles along the scan's normals. On a concave body the shell folds through itself, so no offset is large enough everywhere, and bigger offsets make it worse. `polygonOffset` does not save it either. That was the earlier speckled render.

## Hard-won platform facts
- GLTFLoader and BufferGeometryUtils are vendored under `public/vendor/` and `public/utils/`. Their `three` imports were rewritten to RELATIVE paths (`./three.module.min.js`, `../vendor/three.module.min.js`). Never reintroduce a bare specifier: the page's CSP blocks inline scripts, so the import map never runs.
- `helmet` in `server.js` now allows `blob:` in img-src, connect-src and media-src. GLTFLoader delivers embedded textures as blob: URLs; without this the models fail to load. Nothing else was widened.
- The scans ship WITHOUT vertex normals. `bakeGLB` computes them; without that every surface renders unlit.
- The scan geometry is dense and indexed; hands hang at y 0.72-0.88 outside |x| 0.20, neck starts about y 1.56. Region cuts are calibrated to that.
- glTF forward is -Z for all of these assets. The game's player group expects -Z too, so the hero needs no extra rotation; the crowd gets +PI.

## How to verify 3D work without the live URL
My HTTP egress to the Neon host returns 400 `"query is not supported"` (main's egress is fine). The browser is not affected, so verify locally:
1. `node scripts/build-function.mjs`
2. Run the built app on loopback: `node -e "const a=require('./server.js'); const app=a.listen?a:a.app; app.listen(8099,'127.0.0.1')"` inside `dist/fn` with `.env.local` exported.
3. Drive `/usr/bin/google-chrome --headless=new --no-proxy-server --remote-debugging-port=9222 --use-angle=swiftshader` over CDP (Node 22 has a global WebSocket): register or log in via `fetch('/api/register')` and `fetch('/api/login')`, POST `{'mode':'3d'}` to `/api/mode` (the المدينة tab only appears in 3d mode), reload, click the المدينة button, wait ~15s, read `window.EBNY3D.current()`, then `Page.captureScreenshot`.
4. Run the local server with `NODE_ENV=development`. `.env.local` carries `NODE_ENV=production` after a deploy pulls env, and in production the session cookie is `secure`, so it is never sent back over plain http and every `/api/state` answers 401.
5. Crop the player with ffmpeg to judge close-up detail: `ffmpeg -i shot.png -vf "crop=130:170:580:190,scale=520:680" crop.png`.
A working script of this shape was used repeatedly today; rebuild it if it is gone (it lived at /tmp/shoot2.mjs).

## Accounts
- Real accounts, never touch: HASSAN id 5 `wowisv8@gmail.com`, احمد id 6 `wyantana28@gmail.com`.
- `verify1@example.com` (id 23) is main's own verification account. Do NOT delete it, and do not run `node dev/dbtest.mjs cleanup` while it exists: that command deletes every `p%@example.com` row and would take others with it.
- My throwaway test account was deleted. To make a new one for verification: `bash dev/mkuser.sh`, then `node dev/mkassets.mjs <email> car car villa palace`.

## Still open
- Pedestrians can share a spot with a tree, lamp or bench. Add a keep-out radius in `crowdSpots()`.
- People are static on purpose: the pack has no skeleton, so there is no walk cycle.
- Nothing has ever been pushed to Hassan's GitHub repo.

## Checkpoint
A full local checkpoint of this state exists as git commit `135935f` on `main` in `~/ebny` (never pushed), and as a portable bundle at `~/ebny-checkpoint-2026-12-13.bundle` (restore with `git clone <bundle> ebny-restored`). It holds the source, every model asset, the vendored three/GLTFLoader/BufferGeometryUtils, the dev tooling and this file. It does not hold `.env.local`, `.neon`, `node_modules` or `dist/`; rebuild the deployable with `node scripts/build-function.mjs`.

## Traffic (live since 11:51)
`buildTraffic()` / `driveTraffic()` in `public/3d.js`. Four loops of four junction waypoints around the blocks nearest the spawn; each car holds a 3.1 m lane offset on its right, drives to the next waypoint, eases through corners, and stops for anything in a look-ahead cone (other movers, the player's car, the player on foot). No pathfinding, no physics. Counts are 3/5/7 by preset and the taxi is the lead car on medium and high once its model has loaded (`refreshTraffic()` is called from the asset loader). `window.EBNY3D.traffic()` returns live positions and speeds for verification.

## Harness gotcha (2026-12-13)
`/tmp/shoot6.mjs` writes the low-preset shot to a fixed path `/downloads/local-city-low.png`.
Running a "before" build after an "after" build therefore overwrites the after-low image and
produces a pair of identical files. It now also writes a timestamped copy (`/downloads/low-<ms>.png`).
When producing before/after pairs, copy each shot to its final name immediately after the run,
before building the other version.

## Walk rig (2026-12-13)
The scans have no skeleton (hero-body.glb is one mesh, 16,625 tris, no skins or animations;
person-01..06 are ~1,290 tris each, same). Cutting them into limbs opens gaps at the joints, so
`public/3d.js` carries a procedural rig in the vertex shader: WALK_FUNCS / WALK_DECL / WALK_BODY
plus `walkUniforms`, `walkify` and `walkDepth`. Each vertex is rotated about analytic hip, knee and
shoulder pivots with smooth weights, so the surface bends instead of tearing and the scanned
geometry and texture are untouched.

- Hero: `HERO_U` in `buildHero`, phase advanced from distance travelled (`heroPhase`, HERO_STRIDE
  3.05 m per cycle) so the feet match the ground. Idle eases the phase back to legs-together and
  adds a slow sway; `walk()` in the city branch drives it. The loose pieces (soles, cuffs, collar,
  buckle, zip, tag) have their transform baked into their geometry so they live in body space like
  the body, and every hero material shares HERO_U. Body shadow uses `walkDepth(HERO_U, false)`.
- Crowd: `buildCrowd` clones each model's geometry (per-instance `aPhaseOff` attribute) and
  material, walkifies them, and registers walkers in `crowdWalkers`. The frame loop moves the
  instance matrices along a pavement segment that never crosses a road and eases the turn-around.
  `crowdUs` holds one uniform set per model; the frame loop sets uPhase/uAmp/uIdle for all of them.
- Two weight bugs worth remembering: the shader must declare every uniform itself (onBeforeCompile
  does not), and the arm band needs a lower y bound as well as an upper one, otherwise the outer
  edge of the feet and the shoe soles get dragged by the hands and stretch into skis.
- Debug hooks on window.EBNY3D: `peek(x,y,z,ty)` rides a camera with the hero, `freeze(p,t)` pins a
  world camera, `pose(phase,amp)` locks the hero's cycle, `hero()`, `crowd()`, `parts()`.
- Harness: `/tmp/shootwalk.mjs` shoots hero-walk-1..6.png from a fixed side camera, an idle frame,
  a pedestrian mid-stride and the low preset fps. Beware: `p.phase`-style screenshots need the
  keydown via CDP Input.dispatchKeyEvent, the on-page `keys` map is what the game reads.

## Shark side + admin (2026-12-13)
- Admin is `users.is_admin`, read from the row on every request (never in the token). No route sets it;
  change it in the database only. Privileged routes: GET /api/admin/overview, POST /api/admin/user/:id,
  /api/admin/company/:id, /api/admin/economy, POST /api/shark/settings. Act-as is the `as_user` cookie,
  honoured only for an admin and re-checked every request; it sets req.uid so the whole game runs as
  that player. Only id 5 (wowisv8@gmail.com) is admin.
- Shark as investor: `ventures` (generated founders, four profiles, plus member pitches tagged
  kind='member'), `investments`, `shark_settings` (display name Admin, sub حسن, congrats text).
  GET /api/shark/deals, POST /api/shark/invest (a greedy equity demand makes the founder walk away).
- Dividends: a member company's share accrues on the shark's clock at the company's profit rate
  (fallback `sectorRate()` when it has never ticked) into `est_total`; the member's own tick books the
  real figure into `real_total`; `credit = greatest(real_total, paid_total)` once real exists, and the
  payout is always `credit - paid_total`, so the two clocks settle instead of stacking. Generated
  ventures pay from their own simulated profit and can collapse, writing the stake off.
- `investments.value_at_deal` marks the stake from the price paid, not book value.
- Test scripts: /tmp/admintest.mjs (both directions), /tmp/settletest.mjs (silent member then settle),
  /tmp/ivshot.mjs (investor screen screenshots), /tmp/ordcheck.mjs (ordinary 403s).

## Onboarding (20:08 deploy)
- Companies tab: sectors sorted by setup; unaffordable ones render as `disabled` options with the shortfall in the label ("محتاج X زيادة"). No rejection on submit.
- Shark tile on home reads "محتاج شركة" with no company; the shark tab shows a card with a button to the create form instead of the pitch form.
- First-run card on home when `companies.length === 0` and `localStorage['ebny.firstrun']` is unset. One primary button (`data-act=firstco`, jumps to the companies tab) and one dismiss (`data-act=firstdismiss`). Both set the flag, so it shows once.
- New `fresh` mood for a player with no company; the `calm` line assumed he was already running something.
- Tested with a real registered account at 412x900 (Galaxy A05s size): no alerts on the first screen, created a company through the form, card gone on reload.

## Test-account hygiene
- Harness accounts are named `p5*` / `onb*` and get deleted after each run. `/tmp/cleanup.mjs` deletes every user except the keep list and their children in FK order, then prints an orphan check. Keep list: 5 (HASSAN) and 6 (احمد, a real signup, held pending a decision).
- Do NOT sweep "rows with no user": shark venture pitches have `user_id NULL` by design and investments carry `shark_user_id` with `owner_user_id NULL` for generated founders. That is Hassan's portfolio.

## Voice (20:17 deploy, commit 451ecf8)
- 32 clips at public/audio/, mapped in `VOICE_CLIPS`; the name clips are `RIVAL_CLIPS` (Arabic name -> rival_N) and `SECTOR_CLIPS` (sector key -> sector_x).
- `voiceScan()` runs at the end of every render and fires on conditions in state: greet_day (daily, night:false), co_founded (new company id), first_profit (per company, marker `profit.<id>`), level_up, million (company book >= 1e6, once), crisis (crisis_name changed), back_3d (3 days since `seen`), news-driven rival_passed / shark_deal / branch, sector_lead (rank 1, marker clears when he drops), shark session accepted/lost per session.
- The news loop skips the first run (marker at 0) so an existing player does not get a burst on first load.
- `VOICE.seq([...])` plays a spliced line and counts as one key; `can()` takes `requireFile:false` for those.
- All gates live: no autoplay before the first tap, no fire while an input has focus or a shark session is open, mute in settings, cap 20, per-key windows.
