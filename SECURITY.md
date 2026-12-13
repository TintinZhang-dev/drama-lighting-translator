# Security / 安全

## English

- The server binds to 127.0.0.1 by default.
- ACCESS_KEY is required; compare it server-side and never ship it to the client.
- Rate limits: MAX_PER_IP per hour, MAX_DAILY_REQUESTS and MAX_DAILY_TOKENS per day.
- The model output is filtered: console commands, macros, scripts, and code are refused.
- Uploads: 10 MB, 30k characters, temp files deleted after extraction.
- Recommended deployment: nginx or Tailscale Funnel in front, systemd sandbox, SSH key-only, fail2ban.
- Never commit .env, API keys, or access keys.

Residual risks:

- HTTP fallback is unencrypted and exposes the origin IP.
- A shared access key can be forwarded; rotate it if leaked.
- Tailscale Funnel depends on Tailscale availability.
- There is no WAF; protection is application-level.

## 中文

- 服务默认只监听 127.0.0.1。
- 访问码在服务端校验，不下发到前端。
- 限流：每 IP 每小时、每天请求数、每天 token 数都有上限。
- 模型输出会过滤控台命令、宏、脚本和代码。
- 上传限制 10 MB、3 万字，临时文件解析后即删。
- 建议部署：nginx 或 Tailscale Funnel 在前，systemd 沙箱，SSH 仅密钥，fail2ban。
- 不要把 .env、API key、访问码提交进 git。

残余风险：

- HTTP fallback 是明文，并暴露源站 IP。
- 访问码是共享的，泄露就换。
- Funnel 依赖 Tailscale 可用性。
- 没有 WAF，只有应用层防护。
