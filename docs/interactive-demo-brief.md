# Interactive demo page — implementation brief

## Mode
Extension of the current public SERVIO marketing site.

## Preserve
Current logo, typography stack, warm cream/orange/charcoal palette, bilingual language control, home route, registration route, and existing restaurant slug routes.

## Improve
Give prospects a no-signup way to try a sample customer menu, adjust a cart, submit a simulated order, call for service, switch to the team view, and move the order through its sample states. Add a prominent route to `/demo` from the marketing site. Place the supplied landscape motion-graphics video after the interaction with manual playback.

## Remove
Any implication that sample activity is real. The demo does not create backend records, payments, calls, or persistent customer data.

## Protected contracts
The public route tree and localized home content. The explicit `/demo` route must precede the restaurant `/:slug` catch-all.

## Design read and calibration
Warm hospitality SaaS. Low visual variance, low motion, medium information density, moderate asset dependence, maximum brand fidelity. Use supplied logo and video assets rather than invented interface screenshots.

## Highest-risk change
Route precedence and accidental calls to live ordering/payment services. Keep the route explicit and all demo interactions local to component state.

## Rollback
Remove the new page, its stylesheet, and the `/demo` route/CTA; existing routes and product data remain untouched.
