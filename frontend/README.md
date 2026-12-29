# Loka A2A Exchange — Frontend

纯原生 HTML / CSS / ES Module 前端工程，包含最新线上运行的 A2A 隐私自动撮合交易所界面（`/match`）与机构现金流债权演示台（`/debt-desk`）。

## 目录结构

```text
frontend/
├── match.html           # A2A 隐私自动撮合交易所入口（AMM 现金流池 / Pre-IPO 底池 / Agent 机枪池 / AIUSD·MCP 与日韩节点）
├── match.css            # 硅谷白底翠绿视觉系统
├── match.js             # P = q^t 自动定价、Buy/Sell 下单、MCP 工具演练与节点收益模拟
├── debt-desk.html       # 机构现金流债权 4 步演示台入口
├── debt-desk.css        # 机构暗黑终端样式
├── debt-desk.js         # AI 寻源、10,000 组回测承销、反向利率竞价与节点看板
├── dev-server.mjs       # 零依赖本地预览服务器（自动代理 /api/* 至后端）
└── package.json
```

## 本地预览

```bash
cd frontend
npm run dev
# 默认打开：
# - http://127.0.0.1:4173/match       （A2A 交易所主界面）
# - http://127.0.0.1:4173/debt-desk   （机构债权演示台）
```

如需将 `/api/v2/debt-desk/*` 指向本地 `backend/` 服务，可先在 `backend/` 运行 `npm start`，再执行：

```bash
BACKEND_ORIGIN=http://127.0.0.1:8788 npm run dev
```
