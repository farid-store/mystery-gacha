# Development Roadmap

## Phase 0 — Isolation and safety
- [x] Create a dedicated feature branch.
- [ ] Establish the isolated project folder and baseline documentation.
- [ ] Verify no paths outside `3d-testing/` are changed.
- [ ] Record baseline repository and deployment assumptions.

## Phase 1 — Product and design specification
- [ ] Finalize the first-world experience and user journey.
- [ ] Define scene composition and navigation.
- [ ] Define agent roles, personalities, and interaction states.
- [ ] Review visual references and establish original design direction.

## Phase 2 — Standalone application foundation
- [ ] Add isolated package manifest and app configuration.
- [ ] Add Next.js App Router shell and global styles.
- [ ] Add Three.js / React Three Fiber scene foundation.
- [ ] Confirm local install, dev server, and production build.

## Phase 3 — 3D world
- [ ] Build the central lobby.
- [ ] Build the first set of work areas.
- [ ] Add lighting, materials, camera, and environmental details.
- [ ] Add responsive and low-performance fallbacks.

## Phase 4 — Agents and interactions
- [ ] Add agent identities and placements.
- [ ] Add click / focus interactions.
- [ ] Add contextual agent panels and demo conversations.
- [ ] Add navigation, transitions, and help cues.

## Phase 5 — Quality and performance
- [ ] Test desktop, tablet, and mobile.
- [ ] Test keyboard and pointer interaction.
- [ ] Optimize geometry, textures, draw calls, and loading.
- [ ] Check WebGL fallback and reduced-motion behavior.
- [ ] Pass production build and browser smoke tests.

## Phase 6 — Independent preview deployment
- [ ] Create separate Vercel project.
- [ ] Set Root Directory to `3d-testing`.
- [ ] Configure only required environment variables.
- [ ] Deploy and verify preview URL.
- [ ] Record deployment details in this README.

## Phase 7 — Review and optional integration
- [ ] User reviews the standalone experience.
- [ ] Document approved changes.
- [ ] Consider integration with the main site only after explicit approval.
