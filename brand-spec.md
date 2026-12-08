# SERVIO brand spec for the interactive demo

## Design read
- Artifact: `/demo` interactive product demo within the existing marketing site.
- Audience: restaurant and cafe owners evaluating the customer order flow and team handoff.
- Visual language: warm hospitality SaaS, using the current SERVIO public-site palette and restrained interface motion.
- Mode: Extension — preserve the existing identity, route behavior, language toggle, and conversion path.
- Design dials: variance 3/10, motion 2/10, information density 5/10, asset dependence 4/10, brand fidelity 10/10. This keeps the interaction familiar, focuses motion on state feedback, balances menu and order details, uses only available assets, and maintains current SERVIO styling.

## Brand assets
- Logo: `public/logo192.png` and `public/logo-icon.webp`.
- Current marketing hero image: `public/servio-home-hero.jpg`.
- Product overview video, supplied by the user and optimized for web: `public/demo/servio-overview.mp4` with poster `public/demo/servio-overview-poster.jpg`.
- No actual product screen recording was supplied; the page itself is an interactive sample flow and the video is presented as a motion-graphics overview.

## Tokens
- Ink / primary text: `#171A2F`.
- Warm page background: `#F7F4ED`.
- Paper: `#FFFDF8`.
- SERVIO orange: `#F47920`.
- Burnt-orange emphasis: `#A54700`.
- Border: `#E8E2D7`.
- Type: existing Tajawal-first stack, with current system fallback.
- Radius: 10–18px for controls and grouped demo surfaces.
- Motion: brief state transitions; no auto-playing video or motion-dependent interaction.

## Protected contracts and safety
- Keep `/demo` explicit and before the dynamic `/:slug` restaurant route.
- The demo uses local fixture state only; it must not contact Supabase, payment providers, or production ordering endpoints.
- Clearly label example products, prices, orders, and waiter calls as simulated.
- Video is opt-in with native controls; no autoplay.
- Keep Arabic and English strings, direction, keyboard access, and reduced-motion support.
