import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#7a9a1e",
        fontFamily: "JetBrains Mono",
        fontWeight: 700,
        fontSize: 22,
        color: "#fff",
      }}
    >
      P
    </div>,
    { ...size },
  );
}
