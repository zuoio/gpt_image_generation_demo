// ============ 前端页面逻辑（TypeScript） ============
// 该文件被 esbuild 打包成 public/app.js，由 index.html 加载。
// 页面不会直接调中转站（跨域 / Key 安全），而是调用本地服务，
// 由服务端把 baseUrl + apiKey 转发给中转站。

function st<T extends HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error("找不到元素: " + sel);
  return el;
}

function setStatus(id: string, msg: string, type: "ok" | "err" | "info" = "info") {
  const el = document.getElementById(id);
  if (el) { el.className = "status " + type; el.textContent = msg; }
}

function showRaw(text: string) {
  const box = document.getElementById("rawJson");
  if (box) { box.style.display = "block"; box.textContent = text; }
}

function dataURLFromB64(b64: string, mime: string): string {
  if (b64.startsWith("data:")) return b64;
  return "data:" + mime + ";base64," + b64.replace(/\s+/g, "");
}

function download(data: string, filename: string, isUrl: boolean) {
  const a = document.createElement("a");
  a.href = isUrl ? data : dataURLFromB64(data, "image/webp");
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function clearImages(boxId: string) {
  const box = document.getElementById(boxId);
  if (box) box.innerHTML = "";
}

interface ApiResult {
  data: { b64_json?: string; url?: string; revised_prompt?: string }[];
}

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let json: any = null;
  try { json = await r.json(); } catch { json = null; }
  if (!r.ok) {
    const msg = json?.error?.message ?? json?.error ?? "HTTP " + r.status;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return json;
}

function renderResults(boxId: string, list: { b64_json?: string; url?: string }[], prefix: string) {
  const box = document.getElementById(boxId);
  if (!box) return;
  list.forEach((item, idx) => {
    if (!item.b64_json && !item.url) return;
    const div = document.createElement("div");
    div.className = "out-item";
    const img = document.createElement("img");
    img.src = item.url ?? dataURLFromB64(item.b64_json!, "image/webp");
    const meta = document.createElement("div");
    meta.className = "meta";
    const lbl = document.createElement("span");
    lbl.textContent = (prefix === "gen" ? "图 " : "结果 ") + (idx + 1);
    const dl = document.createElement("button");
    dl.type = "button";
    dl.textContent = "下载";
    dl.onclick = () => download(item.url ?? item.b64_json!, prefix + "_" + idx + ".png", !!item.url);
    meta.appendChild(lbl);
    meta.appendChild(dl);
    div.appendChild(img);
    div.appendChild(meta);
    box.appendChild(div);
  });
}

function commonConfig() {
  return {
    baseUrl: st<HTMLInputElement>("#baseUrl").value.trim(),
    apiKey: st<HTMLInputElement>("#apiKey").value.trim(),
  };
}

// ---------- 文生图 ----------
const genForm = st<HTMLFormElement>("#genForm");
genForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const stId = "genStatus";
  clearImages("genImages");
  setStatus(stId, "正在生成，请稍候（复杂提示词可能需 1-2 分钟）...");
  const btn = genForm.querySelector<HTMLButtonElement>("button[type=submit]")!;
  btn.disabled = true;
  try {
    const body = {
      ...commonConfig(),
      model: st<HTMLSelectElement>("#genModel").value,
      prompt: st<HTMLTextAreaElement>("#genPrompt").value,
      size: st<HTMLSelectElement>("#genSize").value,
      quality: st<HTMLSelectElement>("#genQuality").value,
      n: parseInt(st<HTMLInputElement>("#genN").value, 10) || 1,
    };
    const json = await postJSON<{ ok: boolean; data: ApiResult }>("/api/generate", body);
    showRaw(JSON.stringify(json, null, 2));
    const list = json.data?.data ?? [];
    if (!list.length) { setStatus(stId, "接口返回成功但没有图片数据", "err"); return; }
    renderResults("genImages", list, "gen");
    setStatus(stId, "生成成功，共 " + list.length + " 张", "ok");
  } catch (err: any) {
    setStatus(stId, "生成失败：" + (err?.message ?? err), "err");
  } finally {
    btn.disabled = false;
  }
});

// ---------- 图片编辑 ----------
const editForm = st<HTMLFormElement>("#editForm");
const fileInput = st<HTMLInputElement>("#editFiles");
const thumbs = document.getElementById("editThumbs")!;
fileInput.addEventListener("change", () => {
  thumbs.innerHTML = "";
  Array.from(fileInput.files ?? []).forEach((f) => {
    const img = document.createElement("img");
    img.src = URL.createObjectURL(f);
    thumbs.appendChild(img);
  });
});

editForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const stId = "editStatus";
  const files = fileInput.files ?? [];
  clearImages("editImages");
  if (!files.length) { setStatus(stId, "请先选择至少一张参考图片", "err"); return; }
  setStatus(stId, "正在编辑，请稍候（可能需要 1-2 分钟）...");
  const btn = editForm.querySelector<HTMLButtonElement>("button[type=submit]")!;
  btn.disabled = true;
  try {
    const fd = new FormData();
    fd.append("baseUrl", commonConfig().baseUrl);
    fd.append("apiKey", commonConfig().apiKey);
    fd.append("model", st<HTMLSelectElement>("#editModel").value);
    fd.append("prompt", st<HTMLTextAreaElement>("#editPrompt").value);
    Array.from(files).forEach((f) => fd.append("image[]", f));

    const r = await fetch("/api/edit", { method: "POST", body: fd });
    let json: any = null;
    try { json = await r.json(); } catch { json = null; }
    if (!r.ok) {
      const msg = json?.error?.message ?? json?.error ?? "HTTP " + r.status;
      throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
    }
    showRaw(JSON.stringify(json, null, 2));
    const list: { b64_json?: string; url?: string }[] = json?.data?.data ?? [];
    if (!list.length) { setStatus(stId, "接口返回成功但没有图片数据", "err"); return; }
    renderResults("editImages", list, "edit");
    setStatus(stId, "编辑成功（上传 " + files.length + " 张参考图）", "ok");
  } catch (err: any) {
    setStatus(stId, "编辑失败：" + (err?.message ?? err), "err");
  } finally {
    btn.disabled = false;
  }
});

