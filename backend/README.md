# Loka A2A Exchange — Backend

独立可运行的后端服务与数据库迁移目录，包含 Loka AI 现金流信贷承销、反向利率竞价、双分身隐私撮合与寻源外联 API，以及 PostgreSQL 迁移脚本。

## 目录结构

```text
backend/
├── api/
│   ├── debt-desk.mjs        # AI 现金流授信承销、10,000 组回测 (<14%)、反向利率竞价与节点账本
│   ├── twin-match.mjs       # 隐私双分身预聊、匿名报告与双向解锁执行引擎
│   ├── agent-outreach.mjs   # AI 寻源与多渠道外联编排
│   └── errors.mjs           # 统一 ApiError 与输入校验工具
├── migrations/
│   ├── 0022_agent_seller_outreach.sql
│   └── 0023_twin_match_biseoting.sql
├── tests/
│   ├── debt_desk.test.mjs
│   └── twin_match.test.mjs
├── server.mjs               # 零依赖本地 HTTP API 服务 (默认端口 8788)
└── package.json
```

## 快速启动与测试

```bash
cd backend
npm test      # 运行全部单元测试
npm start     # 启动本地后端 API (http://127.0.0.1:8788)
```

## 主要 API 接口

- `GET  /api/health` — 健康检查
- `GET  /api/v2/debt-desk/bootstrap` — 现金流/算力债演示底座、承销摘要、在途报价簿与本地节点
- `POST /api/v2/debt-desk/underwrite` — 10,000 组制度模拟与确定性授信测算
- `POST /api/v2/debt-desk/outreach/draft` — 生成脱敏 DFY 债权预审卡与外联草稿
- `POST /api/v2/debt-desk/bids` — 提交买方反向利率报价并实时重排
- `POST /api/v2/debt-desk/bids/accept` — 卖方接受报价并触发 NCNDA 与外部买方占比合规门禁
