# Golden Break 3D Zone

An isolated 3D experience prototype for Golden Break Capital, inspired by immersive agent/workspace experiences such as hannn.my.id/agents.

## Project status
- Current phase: interactive 3D world prototype; local verification and deployment remain.
- Current implementation: six specialist workstations, distinct zone displays, selectable agent profiles, local-only conversation previews, animated activity beacons, and smooth camera focus navigation.
- AI services, authentication, member data, and live market feeds are not connected.
- Build/browser verification: pending; do not treat the prototype as production-ready yet.
- Deployment: not configured yet; no preview URL exists.
- This project is intentionally independent from the Mystery Gacha application.

## Safety boundary
All project source code, assets, configuration, documentation, and skills must live inside `3d-testing/`. Do not modify, move, rename, or delete files outside this directory for this project.

The existing root Next.js application remains the production website. This folder is a standalone application with its own package manifest and configuration.

## Local development
Run these commands from this directory:

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

Production verification:

```bash
npm run typecheck
npm run build
npm start
```

## Documentation
- [Project scope](./PROJECT-SCOPE.md)
- [Design system](./DESIGN-SYSTEM.md)
- [Architecture](./ARCHITECTURE.md)
- [Development roadmap](./DEVELOPMENT-ROADMAP.md)
- [Testing checklist](./TESTING-CHECKLIST.md)
- [Changelog](./CHANGELOG.md)
- [Skills](./skills/)

## Deployment plan
A separate Vercel project will point to this repository with Root Directory set to `3d-testing`. No preview URL exists yet. The URL will be recorded here after deployment is actually configured.
