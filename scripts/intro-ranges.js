// Pages can ignore Range on static MP4s. Only the four hashed movie paths
// enter this Worker. The build inserts their exact byte lengths below.
const sizes = /* MOVIE_SIZES */ {};

function byteRange(header, length) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  // Ignore malformed and multi-range headers, serving the complete file.
  if (!match || !(match[1] || match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, length - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(length - 1, Number(match[2])) : length - 1;
  return { start, end };
}

// Keep backpressure and stop reading as soon as the requested bytes are
// sent. In particular a two-byte probe never buffers a whole film in JS.
async function copyRange(body, output, start, end) {
  const reader = body.getReader();
  const writer = output.getWriter();
  try {
    let offset = 0;
    while (offset <= end) {
      const { value, done } = await reader.read();
      if (done) throw new Error("Unexpected end of movie");
      const next = offset + value.byteLength;
      if (next > start) {
        await writer.write(value.subarray(Math.max(0, start - offset), end + 1 - offset));
      }
      offset = next;
    }
    await writer.close();
  } catch (error) {
    await writer.abort(error).catch(() => {});
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export default {
  async fetch(request, env, ctx) {
    const length = sizes[new URL(request.url).pathname];
    if (!length || !["GET", "HEAD"].includes(request.method)) return env.ASSETS.fetch(request);
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 200 || !asset.headers.get("content-type")?.startsWith("video/mp4")) return asset;
    const headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    const condition = request.headers.get("If-Range");
    const valid = !condition || condition === headers.get("ETag") || condition === headers.get("Last-Modified");
    const range = valid && request.method === "GET" && byteRange(request.headers.get("Range") || "", length);
    if (!range) return new Response(asset.body, { headers });
    const { start, end } = range;
    headers.delete("Content-Length");
    if (start > end) {
      ctx.waitUntil(asset.body.cancel());
      headers.set("Content-Range", `bytes */${length}`);
      headers.set("Cache-Control", "no-store");
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${length}`);
    const { readable, writable } = new FixedLengthStream(end - start + 1);
    if (start === 0 && end === length - 1) {
      ctx.waitUntil(asset.body.pipeTo(writable).catch(() => {}));
    } else {
      ctx.waitUntil(copyRange(asset.body, writable, start, end));
    }
    return new Response(readable, { status: 206, headers });
  },
};
