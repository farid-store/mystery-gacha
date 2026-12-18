# Skill: Performance Optimization

## Goal
Keep the 3D experience responsive across common desktop and mobile devices.

## Rules
- Set a sensible renderer pixel ratio and avoid excessive supersampling.
- Keep polygon counts, material count, texture sizes, and shadow maps controlled.
- Use instancing for repeated objects where it helps.
- Lazy-load nonessential scenes and assets.
- Avoid expensive real-time shadows and post-processing by default.
- Pause or reduce animation when the page is hidden or the scene is inactive.
- Measure before optimizing and record any trade-offs.

## Review questions
- What is the largest performance cost?
- Can visual quality be retained with fewer resources?
- Does the experience remain usable on integrated graphics?
- Is there a fallback for devices without WebGL?
