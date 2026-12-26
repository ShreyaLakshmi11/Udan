/**
 * MediaPipe Pose Landmarker, loaded on demand from a CDN.
 *
 * Nothing here runs unless she turns the camera on, so the voice-only session
 * stays light: no bundle weight, no model download, no extra cost.
 */

const CDN = process.env.NEXT_PUBLIC_MEDIAPIPE_CDN || "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL =
  process.env.NEXT_PUBLIC_POSE_MODEL ||
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

export interface PoseLandmarker {
  detectForVideo(video: HTMLVideoElement, timestamp: number): { landmarks?: { x: number; y: number; z: number; visibility?: number }[][] };
  close?: () => void;
}

let pending: Promise<PoseLandmarker> | null = null;

export function loadPoseLandmarker(): Promise<PoseLandmarker> {
  if (!pending) {
    pending = (async () => {
      // webpackIgnore keeps this a runtime import: the model code never lands in the bundle.
      const vision = (await import(/* webpackIgnore: true */ `${CDN}/vision_bundle.mjs`)) as {
        FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
        PoseLandmarker: { createFromOptions(files: unknown, opts: unknown): Promise<PoseLandmarker> };
      };
      const files = await vision.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
      const options = (delegate: "GPU" | "CPU") => ({
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: "VIDEO" as const,
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      try {
        return await vision.PoseLandmarker.createFromOptions(files, options("GPU"));
      } catch {
        // Some Android browsers and every headless run have no usable WebGL2.
        // The CPU delegate is slower but works everywhere.
        return await vision.PoseLandmarker.createFromOptions(files, options("CPU"));
      }
    })().catch((err) => {
      pending = null; // let a later attempt try again
      throw err;
    });
  }
  return pending;
}

/** Camera stream for the form check: front camera, modest resolution. */
export async function openCamera(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
}
