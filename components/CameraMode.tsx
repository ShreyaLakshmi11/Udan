"use client";

import { useEffect, useRef, useState } from "react";
import {
  checkFrame,
  framing,
  IssueDebouncer,
  ISSUE_EN,
  issueText,
  needsLegs,
  personVisible,
  RepCounter,
  type IssueId,
  type Landmarks,
} from "@/lib/formChecks";
import type { Lang } from "@/lib/lang";
import { loadPoseLandmarker, openCamera, PoseError, type PoseLandmarker } from "@/lib/pose";

type Status = "loading" | "running" | "unavailable";
type Light = "unknown" | "ok" | "dark";
type Body = "none" | "upper" | "full";

const CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

/**
 * Optional camera form check, and honest about what it can do.
 *
 * Everything happens in the browser: MediaPipe finds the joints, the checks in
 * lib/formChecks.ts judge them, and the skeleton is drawn on a canvas over the
 * video. No server call, no API cost, no key.
 *
 * What it needs, and says so on screen instead of failing quietly:
 *  - a propped-up phone, 2 to 3 metres back, so the whole body is in frame for
 *    leg exercises,
 *  - enough light for the pose model to hold a lock,
 *  - one person in frame.
 *
 * When any of those is missing it stops counting and says which one, rather than
 * quietly logging the wrong number. The voice coach keeps working regardless.
 */
