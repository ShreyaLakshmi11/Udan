"use client";

import { useEffect, useRef, useState } from "react";
import {
  checkFrame,
  IssueDebouncer,
  ISSUE_EN,
  ISSUE_TEXT,
  issueText,
  RepCounter,
  personVisible,
  type IssueId,
  type Landmarks,
} from "@/lib/formChecks";
import type { Lang } from "@/lib/lang";
import { loadPoseLandmarker, openCamera, PoseError, type PoseLandmarker } from "@/lib/pose";

type Status = "loading" | "running" | "unavailable";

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
 * Optional camera form check.
 *
 * Everything happens in the browser: MediaPipe finds the joints, the checks in
 * lib/formChecks.ts judge them, and the skeleton is drawn on a canvas over the
 * video. No server call, no API cost, no key. If the camera is refused or the
 * model will not load, it reports that once and the voice session carries on.
 */
export default function CameraMode({
  pattern,
  targetReps,
  lang,
  onReps,
  onCorrection,
  onUnavailable,
}: {
  pattern: string;
  targetReps: number;
  lang: Lang;
  onReps: (count: number) => void;
  onCorrection: (line: { en: string; ta: string }) => void;
  onUnavailable: (reason: string) => void;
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
  const [personSeen, setPersonSeen] = useState(false);
  const lastSeenRef = useRef(0);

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

    function draw(lm: Landmarks | null) {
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
      ctx.strokeStyle = "rgba(255,176,32,0.9)";
      ctx.fillStyle = "rgba(61,220,151,0.95)";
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

        draw(lm && personVisible(lm) ? lm : null);

        if (lm && personVisible(lm)) {
          lastSeenRef.current = now;
          setPersonSeen(true);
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
        if (now - lastSeenRef.current > 2500) setPersonSeen(false);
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
        <span className="camera-hint-line">The voice coach keeps working without it.</span>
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
          Try the camera again
        </button>
      </div>
    );
  }

  return (
    <div className="camera">
      <div className="camera-frame">
        <video ref={videoRef} playsInline muted className="camera-video" />
        <canvas ref={canvasRef} width={320} height={240} className="camera-canvas" />
        <div className="camera-badge">
          {status === "loading" ? "Starting camera…" : `${reps} / ${targetReps} reps`}
        </div>
        {status === "loading" && <div className="camera-loading">{stage}</div>}
      </div>
      <div className="camera-foot">
        <span className="camera-hint">
          {cue ??
            (status !== "running"
              ? "Starting camera…"
              : personSeen
                ? "Form looks fine."
                : "Stand in frame, whole body visible.")}
        </span>
      </div>
    </div>
  );
}
