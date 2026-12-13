# Drama Lighting Translator

Turn a director's intent into a technician-readable lighting handoff.

## What it does

- Reads a script (.docx / .txt / .pdf) or a spoken scene description.
- Asks one question at a time, like a lighting designer.
- Produces a plain-text handoff: script beats, color, intensity, direction, specials, fades.
- Never emits console commands, macros, or code.

## Stack

- Node.js 22, single-file server, no npm dependencies.
- Any OpenAI-compatible chat API (DeepSeek by default).
- Static mobile chat UI.
- Optional: nginx + systemd + Tailscale Funnel for HTTPS.

## Quick start

    export API_KEY=your_key
    export API_BASE_URL=https://api.deepseek.com
    export MODEL=deepseek-chat
    export ACCESS_KEY=your_access_key
    node server.mjs

Open:

    http://127.0.0.1:8788/?k=your_access_key

## Environment

- API_KEY: model API key (server-side only)
- API_BASE_URL: default https://api.deepseek.com
- ACCESS_KEY: shared access code for the web UI
- PORT: default 8788
- MODEL: default deepseek-chat
- MAX_DAILY_REQUESTS: default 600
- MAX_DAILY_TOKENS: default 2000000
- MAX_PER_IP: default 80 per hour

## Deploy

    VPS_HOST=your-vps REMOTE_DIR=/opt/drama-agent ./deploy.sh

The script syncs the app and restarts the systemd service.

## Security

See SECURITY.md. The server binds to 127.0.0.1; expose it through nginx or Tailscale Funnel.

## Limitations

- No fixture-level mapping without a rig/show file.
- Color values are starting points; verify on the actual rig.
- PDF extraction requires pdftotext.

---

# 灯光翻译官

把导演的想法，翻译成技术能执行的灯光交接单。

## 做什么

- 读剧本（.docx / .txt / .pdf），或者听导演口述场景。
- 一次只问一个问题，像灯光设计一样追问。
- 输出纯文本交接单：剧本节点、颜色、亮度、方向、定点、淡入淡出。
- 不输出控台命令、宏、脚本或代码。

## 跑起来

    export API_KEY=你的key
    export API_BASE_URL=https://api.deepseek.com
    export MODEL=deepseek-chat
    export ACCESS_KEY=你的访问码
    node server.mjs

打开：

    http://127.0.0.1:8788/?k=你的访问码

## 部署

    VPS_HOST=你的VPS REMOTE_DIR=/opt/drama-agent ./deploy.sh

## 限制

- 没有场地灯库时，不写具体灯号。
- RGB 是起点，现场按灯型微调。
- PDF 解析需要 pdftotext。
