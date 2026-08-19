import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const STATIC_DIR = path.join(ROOT, "public");
const INDEX_HTML = path.join(STATIC_DIR, "index.html");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

/** 提供 public/ 目录下的静态文件 */
function serveStatic(urlPath: string, res: http.ServerResponse) {
  let filePath = path.normalize(path.join(STATIC_DIR, urlPath));
  // 防止路径穿越
  if (!filePath.startsWith(STATIC_DIR)) {
    sendJson(res, 403, { ok: false, error: "Forbidden" });
    return;
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    sendJson(res, 404, { ok: false, error: "Not Found" });
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
}

const PORT = Number(process.env.PORT ?? 4310);

/** 简单响应 JSON */
function sendJson(res: http.ServerResponse, status: number, obj: unknown) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

async function readBodyJson(req: http.IncomingMessage): Promise<Record<string, any>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString("utf-8");
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * 文生图：POST /api/generate
 * 请求体 JSON:
 *   baseUrl, apiKey, model, prompt, size?, quality?, n?
 * 服务端把 [baseUrl]/v1/images/generations 的原始 JSON 返回给前端
 */
async function handleGenerate(req: http.IncomingMessage, res: http.ServerResponse) {
  const body = await readBodyJson(req);
  const baseUrl = (body.baseUrl || "").trim().replace(/\/$/, "");
  const apiKey = (body.apiKey || "").trim();

  const messages: string[] = [];
  if (!baseUrl) messages.push("请填写请求地址（baseUrl）");
  if (!apiKey) messages.push("请填写 API Key");
  if (!body.prompt) messages.push("请填写提示词（prompt）");
  if (messages.length) {
    sendJson(res, 400, { ok: false, error: messages.join("；") });
    return;
  }

  const upstream = `${baseUrl}/v1/images/generations`;
  const payload: Record<string, unknown> = {
    model: body.model || "gpt-image-2",
    prompt: body.prompt,
  };
  if (body.size) payload.size = body.size;
  if (body.quality) payload.quality = body.quality;
  if (body.n != null) payload.n = Number(body.n);

  try {
    const upstreamRes = await fetch(upstream, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const text = await upstreamRes.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }

    if (!upstreamRes.ok) {
      sendJson(res, upstreamRes.status, { ok: false, error: parsed });
      return;
    }
    sendJson(res, 200, { ok: true, data: parsed });
  } catch (err: any) {
    sendJson(res, 502, { ok: false, error: `请求上游接口失败: ${err?.message ?? err}` });
  }
}

/**
 * 图片编辑：POST /api/edit
 * multipart/form-data 字段:
 *   baseUrl, apiKey, model, prompt, image[] (多个文件)
 * 服务端把 [baseUrl]/v1/images/edits 的原始 JSON 返回给前端
 */
async function handleEdit(req: http.IncomingMessage, res: http.ServerResponse) {
  // 读取原始 multipart 请求体
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const bodyBuffer = Buffer.concat(chunks);

  // 用 Request 对象解析 form-data（Node 原生支持）
  const boundary = (req.headers["content-type"] || "").includes("boundary");
  if (!boundary) {
    sendJson(res, 400, { ok: false, error: "请求不是合法的 multipart/form-data" });
    return;
  }
  const request = new Request("http://generation-demo.local", {
    method: "POST",
    headers: { "content-type": req.headers["content-type"] ?? "" },
    body: bodyBuffer as unknown as BodyInit,
  });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    sendJson(res, 400, { ok: false, error: "请求不是合法的 multipart/form-data" });
    return;
  }

  const getStr = (name: string): string => {
    const v = form.get(name);
    return typeof v === "string" ? v.trim() : "";
  };

  const baseUrl = getStr("baseUrl").replace(/\/$/, "");
  const apiKey = getStr("apiKey");
  const model = getStr("model") || "gpt-image-2";
  const prompt = getStr("prompt");

  if (!baseUrl || !apiKey || !prompt) {
    sendJson(res, 400, { ok: false, error: "请填写完整的 baseUrl、API Key 和提示词" });
    return;
  }

  // 收集上传的图片文件（字段名 image[]
  const entries = form.getAll("image[]");
  const files: File[] = entries.filter((v): v is File => v instanceof File);
  if (files.length === 0) {
    sendJson(res, 400, { ok: false, error: "请至少上传一张参考图片" });
    return;
  }

  // 重建转发给上游的 multipart 请求
  const outForm = new FormData();
  outForm.append("model", model);
  outForm.append("prompt", prompt);
  files.forEach((f: File) => {
    outForm.append("image[]", f, f.name);
  });

  const upstream = `${baseUrl}/v1/images/edits`;
  try {
    const upstreamRes = await fetch(upstream, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: outForm,
    });

    const text = await upstreamRes.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }

    if (!upstreamRes.ok) {
      sendJson(res, upstreamRes.status, { ok: false, error: parsed });
      return;
    }
    sendJson(res, 200, { ok: true, data: parsed });
  } catch (err: any) {
    sendJson(res, 502, { ok: false, error: `请求上游接口失败: ${err?.message ?? err}` });
  }
}

const server = http.createServer(async (req, res) => {
  let url = (req.url || "/").split("?")[0];

  if (req.method === "POST" && url === "/api/generate") {
    return await handleGenerate(req, res);
  }
  if (req.method === "POST" && url === "/api/edit") {
    return await handleEdit(req, res);
  }

  // 静态页面与静态资源
  if (req.method === "GET") {
    if (url === "/" ) url = "/index.html";
    serveStatic(url, res);
    return;
  }

  sendJson(res, 404, { ok: false, error: "Not Found" });
});

server.listen(PORT, () => {
  console.log(`\n图像生成测试页面已启动: http://localhost:${PORT}\n`);
  console.log(`  文生图: POST http://localhost:${PORT}/api/generate`);
  console.log(`  图片编辑: POST http://localhost:${PORT}/api/edit\n`);
});
