// Photo in, corner positions out. Shared by the app (main.js) and the test page.
import { findMarkers } from './markers.js';
import { orientCorners } from './scan.js';

const PHOTO_MAX = 2000;   // longest side kept for reading colours (phone photos are ~4000)
const DETECT_MAX = 1000;  // longest side used to look for corner markers (speed)
export const ORIENT_MIN_CONTRAST = 0.3; // orientation mark must be this much darker than paper

export async function photoFromFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // browsers apply the photo's EXIF rotation when drawing
    const s = Math.min(1, PHOTO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * s);
    canvas.height = Math.round(img.naturalHeight * s);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Returns { img, corners, found, orientContrast }. When the markers are not found,
// corners is a placeholder rectangle for the user to drag onto the markers.
export function locateSheet(photo) {
  const img = photo.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, photo.width, photo.height);
  const s = Math.min(1, DETECT_MAX / Math.max(photo.width, photo.height));
  const w = Math.round(photo.width * s), h = Math.round(photo.height * s);
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(photo, 0, 0, w, h);
  const d = sctx.getImageData(0, 0, w, h).data;
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];

  const res = findMarkers(gray, w, h);
  if (!res.corners) {
    const W = photo.width, H = photo.height;
    return {
      img,
      found: false,
      orientContrast: 0,
      candidates: res.candidates.length,
      corners: [[W * 0.1, H * 0.1], [W * 0.9, H * 0.1], [W * 0.9, H * 0.9], [W * 0.1, H * 0.9]],
    };
  }
  const guess = res.corners.map(([x, y]) => [x / s, y / s]);
  const o = orientCorners(img, guess);
  return { img, found: true, orientContrast: o.contrast, candidates: res.candidates.length, corners: o.corners };
}
