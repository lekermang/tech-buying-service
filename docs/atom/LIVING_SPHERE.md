# Living Sphere V11

One ATOM runtime and one voice controller. The shop homepage keeps the compact floating sphere. `/reliseii` mounts the large brand sphere. The shop hero image is not replaced by an orb.

## Placement

- Shop `/`: floating compact sphere, 62 px idle, 96 px while a conversation is active.
- `/reliseii`: large brand sphere, `min(72vw, 520px)`. The compact floating sphere is hidden on this route so two spheres are not shown together.
- `/atom`: existing studio sphere.

## Motion and color

Particle displacement for voice uses `atom.meter()` RMS from the existing audio meter. Listening and user speech read the input meter. ATOM speech reads the output meter. Idle and waiting return 0. The shader still has a small state wave; it is not a random voice fake.

Technical state and emotion stay separate. Color profiles: silver idle, light blue listening, bright blue user speaking, violet analysis, copper-orange ATOM speaking, turquoise calm support, gold success.

## Quality

GPU path is WebGL with adaptive ECO/BALANCED/HIGH/ULTRA. If WebGL is missing, the 2D canvas fallback draws the older particle cloud. `prefers-reduced-motion` drops the GPU path to 12 fps and freezes canvas phase.

Configured particle budgets, not a measured frame-rate claim:

| Surface | Budget |
| --- | --- |
| Compact GPU | min(quality count, 320 ECO / 640 otherwise) |
| Brand / studio GPU | quality count 1200 / 3200 / 6400 / 12000 |
| Compact canvas fallback | 280 |
| Brand canvas fallback | 1500 |

A usable compact frame rate with thousands of GPU particles was not claimed. Compact uses the lower adaptive budget above.

## Observed local render

Headless Chrome on this machine, 1280×800, WebGL on:

- Shop `/` compact sphere: 62×62 CSS px, quality ECO, `canvas.dataset.particles = 325`.
- `/reliseii` brand sphere: 520×520 CSS px, quality ECO, `canvas.dataset.particles = 1200`.
- Reduced-motion `/reliseii` still mounted WebGL ECO with 1200 particles.

This environment selected ECO, so HIGH/ULTRA thousands were not rendered here. Talking size 96 px is in CSS; a live conversation was not started, so the pressed size was not photographed.

## Limits

- Live Poehali was not overwritten.
- GitHub shop homepage now shows the live tech photo `alt="iPhone, MacBook, Apple Watch, AirPods и золото — выкуп в Скупка24"` instead of the V10 hero orb.
- `/reliseii` on this branch is a sphere landing, not the live studio catalog.
- Microphone reaction was not exercised in a live session.
