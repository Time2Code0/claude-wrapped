/**
 * Share links carry the whole wrapped in the URL fragment (after the #), which
 * browsers never send to a server. The payload is raw-deflated JSON in
 * base64url, the same format the extractor script prints with Python's zlib.
 */

const PADDING = /[=]+$/;
/** Tolerates a leading "#" and an optional "d=" key in pasted links. */
const FRAGMENT_PREFIX = /^#?(?:d=)?/;

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(PADDING, "");
}

function fromBase64Url(text: string) {
  const padded = text.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream
) {
  const output = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

export async function encodeWrapped(data: unknown) {
  const json = new TextEncoder().encode(JSON.stringify(data));
  return toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

export async function decodeWrapped(fragment: string): Promise<unknown> {
  const clean = fragment.trim().replace(FRAGMENT_PREFIX, "");
  const bytes = await pipe(
    fromBase64Url(clean),
    new DecompressionStream("deflate-raw")
  );
  return JSON.parse(new TextDecoder().decode(bytes));
}
