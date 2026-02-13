import { ImageResponse } from "next/og";

export const alt = "Platto — Turn old diet plans into fresh weekly meals";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BAR_WIDTHS = [0.7, 0.45, 0.85, 0.55, 0.4, 0.75, 0.6, 0.5, 0.8, 0.35];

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
        {BAR_WIDTHS.map((w, i) => (
          <div
            key={i}
            style={{
              height: 12,
              width: `${w * 100}%`,
              background:
                i % 3 === 0
                  ? "rgba(255,255,255,0.9)"
                  : i % 3 === 1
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
