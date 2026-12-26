/**
 * MediaPipe Pose Landmarker, loaded on demand from a CDN.
 *
 * Nothing here runs unless she turns the camera on, so the voice-only session
 * stays light: no bundle weight, no model download, no extra cost.
 *
 * This file is deliberately paranoid, because the camera is the one part that
 * can fail on a phone in ways she cannot see:
 *  - two CDNs, so one blocked host does not kill it,
 *  - a timeout on every network step, so it never hangs on "starting camera",
 *  - a named stage on every failure, so the screen can say what broke,
 *  - GPU first, CPU second, and a cache that notices when an instance is closed.
 */

export type PoseStage = "library" | "engine" | "model" | "start" | "camera";

export class PoseError extends Error {
  stage: PoseStage;
  constructor(stage: PoseStage, message: string) {
    super(message);
    this.stage = stage;
    this.name = "PoseError";
  }
}

const CDNS = [
  process.env.NEXT_PUBLIC_MEDIAPIPE_CDN || "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14",
  "https://unpkg.com/@mediapipe/tasks-vision@0.10.14",
];

const MODEL =
  process.env.NEXT_PUBLIC_POSE_MODEL ||
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

const LOAD_TIMEOUT_MS = 25_000;

export interface PoseLandmarker {
  detectForVideo(video: HTMLVideoElement, timestamp: number): { landmarks?: { x: number; y: number; z: number; visibility?: number }[][] };
  close?: () => void;
}

function withTimeout<T>(work: Promise<T>, ms: number, stage: PoseStage, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new PoseError(stage, `${what} timed out after ${Math.round(ms / 1000)}s`)),
      ms,
    );
    work.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

let pending: Promise<PoseLandmarker> | null = null;
let live: PoseLandmarker | null = null;

type VisionModule = {
  FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
  PoseLandmarker: { createFromOptions(files: unknown, opts: unknown): Promise<PoseLandmarker> };
};

async function importVision(): Promise<VisionModule> {
  let lastError: unknown = null;
  for (const cdn of CDNS) {
    try {
      // webpackIgnore keeps this a runtime import: the model code never lands in the bundle.
      return (await withTimeout(
        import(/* webpackIgnore: true */ `${cdn}/vision_bundle.mjs`) as Promise<VisionModule>,
        LOAD_TIMEOUT_MS,
        "library",
        "Loading the pose library",
      )) as VisionModule;
    } catch (err) {
      lastError = err;
    }
  }
  throw new PoseError(
    "library",
    lastError instanceof PoseError
      ? lastError.message
      : "the pose library could not be downloaded (network or CDN blocked)",
  );
}

export function loadPoseLandmarker(): Promise<PoseLandmarker> {
  // A closed landmarker cannot be reused; drop the cache instead of handing back a dead one.
  if (pending && live === null) pending = null;
  if (!pending) {
    pending = (async () => {
      const vision = await importVision();

      const files = await withTimeout(
        vision.FilesetResolver.forVisionTasks(`${CDNS[0]}/wasm`),
        LOAD_TIMEOUT_MS,
        "engine",
        "Loading the pose engine files",
      );

      const options = (delegate: "GPU" | "CPU") => ({
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: "VIDEO" as const,
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      let created: PoseLandmarker | null = null;
      let firstError: unknown = null;
      try {
        created = await withTimeout(
          vision.PoseLandmarker.createFromOptions(files, options("GPU")),
          LOAD_TIMEOUT_MS,
          "model",
          "Downloading the pose model",
        );
      } catch (err) {
        firstError = err;
      }
      if (!created) {
        // Most Android phones cannot give WebGL2 to a second canvas, and every
        // headless run fails here. CPU is slower but works everywhere.
        try {
          created = await withTimeout(
            vision.PoseLandmarker.createFromOptions(files, options("CPU")),
            LOAD_TIMEOUT_MS,
            "model",
            "Downloading the pose model",
          );
        } catch (err) {
          const detail = err instanceof PoseError ? err.message : firstError instanceof PoseError ? firstError.message : "";
          throw new PoseError(
            "model",
            detail || "the pose model could not start on this phone (about 6 MB, needs a stable connection)",
          );
        }
      }

      live = created;
      const originalClose = created.close?.bind(created);
      created.close = () => {
        try {
          originalClose?.();
        } finally {
          live = null;
          pending = null;
        }
      };
      return created;
    })().catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/** Camera stream for the form check: front camera, modest resolution. */
export async function openCamera(): Promise<MediaStream> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new PoseError("camera", "this browser has no camera API (the page must be HTTPS)");
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "NotAllowedError") throw new PoseError("camera", "camera permission was refused for this site");
    if (name === "NotFoundError") throw new PoseError("camera", "no camera was found on this device");
    if (name === "NotReadableError") throw new PoseError("camera", "another app is using the camera");
    throw new PoseError("camera", name ? `camera failed (${name})` : "the camera could not be opened");
  }
}
