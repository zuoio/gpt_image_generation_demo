# generation_demo

OpenAI **图像生成 / 编辑**接口测试页面（只使用 **Image API**，支持中转站）。

由于浏览器无法直接调用图像接口（存在跨域 CORS 限制，且 API Key 不应暴露在前端），本 Demo 采用「**前端页面 + 本地 Node 代理**」的方式：

- 前端页面（TypeScript 编写）收集「请求地址 / API Key / 模型 / 提示词」等信息；
- 前端把请求发到本地服务；本地服务再把这些信息转发给中转站（Image API）；
- 最后把中转站返回的 base64 图片解析展示、支持下载。

## 技术栈

- **TypeScript**：前端页面逻辑、页面构建脚本、服务端脚本全部用 TS 编写。
- **esbuild**：把前端 TS 打包成浏览器可用的 JS。
- **tsx**：直接运行服务端 TypeScript，零额外构建。

## 快速开始

```bash
cd generation_demo

# 1. 安装依赖
npm install

# 2. 构建前端页面（生成 public/index.html 和 public/app.js）
npm run build

# 3. 启动本地服务（默认 http://localhost:4310）
npm start
```

打开浏览器访问 **http://localhost:4310**。

> 如需改端口：`PORT=8080 npm start`

## 使用说明

页面里填写三项即可使用：

1. **请求地址 Base URL**：中转站地址，例如 `https://api.openai.com` 或你使用的代理/中转地址。
   - 页面会自动请求 `{Base URL}/v1/images/generations` 和 `{Base URL}/v1/images/edits`。
   - 填写时不要带上 `/v1`。
2. **API Key**：中转站颁发给你的 Key。
3. 然后分别在「文生图」和「图片编辑」两个卡片中填写模型与提示词并提交即可。

### 文生图（Generate）

对应接口 `POST {Base URL}/v1/images/generations`。

请求示例（JSON）：
```json
{
  "model": "gpt-image-2",
  "prompt": "A children's book drawing of a veterinarian using a stethoscope to listen to the heartbeat of a baby otter.",
  "size": "auto",
  "quality": "auto",
  "n": 1
}
```

### 图片编辑（Edit）

对应接口 `POST {Base URL}/v1/images/edits`（multipart/form-data）。

- 字段：`model`、`prompt`、`image[]`（可多选参考图片，字段名与官方示例一致为 `image[]`）。

## 目录结构

```
generation_demo/
├─ public/            # 构建产物（index.html、app.js），由本地服务托管
├─ src/
│  ├─ frontend/
│  │  └─ main.ts      # 前端页面逻辑（TS）：表单、请求、图片展示/下载
│  ├─ build.ts        # esbuild 打包脚本
│  ├─ page.ts         # 生成 index.html（页面结构 + 样式）
│  └─ server.ts       # 本地 Node 服务：静态页面 + /api/generate + /api/edit 代理
├─ package.json
└─ tsconfig.json
```

## 本地代理接口

- `POST /api/generate`：转发文生图请求（body 为 JSON，含 baseUrl、apiKey、model、prompt 等）。
- `POST /api/edit`：转发图片编辑请求（body 为 multipart/form-data，含 baseUrl、apiKey、model、prompt、image[]）。
