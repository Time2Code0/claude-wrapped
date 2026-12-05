/** Client-side PNG export for the poster studio. Call from event handlers only. */

const GRAIN_SIZE = 160;
let grainUrl: string | null = null;

/** A deterministic pseudo random number in [0, 1), so the grain is the same on every export. */
function noise(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43_758.5453;
  return x - Math.floor(x);
}

/**
 * Paper grain as a PNG data URL. A plain bitmap, unlike an SVG feTurbulence
 * tile, survives the trip through the screenshot library on every browser.
 */
export function grainTexture() {
  if (grainUrl) {
    return grainUrl;
  }
  const canvas = document.createElement("canvas");
  canvas.width = GRAIN_SIZE;
  canvas.height = GRAIN_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }
  const image = ctx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  for (let i = 0; i < image.data.length; i += 4) {
    const light = noise(i) > 0.5;
    const value = light ? 255 : 0;
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = Math.floor(noise(i + 1) * (light ? 30 : 22));
  }
  ctx.putImageData(image, 0, 0);
  grainUrl = canvas.toDataURL("image/png");
  return grainUrl;
}

const CSS_URL = /url\((["']?)([^"')]+)\1\)/g;

function readAsDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function collectFontFaces(rules: CSSRuleList, into: CSSFontFaceRule[]) {
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSFontFaceRule) {
      into.push(rule);
    } else if (rule instanceof CSSGroupingRule) {
      collectFontFaces(rule.cssRules, into);
    }
  }
}

async function buildFontCss() {
  const faces: CSSFontFaceRule[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      collectFontFaces(sheet.cssRules, faces);
    } catch {
      // a cross-origin sheet; next/font serves ours from this origin
    }
  }
  const files = new Map<string, Promise<string>>();
  const inline = (url: string) => {
    let data = files.get(url);
    if (!data) {
      data = fetch(url)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`font ${response.status}: ${url}`);
          }
          return response.blob();
        })
        .then(readAsDataUrl);
      files.set(url, data);
    }
    return data;
  };
  const css = await Promise.all(
    faces.map(async (face) => {
      const base = face.parentStyleSheet?.href ?? window.location.href;
      const urls = [...face.cssText.matchAll(CSS_URL)]
        .map(([match, , url]) => ({ match, url }))
        .filter(({ url }) => !url.startsWith("data:"));
      const data = await Promise.all(
        urls.map(({ url }) => inline(new URL(url, base).href))
      );
      return urls.reduce(
        (text, { match }, i) => text.replace(match, `url("${data[i]}")`),
        face.cssText
      );
    })
  );
  return css.join("\n");
}

let fontCss: Promise<string> | null = null;

/**
 * Every @font-face on the page with its files inlined, built once. Handing
 * this to the screenshot library makes the export independent of per-call
 * font fetches; when one of those failed, Newsreader fell back to its italic
 * face for upright text.
 */
export function embeddedFontCss() {
  if (!fontCss) {
    fontCss = buildFontCss().catch((error: unknown) => {
      fontCss = null;
      throw error;
    });
  }
  return fontCss;
}

/** Renders a mounted, full-size poster node to a PNG blob. */
export async function posterToBlob(
  node: HTMLElement,
  width: number,
  height: number
) {
  const [{ domToBlob }, cssText] = await Promise.all([
    import("modern-screenshot"),
    embeddedFontCss(),
  ]);
  await document.fonts.ready;
  return domToBlob(node, {
    font: { cssText },
    height,
    scale: 1,
    timeout: 30_000,
    type: "image/png",
    width,
  });
}

export type Delivery = "shared" | "downloaded" | "cancelled";

/** Phones get the native share sheet with the file; everything else downloads it. */
export function canShareFile(file: File) {
  return (
    window.matchMedia("(pointer: coarse)").matches &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  );
}

export async function shareFile(file: File, title: string): Promise<Delivery> {
  try {
    await navigator.share({ files: [file], title });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return "cancelled";
    }
    throw error;
  }
}

export function downloadFile(file: File): Delivery {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
