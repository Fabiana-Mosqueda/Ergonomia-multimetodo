const http = require("http");
const fs = require("fs");
const path = require("path");
const moduloGemini = require("./api/gemini.js");
const handlerGemini = moduloGemini.handlerGemini;

if (typeof handlerGemini !== "function") {
  throw new TypeError("api/gemini.js debe exportar la función nombrada handlerGemini.");
}

const PORT = 8080;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
  ".webmanifest": "application/manifest+json"
};

// Solo se sirven archivos dentro del proyecto y nunca archivos ocultos (.env.local, .git, etc.).
const RAIZ_PROYECTO = path.resolve(__dirname);
function rutaSegura(base, urlPath) {
  let decodificada;
  try { decodificada = decodeURIComponent(urlPath); } catch (_) { return null; }
  const destino = path.resolve(base, "." + path.posix.normalize("/" + decodificada));
  if (destino !== RAIZ_PROYECTO && !destino.startsWith(RAIZ_PROYECTO + path.sep)) return null;
  if (path.relative(RAIZ_PROYECTO, destino).split(path.sep).some(parte => parte.startsWith("."))) return null;
  return destino;
}
function origenLocal(req) {
  const origen = req.headers.origin;
  return !origen || origen === `http://127.0.0.1:${PORT}` || origen === `http://localhost:${PORT}`;
}

// Leer GEMINI_API_KEY de archivo .env local si existe
if (!process.env.GEMINI_API_KEY) {
  for (const envFile of [".env", ".env.local", "../.env", "../../.env"]) {
    if (fs.existsSync(envFile)) {
      const lines = fs.readFileSync(envFile, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(/^\s*GEMINI_API_KEY\s*=\s*(.+)\s*$/);
        if (m) process.env.GEMINI_API_KEY = m[1].replace(/^["']|["']$/g, "").trim();
      }
    }
  }
}

process.env.ALLOWED_ORIGINS = `http://127.0.0.1:${PORT},http://localhost:${PORT}`;

const server = http.createServer(async (req, res) => {
  const urlPath = req.url.split("?")[0];

  // Endpoint para configurar clave desde la web si no estaba en .env
  if (urlPath === "/api/config-key" && req.method === "POST") {
    // Evita que otra página abierta en el navegador reemplace la clave (CSRF).
    if (!origenLocal(req)) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "Origen no permitido" }));
      return;
    }
    let body = "";
    req.on("data", c => body += c);
    req.on("end", () => {
      try {
        const { key } = JSON.parse(body);
        if (key && key.trim()) {
          process.env.GEMINI_API_KEY = key.trim();
          fs.writeFileSync(".env.local", `GEMINI_API_KEY=${key.trim()}\n`, "utf8");
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true }));
        } else {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Clave vacía" }));
        }
      } catch (e) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  // Endpoint real de Gemini en el MISMO servidor (sin puerto 8002 separado)
  if (urlPath === "/api/gemini") {
    let rawBody = "";
    req.on("data", chunk => { rawBody += chunk; });
    req.on("end", async () => {
      req.body = rawBody;
      req.headers.origin = req.headers.origin || `http://127.0.0.1:${PORT}`;
      const fakeRes = {
        statusCode: 200,
        headers: {},
        setHeader(k, v) { this.headers[k] = v; },
        status(code) { this.statusCode = code; return this; },
        json(obj) {
          res.writeHead(this.statusCode, { ...this.headers, "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify(obj));
        },
        send(data) {
          res.writeHead(this.statusCode, this.headers);
          res.end(data);
        },
        end() {
          res.writeHead(this.statusCode, this.headers);
          res.end();
        }
      };
      try {
        await handlerGemini(req, fakeRes);
      } catch (error) {
        console.error("[servidor-unico] Error al atender /api/gemini:", error?.message || error);
        if (!res.headersSent) {
          res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ error: { message: "Error interno del endpoint Gemini." } }));
        }
      }
    });
    return;
  }

  // Servir archivos de app/ o raíz
  let filePath = rutaSegura(path.join(RAIZ_PROYECTO, "app"), urlPath === "/" ? "/index.html" : urlPath);
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = rutaSegura(RAIZ_PROYECTO, urlPath);
  }
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end("No encontrado: " + urlPath);
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("==================================================");
  console.log(" ERGONOMIA MULTIMETODO FUNCIONANDO EN:");
  console.log(` http://127.0.0.1:${PORT}`);
  console.log(" Clave Gemini cargada:", process.env.GEMINI_API_KEY ? "SI (Lista para usar)" : "NO (Podras pegarla una sola vez y quedara guardada)");
  console.log("==================================================");
});

