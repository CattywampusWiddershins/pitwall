/* Your face (Editor > Drivers): finds the points of a face in a photo, off the page, with Google's MediaPipe face landmarker
   (src/lib/mediapipe, Apache 2.0). In: { id, bitmap } (an ImageBitmap). Out: { id, ok, w, h, faces: [{ pts: Float32Array 478 x (x px, y px, z), box }] }. */
importScripts('lib/mediapipe/vision_bundle.js');
let FL = null;
async function ready() {
  if (FL) return FL; const base = new URL('lib/mediapipe/', self.location.href).href;
  const fs = await Vision.FilesetResolver.forVisionTasks(base + 'wasm');
  FL = await Vision.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: base + 'face_landmarker.task', delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 4, minFaceDetectionConfidence: 0.3, minFacePresenceConfidence: 0.3 });
  return FL;
}
self.onmessage = async (e) => {
  const { id, bitmap } = e.data || {};
  try {
    const fl = await ready(), w = bitmap.width, h = bitmap.height, r = fl.detect(bitmap); bitmap.close?.();
    const faces = r.faceLandmarks.map(f => { const pts = new Float32Array(f.length * 3); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; f.forEach((p, i) => { pts[i * 3] = p.x * w; pts[i * 3 + 1] = p.y * h; pts[i * 3 + 2] = p.z * w; x0 = Math.min(x0, p.x * w); x1 = Math.max(x1, p.x * w); y0 = Math.min(y0, p.y * h); y1 = Math.max(y1, p.y * h); }); return { pts, box: [x0, y0, x1, y1] }; });
    self.postMessage({ id, ok: true, w, h, faces }, faces.map(f => f.pts.buffer));
  } catch (err) { self.postMessage({ id, ok: false, error: String(err && err.message || err) }); }
};
