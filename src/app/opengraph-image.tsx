import { ImageResponse } from "next/og";

export const alt = "Platto — Turn old diet plans into fresh weekly meals";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BAR_SEGMENTS = [
  { id: "a", w: 0.7, tone: 0 },
  { id: "b", w: 0.45, tone: 1 },
  { id: "c", w: 0.85, tone: 2 },
  { id: "d", w: 0.55, tone: 0 },
  { id: "e", w: 0.4, tone: 1 },
  { id: "f", w: 0.75, tone: 2 },
  { id: "g", w: 0.6, tone: 0 },
  { id: "h", w: 0.5, tone: 1 },
  { id: "i", w: 0.8, tone: 2 },
  { id: "j", w: 0.35, tone: 0 },
] as const;

export default function OGImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: "#0a0a0a",
        fontFamily: "monospace",
        overflow: "hidden",
      }}
    >
      {/* Left — editorial text */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "66%",
          padding: "72px 64px",
        }}
      >
        {/* Logo */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          {/* Lime dot */}
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              background: "#7a9a1e",
            }}
          />
          <span
            style={{
              fontSize: 20,
              fontWeight: 700,
              color: "#fff",
              letterSpacing: "-0.03em",
            }}
          >
            platto
          </span>
        </div>

        {/* Headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          <div
            style={{
              fontSize: 54,
              fontWeight: 700,
              color: "#fff",
              lineHeight: 1.15,
              letterSpacing: "-0.04em",
              maxWidth: 680,
            }}
          >
            I stopped seeing my nutritionist.
          </div>
          <div
            style={{
              fontSize: 54,
              fontWeight: 700,
              color: "#7a9a1e",
              lineHeight: 1.15,
              letterSpacing: "-0.04em",
            }}
          >
            I didn't stop eating well.
          </div>
        </div>

        {/* Subtext */}
        <div
          style={{
            fontSize: 16,
            color: "rgba(255,255,255,0.55)",
            letterSpacing: "0.05em",
            textTransform: "uppercase" as const,
          }}
        >
          Old diet plans → weekly meals + grocery lists
        </div>
      </div>

      {/* Right — abstract plan bars */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          width: "34%",
          background: "#7a9a1e",
          padding: "60px 48px",
          gap: 14,
        }}
      >
        {BAR_SEGMENTS.map((bar) => (
          <div
            key={bar.id}
            style={{
              height: 12,
              width: `${bar.w * 100}%`,
              background:
                bar.tone === 0
                  ? "rgba(255,255,255,0.9)"
                  : bar.tone === 1
                    ? "rgba(255,255,255,0.5)"
                    : "rgba(255,255,255,0.25)",
              borderRadius: 2,
            }}
          />
        ))}
      </div>
    </div>,
    { ...size },
  );
}
