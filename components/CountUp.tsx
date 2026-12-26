"use client";

import { useEffect, useRef, useState } from "react";

/** Counts a number up once, on the compositor's clock. No library, no layout work. */
export default function CountUp({
  to,
  ms = 900,
  skip = false,
  prefix = "",
}: {
  to: number;
  ms?: number;
  skip?: boolean;
  prefix?: string;
}) {
  const [value, setValue] = useState(skip ? to : 0);
  const started = useRef(false);

  useEffect(() => {
    if (skip) {
      setValue(to);
      return;
    }
    if (started.current) return;
    started.current = true;

    const reduce =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || to <= 0) {
      setValue(to);
      return;
    }

    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(to * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms, skip]);

  return (
    <>
      {prefix}
      {value}
    </>
  );
}
