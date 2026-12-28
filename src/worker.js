// Detecção fora da thread principal, para a imagem não travar.
import { FilesetResolver, FaceLandmarker, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
let det, kind;
onmessage = async ({ data: m }) => {
  try {
    if (m.init) {
      kind = m.init; const fs = await FilesetResolver.forVisionTasks(m.base + 'mediapipe/wasm', true), C = { face: FaceLandmarker, hand: HandLandmarker, pose: PoseLandmarker }[kind];
      const o = kind === 'pose' ? { numPoses: 1 } : kind === 'face' ? { numFaces: 1, outputFaceBlendshapes: true } : { numHands: 2, minHandDetectionConfidence: .4, minHandPresenceConfidence: .4, minTrackingConfidence: .4 };
      for (const delegate of m.order) try { det = await C.createFromOptions(fs, { ...o, runningMode: 'VIDEO', baseOptions: { modelAssetPath: `${m.base}mediapipe/${m.file ?? kind + '_landmarker'}.task`, delegate } }); postMessage({ ready: delegate }); return; } catch (e) { console.warn(kind, delegate, e); }
      throw new Error('rastreador indisponível');
    }
    const t0 = performance.now(), r = det.detectForVideo(m.bmp, m.t); m.bmp.close(); const ms = performance.now() - t0;
    if (kind === 'face') postMessage({ id: m.id, t: m.t, ms, lm: r.faceLandmarks[0], blend: Object.fromEntries((r.faceBlendshapes[0]?.categories ?? []).map(c => [c.categoryName, c.score])) });
    else if (kind === 'pose') postMessage({ id: m.id, t: m.t, ms, lm: r.landmarks[0], world: r.worldLandmarks[0] });
    else postMessage({ id: m.id, t: m.t, ms, lm: r.landmarks, side: r.handedness.map(h => (h[0].categoryName === 'Left' ? 1 : -1) * h[0].score) });
  } catch (e) { postMessage({ id: m.id, error: String(e.message || e) }); }
};