export default function CameraMode({
  pattern,
  targetReps,
  lang,
  onReps,
  onCorrection,
  onUnavailable,
  onVoiceOnly,
}: {
  pattern: string;
  targetReps: number;
  lang: Lang;
  onReps: (count: number) => void;
  onCorrection: (line: { en: string; ta: string }) => void;
  onUnavailable: (reason: string) => void;
  onVoiceOnly: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const counterRef = useRef(new RepCounter());
  const debouncerRef = useRef(new IssueDebouncer());
  const [status, setStatus] = useState<Status>("loading");
  const [failure, setFailure] = useState<string | null>(null);
  const [stage, setStage] = useState("Starting the camera…");
  const [attempt, setAttempt] = useState(0);
  const [reps, setReps] = useState(0);
  const [cue, setCue] = useState<string | null>(null);
  const [body, setBody] = useState<Body>("none");
  const [light, setLight] = useState<Light>("unknown");
  const lastSeenRef = useRef(0);
  const lightAtRef = useRef(0);

  const legs = needsLegs(pattern);

  useEffect(() => {
    let cancelled = false;
    counterRef.current.reset();
    debouncerRef.current = new IssueDebouncer();

    async function boot() {
      try {
        // Camera first (that is the permission prompt), then the model, so a
        // failure can name the stage it died in.
        setStage("Asking for the camera…");
        const stream = await openCamera();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        setStage("Loading the pose model…");
        const landmarker = await loadPoseLandmarker();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        landmarkerRef.current = landmarker;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setStatus("running");
        loop();
      } catch (err) {
        if (cancelled) return;
        const reason =
          err instanceof PoseError
            ? err.message
            : err instanceof Error && err.message
              ? err.message
              : "the camera could not start";
        setFailure(reason);
        setStatus("unavailable");
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        onUnavailable(reason);
      }
    }

    function draw(lm: Landmarks | null, good: boolean) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) return;
      const w = canvas.width;
      const h = canvas.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      if (!lm) return;
      ctx.lineWidth = 3;
      ctx.strokeStyle = good ? "rgba(255,186,0,0.9)" : "rgba(255,255,255,0.35)";
      ctx.fillStyle = good ? "rgba(255,137,129,0.95)" : "rgba(255,255,255,0.5)";
      for (const [a, b] of CONNECTIONS) {
        const pa = lm[a];
        const pb = lm[b];
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo((1 - pa.x) * w, pa.y * h);
        ctx.lineTo((1 - pb.x) * w, pb.y * h);
        ctx.stroke();
      }
      for (const p of lm) {
        if (!p) continue;
        ctx.beginPath();
        ctx.arc((1 - p.x) * w, p.y * h, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /** Average brightness of the video, so "too dark" is a measurement. */
    function measureLight(video: HTMLVideoElement) {
      const c = document.createElement("canvas");
      c.width = 32;
      c.height = 24;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      try {
        ctx.drawImage(video, 0, 0, 32, 24);
        const data = ctx.getImageData(0, 0, 32, 24).data;
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) {
          sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        }
        const avg = sum / (data.length / 4);
        setLight(avg < 42 ? "dark" : "ok");
      } catch {
        /* a tainted canvas would throw; leave the last reading */
      }
    }

    function loop() {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !landmarker) return;

      const tick = () => {
        if (cancelled) return;
        const now = performance.now();
        let lm: Landmarks | null = null;
        try {
          const res = landmarker.detectForVideo(video, now);
          lm = (res.landmarks?.[0] as Landmarks | undefined) ?? null;
        } catch {
          lm = null;
        }

        const seen = lm ? framing(lm) : { body: "none" as Body, confidence: 0 };
        const visible = lm !== null && personVisible(lm);
        draw(visible ? lm : null, seen.body === "full" || !legs);

        if (now - lightAtRef.current > 700 && video.videoWidth > 0) {
          lightAtRef.current = now;
          measureLight(video);
        }

        if (visible && lm) {
          lastSeenRef.current = now;
          if (seen.body !== body) setBody(seen.body);
          const { issues, confidence, inRep, kneeAngle } = checkFrame(lm, pattern);
          if (confidence > 0.55) {
            const before = counterRef.current.count;
            const count = counterRef.current.update(inRep, now, kneeAngle);
            if (count > before && counterRef.current.lastRepShallow) issues.push("shallow");
            setReps((prev) => {
              if (count !== prev) onReps(count);
              return count;
            });
            const issue: IssueId | null = debouncerRef.current.update(issues, now);
            if (issue) {
              const text = issueText(issue, lang);
              if (text) {
                setCue(ISSUE_EN[issue]);
                onCorrection({ en: ISSUE_EN[issue], ta: text });
              }
            }
          }
        }
        if (now - lastSeenRef.current > 2500 && body !== "none") setBody("none");
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    }

    void boot();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      try {
        landmarkerRef.current?.close?.();
      } catch {
        /* already closed */
      }
      landmarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pattern, lang, attempt]);

  if (status === "unavailable") {
    return (
      <div className="camera-fallback">
        <strong>Camera form check is off.</strong>
        <span className="camera-reason">{failure}</span>
        <span className="camera-hint-line">
          Nothing is being counted from the camera. The voice coach is still listening.
        </span>
        <div className="camera-fallback-actions">
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              setFailure(null);
              setStatus("loading");
              setStage("Starting the camera…");
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
          <button type="button" className="btn btn-quiet btn-small" onClick={onVoiceOnly}>
            Voice only
          </button>
        </div>
      </div>
    );
  }

  const fullBody = body === "full";
  const wantsBody = legs && !fullBody;
  const counting = status === "running" && body !== "none" && light !== "dark" && !wantsBody;

  const guidance =
    status !== "running"
      ? stage
      : light === "dark"
        ? "Too dark to see you. Move into better light."
        : body === "none"
          ? "Step into frame. I cannot see you yet."
          : wantsBody
            ? "Step back until your feet are in frame."
            : cue ?? "Watching your form.";

  return (
    <div className="camera">
      <div className="camera-frame">
        <video ref={videoRef} playsInline muted className="camera-video" />
        <canvas ref={canvasRef} width={320} height={240} className="camera-canvas" />
        <div className={`camera-badge${counting ? " counting" : ""}`}>
          {status === "loading" ? "Starting camera…" : counting ? `${reps} / ${targetReps} reps` : "Not counting"}
        </div>
        {status === "loading" && <div className="camera-loading">{stage}</div>}
        {status === "running" && !counting && <div className="camera-hold">Paused</div>}
      </div>

      <div className="camera-checks">
        <span className={`camera-check${body !== "none" ? " ok" : ""}`}>
          {body === "none" ? "No one in frame" : fullBody ? "Whole body" : "Upper body only"}
        </span>
        <span className={`camera-check${light === "ok" ? " ok" : light === "dark" ? " bad" : ""}`}>
          {light === "dark" ? "Too dark" : light === "ok" ? "Light OK" : "Checking light"}
        </span>
        <span className="camera-check">Prop the phone up</span>
      </div>

      <div className="camera-foot">
        <span className="camera-hint">{guidance}</span>
      </div>
    </div>
  );
}
