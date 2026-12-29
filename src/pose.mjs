export function poseAt(frame, fps) {
  const t = frame / fps;
  const angle = t * 0.67;
  return {
    corePitch: t * 0.6,
    coreYaw: t * 1.07,
    bob: Math.sin(t * 1.85) * 0.28,
    ringPitch: 0.37 + t * 0.32,
    ringYaw: t * 0.54,
    camX: Math.sin(angle) * 6.4,
    camZ: Math.cos(angle) * 6.4,
  };
}
