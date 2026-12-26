"use client";

import { useEffect, useRef, useState } from "react";
import { framing, needsLegs, personVisible, type Landmarks } from "@/lib/formChecks";
import { isCounted, RepEngine, type RepEvent } from "@/lib/repEngine";
import { loadPoseLandmarker, openCamera, PoseError, type PoseLandmarker } from "@/lib/pose";

type Status = "loading" | "running" | "unavailable";
type Body = "none" | "upper" | "full";

const CONNECTIONS: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

/**
 * Camera rep counting, on the phone.
 *
 * The frames never leave the device: MediaPipe finds the joints in the browser,
 * lib/repEngine.ts turns the joint angle into reps, partials, tempo and left /
 * right evenness, and the coach says the number out loud. No upload, no server
 * call, no API cost.
 *
 * What it does: counts reps, spots depth, spots rushing, spots one side doing
 * more work than the other. What it does not do: judge safety or injury. The
 * screen says so.
 *
 * Only the five movements in REP_CONFIG are counted. Anything else gets the
 * camera in watch-only mode with a plain note, rather than a wrong number.
 */
export default function CameraMode({
  pattern,
  targetReps,
  onRep,
  onFault,
  onUnavailable,
  onVoiceOnly,
  simulate = false,
}: {
  pattern: string;
  targetReps: number;
  onRep: (count: number) => void;
  onFault: (kind: "partial" | "rushing" | "uneven") => void;
  onUnavailable: (reason: string) => void;
  onVoiceOnly: () => void;
  /** Headless testing: feed a synthetic squat instead of a camera. */
  simulate?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const engineRef = useRef<RepEngine | null>(null);
  const faultAtRef = useRef<Record<string, number>>({});
  const lastSeenRef = useRef(0);

  const [status, setStatus] = useState<Status>(simulate ? "running" : "loading");
  const [failure, setFailure] = useState<string | null>(null);
  const [stage, setStage] = useState("Starting the camera…");
  const [attempt, setAttempt] = useState(0);
  const [reps, setReps] = useState(0);
  const [partials, setPartials] = useState(0);
  const [phase, setPhase] = useState<"up" | "down" | "unknown">("unknown");
  const [angle, setAngle] = useState<number | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const [body, setBody] = useState<Body>(simulate ? "full" : "none");

  const counted = isCounted(pattern);
  const legs = needsLegs(pattern);

  useEffect(() => {
    engineRef.current = counted ? new RepEngine(pattern) : null;
    faultAtRef.current = {};
    setReps(0);
    setPartials(0);
    setFault(null);
  }, [pattern, counted]);

  /** Speak a fault once per set, not once per frame. */
  function raiseFault(kind: "partial" | "rushing" | "uneven") {
    const now = performance.now();
    const last = faultAtRef.current[kind] ?? 0;
    if (now - last < 12_000) return;
    faultAtRef.current[kind] = now;
    setFault(kind === "partial" ? "Half rep. Go deeper." : kind === "rushing" ? "Rushing. Control the way down." : "Keep both sides even.");
    onFault(kind);
  }

  function handleEvents(events: RepEvent[]) {
    for (const e of events) {
      if (e.type === "rep") {
        setReps(e.count);
        onRep(e.count);
      } else if (e.type === "partial") {
        setPartials(e.count);
        raiseFault("partial");
      } else if (e.type === "rushing") {
        raiseFault("rushing");
      } else if (e.type === "uneven") {
        raiseFault("uneven");
      }
    }
  }

  /* ---- simulated feed, for verifying the overlay without a camera ---- */
  useEffect(() => {
    if (!simulate) return;
    let t = 0;
    const seq = [175, 160, 145, 130, 100, 130, 160, 175, 160, 145, 130, 125, 138, 160, 175];
    const id = window.setInterval(() => {
      const engine = engineRef.current;
      if (!engine) return;
      const a = seq[t % seq.length];
      const r = (a * Math.PI) / 180;
      const lm = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, visibility: 1 }));
      lm[23] = { x: 0.5, y: 0.45, visibility: 1 };
      lm[25] = { x: 0.5, y: 0.58, visibility: 1 };
      lm[27] = { x: 0.5 - Math.sin(r) * 0.1, y: 0.58 - Math.cos(r) * 0.1, visibility: 1 };
      lm[24] = { x: 0.55, y: 0.45, visibility: 1 };
      lm[26] = { x: 0.55, y: 0.58, visibility: 1 };
      lm[28] = { x: 0.55 - Math.sin(r) * 0.1, y: 0.58 - Math.cos(r) * 0.1, visibility: 1 };
      const frame = engine.update(lm, t * 260);
      setPhase(frame.phase);
      setAngle(frame.angle);
      handleEvents(frame.events);
      t += 1;
    }, 260);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simulate, pattern]);

  useEffect(() => {
    if (simulate) return;
    let cancelled = false;

    async function boot() {
      try {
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
          err instanceof PoseError ? err.message : err instanceof Error && err.message ? err.message : "the camera could not start";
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
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!lm) return;
      ctx.lineWidth = 3;
      ctx.strokeStyle = good ? "rgba(10,132,255,0.95)" : "rgba(255,255,255,0.4)";
      ctx.fillStyle = good ? "rgba(10,132,255,0.95)" : "rgba(255,255,255,0.5)";
      for (const [a, b] of CONNECTIONS) {
        const pa = lm[a];
        const pb = lm[b];
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo((1 - pa.x) * canvas.width, pa.y * canvas.height);
        ctx.lineTo((1 - pb.x) * canvas.width, pb.y * canvas.height);
        ctx.stroke();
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
          lm = (landmarker.detectForVideo(video, now).landmarks?.[0] as Landmarks | undefined) ?? null;
        } catch {
          lm = null;
        }
        const visible = lm !== null && personVisible(lm);
        draw(visible ? lm : null, visible);
        if (visible && lm) {
          lastSeenRef.current = now;
          const f = framing(lm);
          if (f.body !== body) setBody(f.body);
          const engine = engineRef.current;
          if (engine) {
            const frame = engine.update(lm, now);
            setPhase(frame.phase);
            setAngle(frame.angle);
            handleEvents(frame.events);
          }
        } else if (now - lastSeenRef.current > 2000 && body !== "none") {
          setBody("none");
        }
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
  }, [pattern, attempt, simulate]);

  if (status === "unavailable") {
    return (
      <div className="camera-fallback">
        <strong>Camera is off.</strong>
        <span className="camera-reason">{failure}</span>
        <span className="camera-hint-line">Nothing is being counted. The voice coach is still listening.</span>
        <div className="camera-fallback-actions">
          <button type="button" className="btn btn-ghost btn-small" onClick={() => { setFailure(null); setStatus("loading"); setAttempt((n) => n + 1); }}>
            Try again
          </button>
          <button type="button" className="btn btn-secondary btn-small" onClick={onVoiceOnly}>
            Voice only
          </button>
        </div>
      </div>
    );
  }

  const guidance =
    status !== "running"
      ? stage
      : body === "none"
        ? "Step into frame."
        : legs && body !== "full"
          ? "Step back until your feet are in frame."
          : fault ?? (phase === "down" ? "Good, now drive up." : "Ready for the next rep.");

  return (
    <div className="camera">
      <div className="camera-frame">
        <video ref={videoRef} playsInline muted className="camera-video" />
        <canvas ref={canvasRef} width={320} height={240} className="camera-canvas" />
        {simulate && <div className="camera-sim">Simulated pose</div>}

        <div className="rep-hud">
          <div className="rep-count">{counted ? reps : "—"}</div>
          <div className="rep-meta">
            {counted ? `of ${targetReps}${partials ? ` · ${partials} half` : ""}` : "watch only"}
          </div>
        </div>

        {counted && (
          <div className={`rep-phase ${phase}`}>
            {angle !== null ? `${angle}°` : "—"}
          </div>
        )}

        {status === "loading" && <div className="camera-loading">{stage}</div>}
      </div>

      <div className="camera-foot">
        <span className="camera-hint">{guidance}</span>
      </div>

      <p className="camera-note">
        {counted
          ? "Counts reps and spots depth, tempo and evenness. It is not a safety or injury check."
          : "Watching, but not counting this movement. Counts: press, squat, curl, row, lunge."}
      </p>
    </div>
  );
}
