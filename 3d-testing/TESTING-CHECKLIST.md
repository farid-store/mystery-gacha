# Testing Checklist

## Repository safety
- [x] All project changes are under `3d-testing/`.
- [x] No root app files, shared configs, or existing feature files were changed.
- [ ] No secrets or production credentials are committed.

## Local application
- [ ] `npm install` completes inside `3d-testing/`.
- [ ] `npm run dev` starts successfully.
- [ ] The app loads at localhost without runtime errors.
- [ ] `npm run typecheck` completes successfully.
- [ ] `npm run build` completes successfully.

## Experience
- [x] Initial responsive page shell is implemented.
- [x] Initial Three.js scene renders through React Three Fiber.
- [ ] Scene has a robust loading state; WebGL fallback is present but browser verification is pending.
- [x] Basic orbit camera controls are implemented (browser verification pending).\n- [x] Selecting a specialist card or 3D workstation requests smooth camera focus.\n- [ ] Verify camera focus, return-to-overview, and orbit interaction in a browser.
- [x] Six workstation objects are clickable and expose agent profile feedback.
- [x] Agent panels open from 3D workstations and destination cards, and close correctly.
- [x] Local conversation preview accepts input and displays clearly labelled sample responses.
- [ ] Verify conversation input, scrolling, and responsive layout in a browser.

## Compatibility and performance
- [ ] Chrome desktop.
- [ ] Edge desktop.
- [ ] Tablet viewport.
- [ ] Mobile viewport.
- [ ] WebGL unavailable / unsupported fallback.
- [ ] Reduced-motion preference.
- [ ] No severe console errors or avoidable asset-loading failures.

## Deployment
- [ ] Vercel project uses Root Directory `3d-testing`.
- [ ] Preview deployment succeeds.
- [ ] Preview URL is reachable independently of the main website.
- [ ] Main Mystery Gacha deployment remains unaffected.
