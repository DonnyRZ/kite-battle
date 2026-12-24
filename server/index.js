import { createServer } from "node:http";
import { join, resolve, sep, extname } from "node:path";
import { realpath, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { OAuth2Client } from "google-auth-library";
import { openStore } from "./store.js";
import { attachArena } from "./arena.js";

const root = resolve(import.meta.dirname, "..");
const web = join(root, "web"),
  shared = join(root, "shared");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".avif": "image/avif",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".wasm": "application/wasm",
};
const policy = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "connect-src 'self' https://accounts.google.com/gsi/ wss://kite-battle.my.id ws://localhost:* ws://127.0.0.1:*",
  "frame-src https://accounts.google.com/gsi/",
].join("; ");

function allowedOrigin(req) {
  const origin = req.headers.origin;
  return (
    !origin ||
    origin === "https://kite-battle.my.id" ||
    origin === "https://www.kite-battle.my.id" ||
    origin === "https://localhost" ||
    origin === "http://" + req.headers.host ||
    origin === "https://" + req.headers.host
  );
}
function json(res, status, obj) {
  const data = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(data),
  });
  res.end(data);
}
class Failure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
async function parse(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
    throw new Failure(415, "Gunakan data JSON.");
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    if ((size += chunk.length) > 65536)
      throw new Failure(413, "Data terlalu besar.");
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (value && typeof value === "object" && !Array.isArray(value))
      return value;
  } catch {}
  throw new Failure(400, "Data tidak valid.");
}
async function serveFile(req, res, path) {
  const common = path.startsWith("/shared/");
  const base = common ? shared : web;
  const file = path === "/" ? "index.html" : path.slice(common ? 8 : 1);
  const type = mime[extname(file).toLowerCase()];
  if (
    !type ||
    file.split("/").some((part) => !part || part.startsWith(".")) ||
    /[\\:\x00-\x1f]/.test(file)
  )
    throw new Failure(404, "Berkas tidak tersedia.");
  let source, info;
  try {
    source = await realpath(join(base, file));
    if (!source.startsWith(base + sep)) throw Error();
    info = await stat(source);
    if (!info.isFile()) throw Error();
  } catch {
    throw new Failure(404, "Berkas tidak tersedia.");
  }
  const tag = 'W/"' + info.size + "-" + Math.trunc(info.mtimeMs) + '"';
  res.setHeader("ETag", tag);
  res.setHeader("Cache-Control", "no-cache");
  if (req.headers["if-none-match"] === tag) {
    res.writeHead(304);
    return res.end();
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": info.size });
  if (req.method === "HEAD") return res.end();
  const stream = createReadStream(source);
  res.on("close", () => stream.destroy());
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}

export function createService({
  directory = process.env.DATA_DIR || join(tmpdir(), "kite-battle"),
  clientId = process.env.GOOGLE_CLIENT_ID || "",
  revision = process.env.REVISION || "development",
  now = Date.now,
} = {}) {
  const store = openStore(directory);
  const google = new OAuth2Client(clientId);
  const attempts = new Map();
  const cleaner = setInterval(() => attempts.clear(), 60000);
  async function handle(req, res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader("Content-Security-Policy", policy);
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Cache-Control", "no-store");
    const method = req.method;
    let path;
    try {
      path = decodeURIComponent(req.url.split("?")[0]);
    } catch {
      throw new Failure(400, "Alamat tidak valid.");
    }
    if (path === "/.well-known/assetlinks.json" && method === "GET") {
      // Add the Play App Signing distribution certificate here after enrollment.
      return json(res, 200, [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: "id.my.kitebattle.game",
            sha256_cert_fingerprints: [
              "71:74:55:F4:69:29:FD:5E:AF:7F:2B:BC:4D:E1:6A:27:0E:9A:CC:D7:27:4E:A3:DB:38:A9:D1:EF:FC:2F:CB:6C",
            ],
          },
        },
      ]);
    }
    if (path === "/healthz" && ["GET", "HEAD"].includes(method)) {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end(revision + "\n");
    }
    if (!path.startsWith("/api/")) {
      if (!["GET", "HEAD"].includes(method))
        throw new Failure(405, "Metode tidak tersedia.");
      return serveFile(req, res, path);
    }
    if (!allowedOrigin(req))
      throw new Failure(403, "Asal permintaan tidak diizinkan.");
    if (req.headers.origin) {
      res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
      res.setHeader("Vary", "Origin");
    }
    if (method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Max-Age": "600",
      });
      return res.end();
    }
    if (method === "GET" && path === "/api/config")
      return json(res, 200, { clientId });
    if (method === "GET" && path === "/api/ranking")
      return json(res, 200, { players: store.ranking() });
    if (method === "POST" && path === "/api/login") {
      if (!clientId)
        throw new Failure(503, "Login Google belum dikonfigurasi.");
      const ip = req.socket.remoteAddress;
      // Front proxy may share this address across many players.
      const count = (attempts.get(ip) || 0) + 1;
      attempts.set(ip, count);
      if (count > 300)
        throw new Failure(429, "Terlalu banyak percobaan. Coba lagi sebentar.");
      const { idToken } = await parse(req);
      if (typeof idToken !== "string" || idToken.length > 8192)
        throw new Failure(400, "Token tidak valid.");
      let subject;
      try {
        const ticket = await google.verifyIdToken({
          idToken,
          audience: clientId,
        });
        const claim = ticket.getPayload();
        if (
          claim?.aud !== clientId ||
          !claim?.sub ||
          typeof claim.sub !== "string"
        )
          throw Error();
        subject = claim.sub;
      } catch {
        throw new Failure(401, "Login Google tidak dapat diverifikasi.");
      }
      return json(res, 200, store.signIn(subject));
    }
    const body = method === "POST" ? await parse(req) : {};
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
      req.headers.authorization || "",
    )?.[1];
    const session = store.session(token);
    if (!session) throw new Failure(401, "Sesi berakhir. Masuk lagi.");
    const id = session.player;
    if (method === "GET" && path === "/api/me")
      return json(res, 200, {
        profile: store.profile(id),
        expiresAt: session.expires,
      });
    if (method === "POST" && path === "/api/logout") {
      store.logout(token);
      arena.disconnect(id);
      return json(res, 200, { ok: true });
    }
    if (method === "POST" && path === "/api/sync") {
      if (body.playerId !== undefined && body.playerId !== id)
        throw new Failure(409, "Sesi pemain berubah. Masuk lagi.");
      if (arena.busy(id))
        throw new Failure(409, "Selesaikan pertandingan atau antrean dulu.");
      if (!Array.isArray(body.events) || body.events.length > 100)
        throw new Failure(400, "Batch maksimum 100 aksi.");
      return json(res, 200, store.sync(id, body.events));
    }
    throw new Failure(404, "Alamat tidak tersedia.");
  }
  const server = createServer(
    { headersTimeout: 10000, requestTimeout: 15000 },
    (req, res) => {
      handle(req, res).catch((err) => {
        if (res.headersSent) return res.destroy();
        if (!(err instanceof Failure))
          console.error("Request failed", err.code || err.name);
        json(res, err instanceof Failure ? err.status : 500, {
          message: err instanceof Failure ? err.message : "Layanan belum siap.",
        });
      });
    },
  );
  const arena = attachArena(server, store, allowedOrigin, { now });
  let closing;
  function close() {
    if (!closing)
      closing = new Promise((resolve) => {
        clearInterval(cleaner);
        arena.close();
        server.close(() => {
          store.close();
          resolve();
        });
        server.closeAllConnections();
      });
    return closing;
  }
  return { server, store, close };
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const app = createService();
  const port = Number(process.env.PORT || 8080);
  app.server.listen(port, process.env.HOST || "0.0.0.0", () =>
    console.log("Kite Battle listening on port", port),
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => app.close());
}
