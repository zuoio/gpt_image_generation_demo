/**
 * 页面构建脚本（TypeScript）
 *
 * 生成 public/index.html（包含样式 + 表单 + 页面结构），
 * 前端逻辑在 public/app.js（由 esbuild 从 src/frontend/main.ts 打包生成）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "..", "public");
const outFile = path.join(publicDir, "index.html");

const css = `
:root{--bg:#0f1115;--card:#1a1d24;--card2:#22262f;--line:#2c313b;--fg:#e6e9ef;--muted:#9aa3b2;--accent:#4f8cff;--ok:#2ecc71;--err:#ff5c5c}
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,'PingFang SC','Microsoft YaHei',Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--fg);min-height:100vh;line-height:1.5}
.wrap{max-width:1000px;margin:0 auto;padding:24px}
h1{font-size:22px;margin:0 0 4px}
.sub{color:var(--muted);font-size:13px;margin-bottom:20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:20px}
.card h2{font-size:16px;margin:0 0 14px;padding-bottom:10px;border-bottom:1px solid var(--line)}
label{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}
input[type=text],input[type=password],input[type=number],textarea,select{width:100%;background:var(--card2);border:1px solid var(--line);color:var(--fg);border-radius:8px;padding:9px 11px;font-size:13px;outline:none}
input:focus,textarea:focus,select:focus{border-color:var(--accent)}
textarea{resize:vertical;min-height:72px;font-family:inherit}
.row{display:flex;gap:12px;flex-wrap:wrap}
.row>div{flex:1;min-width:150px}
.settings{border:1px dashed var(--line);border-radius:10px;padding:14px 16px;background:rgba(255,255,255,.02);margin-bottom:6px}
.settings .hint{font-size:12px;color:var(--muted);margin-top:6px}
button.primary{background:var(--accent);color:#fff;border:none;border-radius:8px;padding:11px 22px;font-size:14px;cursor:pointer;margin-top:14px}
button.primary:hover{filter:brightness(1.1)}
button.primary:disabled{opacity:.55;cursor:not-allowed}
.upload{border:1px dashed var(--line);border-radius:8px;padding:14px;text-align:center;color:var(--muted);font-size:13px}
.upload input[type=file]{width:100%}
.thumbs{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.thumbs img{width:56px;height:56px;object-fit:cover;border-radius:6px;border:1px solid var(--line)}
.status{margin-top:12px;font-size:13px;min-height:20px}
.status.ok{color:var(--ok)} .status.err{color:var(--err)} .status.info{color:var(--muted)}
.images{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:16px;margin-top:12px}
.out-item{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--card2)}
.out-item img{width:100%;display:block}
.out-item .meta{font-size:12px;color:var(--muted);padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px}
.out-item .meta button{background:var(--card);border:1px solid var(--line);color:var(--fg);border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer}
.raw{display:none;margin-top:16px;background:#0a0c10;border:1px solid var(--line);border-radius:8px;padding:12px;font-size:12px;color:#9fe3af;white-space:pre-wrap;word-break:break-all;max-height:280px;overflow:auto}
`;

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>OpenAI 图像生成 / 编辑 测试（Image API）</title>
<style>${css}</style>
</head>
<body>
<div class="wrap">
  <h1>OpenAI 图像生成 / 编辑测试</h1>
  <div class="sub">通过 <b>Image API</b> 调中转站接口（文生图 / 图片编辑）。填好下方的请求地址与 API Key，即可测试。</div>
  <div class="card settings">
    <h2>公共配置</h2>
    <label for="baseUrl">请求地址 Base URL（中转站）</label>
    <input id="baseUrl" type="text" placeholder="例如 https://api.openai.com 或你的中转站地址" />
    <div class="hint">最终请求为：{Base URL}/v1/images/generations 与 {Base URL}/v1/images/edits（无需加 /v1）</div>
    <label for="apiKey">API Key</label>
    <input id="apiKey" type="password" placeholder="sk-..." />
  </div>
  <div class="card">
    <h2>1. 文生图（Generate）</h2>
    <form id="genForm">
      <div class="row">
        <div><label>模型</label><select id="genModel"><option value="gpt-image-2" selected>gpt-image-2</option><option value="gpt-image-1.5">gpt-image-1.5</option><option value="gpt-image-1">gpt-image-1</option><option value="gpt-image-1-mini">gpt-image-1-mini</option><option value="dall-e-3">dall-e-3</option></select></div>
        <div><label>尺寸</label><select id="genSize"><option value="auto" selected>auto</option><option value="1024x1024">1024x1024</option><option value="1536x1024">1536x1024（横）</option><option value="1024x1536">1024x1536（竖）</option><option value="2048x2048">2048x2048</option></select></div>
        <div><label>质量</label><select id="genQuality"><option value="auto" selected>auto</option><option value="low">low</option><option value="medium">medium</option><option value="high">high</option></select></div>
        <div style="max-width:110px"><label>数量 n</label><input id="genN" type="number" value="1" min="1" max="4" /></div>
      </div>
      <label>提示词 Prompt</label>
      <textarea id="genPrompt">A children's book drawing of a veterinarian using a stethoscope to listen to the heartbeat of a baby otter.</textarea>
      <button class="primary" type="submit">生成图片</button>
      <div class="status" id="genStatus"></div>
    </form>
    <div class="images" id="genImages"></div>
  </div>
  <div class="card">
    <h2>2. 图片编辑（Edit）</h2>
    <form id="editForm">
      <div class="row">
        <div><label>模型</label><select id="editModel"><option value="gpt-image-2" selected>gpt-image-2</option><option value="gpt-image-1.5">gpt-image-1.5</option><option value="gpt-image-1">gpt-image-1</option><option value="gpt-image-1-mini">gpt-image-1-mini</option></select></div>
        <div style="max-width:110px"></div>
      </div>
      <label>参考图片（可选多张，字段名 image[]）</label>
      <div class="upload"><input id="editFiles" type="file" accept="image/*" multiple /></div>
      <div class="thumbs" id="editThumbs"></div>
      <label>提示词 Prompt</label>
      <textarea id="editPrompt">Generate a photorealistic image of a gift basket on a white background labeled 'Relax & Unwind' with a ribbon and handwriting-like font, containing all the items in the reference pictures.</textarea>
      <button class="primary" type="submit">开始编辑</button>
      <div class="status" id="editStatus"></div>
    </form>
    <div class="images" id="editImages"></div>
  </div>
  <pre class="raw" id="rawJson"></pre>
</div>
<script src="/app.js"></script>
</body>
</html>
`;

if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(outFile, html, "utf-8");
console.log("[page] 已生成 " + outFile + "（" + html.length + " 字符）");
