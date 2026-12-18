# Development Roadmap

## Phase 0 — Isolation and safety
- [x] Create a dedicated feature branch.
- [x] Establish the isolated project folder and baseline documentation.
- [x] Verify no paths outside `3d-testing/` are changed.
- [x] Record baseline repository and deployment assumptions.

## Phase 1 — Product and design specification
- [x] Define the initial experience scope and design direction.
- [x] Define the initial destination areas and agent roles.
- [x] Document architecture and development standards.

## Phase 2 — Standalone application foundation
- [x] Add isolated package manifest and app configuration.
- [x] Add Next.js App Router shell and global styles.
- [x] Add Three.js / React Three Fiber scene foundation.
- [ ] Verify local install, typecheck, dev server, and production build.

## Phase 3 — 3D world
- [x] Build the first central command-room environment prototype.
- [x] Add six workstation zones with differentiated base materials, accent strips, and individual backboard display identities; separate architectural rooms remain future work.
- [x] Add initial lighting, materials, room structure, and orbital camera controls.
- [ ] Add responsive and low-performance fallbacks.

## Phase 4 — Agents and interactions
- [x] Add six agent identities and workstation placements.
- [x] Add click interactions for 3D workstations and destination cards.
- [x] Add contextual agent profile panels.
- [x] Add local canned-response conversation previews (AI is not connected).
- [x] Add zone navigation from specialist cards with smooth camera focus and return-to-overview behavior.\n- [x] Add subtle animated activity beacons and on-screen interaction guidance.\n- [ ] Add keyboard navigation and richer transition/accessibility cues.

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
