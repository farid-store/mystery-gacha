# Testing Checklist

## Repository safety
- [ ] All project changes are under `3d-testing/`.
- [ ] No root app files, shared configs, or existing feature files were changed.
- [ ] No secrets or production credentials are committed.

## Local application
- [ ] `npm install` completes inside `3d-testing/`.
- [ ] `npm run dev` starts successfully.
- [ ] The app loads at localhost without runtime errors.
- [ ] `npm run build` completes successfully.

## Experience
- [ ] Scene loads with a visible loading state.
- [ ] Camera and navigation controls work.
- [ ] Interactive objects expose clear feedback.
- [ ] Agent panels open and close correctly.
- [ ] No interaction traps the user in a panel or scene state.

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
