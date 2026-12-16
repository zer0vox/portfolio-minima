# Metal Snake · Interactive hero studies

[Open the visual review](Viper-interaction-studies.pdf) and turn to pages 6 and 7 to see the snake move behind **SUMIP**. This is a set of stills for deciding the action. The portfolio, model, motion data and running preview are unchanged.

## The idea

Let the page open on a complete, resting viper. Keep the camera and lettering fixed. A visitor who pauses the pointer nearby gets a glance. Someone who deliberately activates the viper sees it slip behind the name once. Someone who wants the work can go straight there.

My read of the [existing sequence](references/current-motion.jpg) is that the most distracting change happens before the slither. While the near coil swings out of sight, the camera climbs, the highlights change and the face becomes a top view. That gives the eye very little to track, even with a nearly constant spine length. The new studies keep the perspective steady. [The previous 7.5-second shader render](references/current-motion.mp4) is included for comparison.

## Compare the actions

Read each board left to right, then down. These timings are starting points for a future motion study.

| Study | Visitor action | Response | Decision |
| --- | --- | --- | --- |
| [A · A glance](boards/01-notice.png) | Pause near the head | In about 0.55 s, lift the chin, look slightly to one side and settle. | The quietest version. The bright foreground loop is a good fixed landmark. |
| [B · One glide](boards/02-glide.png) | Activate the viper | In about 0.8 s, let the head touch the ground and move one bend to the right. | Choose this if the viper should stay visible. Keep the skull rigid and check the loop crossing. |
| [C · Out of frame](boards/03-exit.png) | Activate an overhead viper | In about 1 s, let the head, belly and fine tail leave the right edge. | A standalone overhead composition. The face is harder to see, and repeating the same S would look like sliding a sticker. |
| [D · Under the name](boards/04-dip.png) and [the last coil](boards/05-clear.png) | Activate the front-facing viper | In about 1.15 s, dip the nose behind the name, release the rear loop and draw the tail through. | My pick. The lettering gives the snake a place to go and keeps a visible reference for scale. The shared frame is a handoff, played once. |

The [rear coil detail](boards/06-coil-detail.png) expands the movement between 0.52 and 0.77 seconds in D. Watch the opening on the right and the dark space under the crossing. The final change of tail direction still needs to be resolved in 3D.

## How A and D could work together

- **At rest** the name, engineering headline, navbar and project controls are already visible. Keep the golden ratio as a spiral-shaped reflection in the scales. This would replace the opening sculpture morph in this concept only.
- **Pointer** movement pauses near the viper for roughly 160 ms. The head turns a few degrees toward the visitor once. Rapid passes get no response. After settling, it can look back slowly. Avoid continuous cursor tracking.
- **Tap, click or keyboard** activates D directly from the current resting or looking pose. Use the viper itself as the target with a visible focus outline and the accessible name “Let the viper slip away”. Enter and Space should work. A short “Tap the viper” cue could appear once on touchscreens. The decorative glance is optional.
- **A swipe** always scrolls. Cancel the activation when a touch becomes a swipe. Never pin the page, reverse the movement with scroll or delay the carousel. Ignore extra taps during the one action.
- **After the exit** keep the lettering where it is. Restore the coil out of view. If a keyboard user activated the disappearing control, keep focus predictable and the projects link reachable.
- **Reduced motion or unavailable graphics** gets a resting still and immediate navigation. Omit the motion control and its cue.

## Interpolate the action

The next useful test would be a plain 3D rehearsal with one fixed lens. Give the skull a short, curved route down over the front coil. Animate how far it travels along that route. Let the next section of the neck follow that same bend a beat later. Release one loop at a time to supply the length being drawn forward. Keep the rear contact patch planted until the front has paid out. The scales should travel with their piece of skin.

Review the motion slowly and at normal speed. Track a brow horn, a bright scale on the left loop and the tail tip. The skull should keep its proportions, the scale should stay planted until its loop moves, and the tail should follow the same curve. The black gaps between coils should open cleanly without any section passing through another. If a full exit feels hurried, keep the short glide in B.

## Reference shelf

- The [front reference](references/coil.png) sets the skull shape, swept horns, eyes, mass and metal finish. The [overhead reference](references/overhead.png) sets the taper and bend spacing. Both are copies of the supplied images. The [existing GLB](../../models/metal-viper.glb) is a posed asset without a motion rig.
- [CaliforniaHerps · Southwestern Speckled Rattlesnake](https://www.californiaherps.com/snakes/pages/c.pyrrhus.html) lists a coiled rattlesnake uncoiling and moving into cover under *Short Videos and Sounds*. Use the first clip to study when the rear loop releases. This is a movement reference from a different animal.
- [Bruce Jayne · What Defines Different Modes of Snake Locomotion?](https://pmc.ncbi.nlm.nih.gov/articles/PMC7391877/) includes filmed movement tracings in Figure 3. Compare panels E and F to see the differences between lateral undulation on land and sidewinding. For this concept follow a bend down the spine and keep the belly grounded.
- [Smithsonian’s National Zoo · How Do Snakes Move Without Legs?](https://nationalzoo.si.edu/news/how-do-snakes-move-without-legs) gives an overview of the different ways a snake can travel. Use it to compare a subtle forward advance with a more pronounced lateral wave.
- [W3C · Pointer cancellation](https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation) explains why activation on release matters for touch. [W3C · Animation from interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions) covers motion preferences and nonessential effects during scroll.

The [generation prompts](prompts.md) record the references and exact prompts for the built-in image generator. The stills are concept art. Horn length, scale placement and overlap vary between drawings. Use the poses as direction for a single 3D model. Directly blending the pictures would reproduce the apparent stretching we want to remove.
