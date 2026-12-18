# Skill: Three.js and React Three Fiber

## Goal
Build maintainable, performant 3D scenes inside the isolated application.

## Rules
- Keep Three.js scene code in client components.
- Separate scene composition, reusable objects, camera controls, and UI overlays.
- Prefer reusable geometries and materials where practical.
- Dispose of manually created geometries, materials, and textures when no longer needed.
- Avoid unnecessary per-frame React state updates.
- Use demand-based rendering or pause inactive animation where appropriate.
- Load large assets progressively and show loading feedback.
- Provide a graceful fallback when WebGL cannot initialize.

## Review questions
- Are render loops and event handlers efficient?
- Are resources cleaned up?
- Can scene elements be reused and tuned independently?
- Does the scene remain usable on mid-range hardware?
