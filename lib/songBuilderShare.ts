function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export async function encodeSongShareToken(payload: string) {
  const plain = new TextEncoder().encode(payload);
  if (typeof CompressionStream !== "undefined") {
    try {
      const compressed = new Uint8Array(await new Response(new Blob([plain.buffer as ArrayBuffer]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
      if (compressed.length + 8 < plain.length) return `z.${bytesToBase64Url(compressed)}`;
    } catch { /* Keep the portable URL usable when the browser has no compression support. */ }
  }
  return bytesToBase64Url(plain);
}

export async function decodeSongShareToken(token: string) {
  const compressed = token.startsWith("z.");
  const bytes = base64UrlToBytes(compressed ? token.slice(2) : token);
  if (!compressed) return new TextDecoder().decode(bytes);
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress the shared score link. Open it in a current browser or ask for a portable composition file.");
  const decoded = await new Response(new Blob([bytes.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
  return new TextDecoder().decode(decoded);
}
