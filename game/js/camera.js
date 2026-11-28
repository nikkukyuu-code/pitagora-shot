// Camera model measured from the video (900x720 design frame).
// World units: 1 unit = diameter of a standard ball. x right, y up, z toward the viewer.
export const DESIGN_W = 900, DESIGN_H = 720;
export const F = 1300;                       // focal length in design pixels
export const PHI = 40.681015296439014 * Math.PI / 180; // pitch (down)
export const CAM_H = 53.883;                 // camera height
export const CAM_Z = 54.923;                 // camera foot distance behind floor centre
export const XC = 0.075;
export const FLOOR_W = 17.9, FLOOR_L = 33.5;
const sp = Math.sin(PHI), cp = Math.cos(PHI);
export const FOVV = 2 * Math.atan((DESIGN_H / 2) / F) * 180 / Math.PI;
// pixel (design frame) -> world (x,z) on the plane at height H
export function px2w(px, py, H = 0) {
  const v = py - DESIGN_H / 2, den = F * sp + v * cp, t = (CAM_H - H) / den;
  const X = (px - DESIGN_W / 2) * t, Zf = (F * cp - v * sp) * t;
  return [X - XC, CAM_Z - Zf];
}
export function pxLen(px, py, len) { // approx world length of a pixel length along screen-x at that row
  const v = py - DESIGN_H / 2; return len * (CAM_H) / (F * sp + v * cp);
}
export function cameraPose(dx = 0, dz = 0) {
  return { pos: [dx, CAM_H, CAM_Z + dz], pitch: PHI };
}
