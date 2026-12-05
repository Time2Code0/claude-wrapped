import { ImageResponse } from "next/og";

import { DotText } from "@/components/pixel/dot-text";
import { Byte } from "@/components/pixel/sprite";
import { config } from "@/config/site";
import { GLYPH_H, textWidth } from "@/lib/pixel/font";
import { PALETTE } from "@/lib/pixel/sprites";

export const alt = `${config.name}: Byte, a little clay pixel box, under the word Wrapped and Claude Code ${config.year}`;
export const contentType = "image/png";
export const size = { height: 630, width: 1200 };

const NIGHT = "#191817";
const GROUND_Y = 540;
const DOT_STEP = 20;
const TITLE = "Wrapped";
const TITLE_PX = 20;
const KICKER = `Claude Code ${config.year}`;
const KICKER_PX = 7;

/** The share card for every page: the landing's pixel title with Byte walking below. */
export default function Image() {
  const dots = Array.from(
    { length: size.width / DOT_STEP },
    (_, i) => i * DOT_STEP + DOT_STEP / 2
  );
  return new ImageResponse(
    <div
      style={{
        alignItems: "center",
        background: NIGHT,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        paddingTop: 96,
        position: "relative",
        width: "100%",
      }}
    >
      <DotText
        height={TITLE_PX * GLYPH_H}
        style={{ color: PALETTE.paper }}
        text={TITLE}
        width={TITLE_PX * textWidth(TITLE)}
      />
      <DotText
        height={KICKER_PX * GLYPH_H}
        style={{ color: PALETTE.clay, marginTop: 48 }}
        text={KICKER}
        width={KICKER_PX * textWidth(KICKER)}
      />
      <Byte
        height={96}
        style={{
          left: 220,
          position: "absolute",
          top: GROUND_Y - 88,
        }}
        width={128}
      />
      <svg
        aria-hidden="true"
        height={8}
        style={{ left: 0, position: "absolute", top: GROUND_Y + 4 }}
        viewBox={`0 0 ${size.width} 8`}
        width={size.width}
      >
        {dots.map((x) => (
          <circle cx={x} cy={4} fill={PALETTE.bug} key={x} r={3.5} />
        ))}
      </svg>
    </div>,
    size
  );
}
