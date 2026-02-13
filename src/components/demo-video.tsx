"use client";

import { useRef, useState } from "react";

export function DemoVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(false);

  return (
    <video
      ref={ref}
      src="/demo.mp4"
      controls
      muted
      playsInline
      className={`w-full border border-border ${loaded ? "" : "hidden"}`}
      onLoadedData={() => setLoaded(true)}
    />
  );
}
