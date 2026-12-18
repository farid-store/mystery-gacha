# Architecture

## Isolation model
This directory is planned as a standalone Next.js application. Its package manifest, Next.js configuration, TypeScript configuration, app source, assets, and styles must remain inside `3d-testing/`.

The root Mystery Gacha application is not a dependency of this prototype and must not be edited to make the prototype run.

## Planned structure
```text
3d-testing/
  app/
  components/
  scenes/
  agents/
  assets/
  styles/
  skills/
  package.json
  next.config.mjs
  tsconfig.json
  README.md
  PROJECT-SCOPE.md
  DESIGN-SYSTEM.md
  ARCHITECTURE.md
  DEVELOPMENT-ROADMAP.md
  TESTING-CHECKLIST.md
  CHANGELOG.md
```

## Rendering strategy
- Next.js App Router for the standalone shell and routes.
- React Three Fiber / Three.js for the interactive 3D scene.
- Keep browser-only 3D modules behind client component boundaries.
- Load expensive scene assets progressively.
- Provide a lightweight fallback when WebGL is unavailable.

## Data and agent strategy
Start with local typed configuration and deterministic demo responses. Do not introduce Firebase, authentication, external AI providers, or secrets until a later scope decision.

## Deployment
Create a separate Vercel project using the same GitHub repository and set its Root Directory to `3d-testing`. Verify the project root and build command before enabling deployments.
