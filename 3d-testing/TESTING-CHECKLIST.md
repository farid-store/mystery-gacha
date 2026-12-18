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
- [ ] Scene has a robust loading and WebGL fallback state.
- [x] Basic orbit camera controls are implemented (browser verification pending).
- [ ] Interactive objects expose clear feedback.
- [ ] Agent panels open and close correctly.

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
