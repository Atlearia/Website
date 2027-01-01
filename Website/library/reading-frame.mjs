import {smooth,bookPose} from '../project-motion.mjs';
import {DIMENSIONS} from './project-shelf-layout.mjs';

// Both the shelf and the spread use the same optical axis in cabinet space.
export const shelfEye = [0, 1.04, 2.90];
export const shelfAim = [-.06, 1.14, 0];
const distance = 1.81;
const forward = shelfAim.map((v,i) => v - shelfEye[i]);
const length = Math.hypot(...forward);
const center = shelfEye.map((v,i) => v + distance * forward[i] / length);
const scale = 1.35;
const pageWidth = DIMENSIONS.width * scale;

// On short, wide phones the enlarged page can use the whole height. Leave
// room on either side of the centered leaf for the controls and a gutter.
export function sideNavigation(width, height) {
  const fullPageWidth = height * DIMENSIONS.width / DIMENSIONS.height;
  return height >= 220 && height <= 500 && (width - fullPageWidth) / 2 >= 160;
}

export function readingFrame(width, height, progress, focus = 0, pan = 0) {
  const aspect = width / height;
  const shelf = Math.tan(18.45*Math.PI/180) * Math.max(1, (aspect < .75 ? 1.46 : 1.5)/aspect);
  // Reserve space below the paper for the reader controls. A focused page
  // slides along the same plane, keeping the camera still even on a phone.
  const footer = Math.min(height*.23, width <= 700 ? 66 : 82);
  const alongside = sideNavigation(width, height);
  const visibleHeight = DIMENSIONS.height * scale / (.93 - footer/height);
  // The automatic portrait view keeps the full page above the toolbar.
  // On wide screens a manually enlarged page can extend past the frame.
  const singleHeight = alongside ? DIMENSIONS.height * scale / .93 :
    visibleHeight * (aspect > .8 ? .81 : 1);
  const fit = pages => Math.max(pages === 1 ? singleHeight : visibleHeight, pageWidth * pages / (aspect * .939));
  const span = fit(2) + (fit(1) - fit(2)) * focus;
  const zoom = smooth((progress - .52) / .48);
  const tangent = shelf + (span/(2*distance) - shelf) * zoom;
  return {
    center, scale, fov: 360/Math.PI * Math.atan(tangent),
    offsetY: span * footer * (alongside ? 1 - focus : 1) / (2*height) * smooth((progress-.74)/.26),
    offsetX: -pan * pageWidth / 2
  };
}

// The spine reaches the middle before the hinge swings. Leave clearance for
// the moving edge closest to the lens before filling the frame with paper.
export function readingPose(base,restRotation,progress,frame){
  const [centerX,height,depth] = frame.center;
  const pose=bookPose(base,restRotation,progress,{
    centerX,height,depth,scale:frame.scale,centerAt:.73,growAt:.68
  });
  const align=smooth((progress-.34)/.34);
  const closedWidth=DIMENSIONS.width*pose.scale*(1-smooth((pose.reveal-.32)/.64));
  return {...pose,align,offsetX:(frame.offsetX-closedWidth/2)*align,offsetY:frame.offsetY};
}
