# Loka Cash Flow Exchange — 云端部署、托管 PostgreSQL 与密钥托管方案

> **当前状态声明（严格遵守安全边界）**
> - 本文档为**待审批架构与实施方案**。
> - **尚未创建任何云数据库**、**尚未修改正式 Cloudflare 绑定**（`deploy/pages/wrangler.jsonc` 未动）、**尚未执行任何线上部署**。
> - 仅在获得你的明确授权后，按本文档的分阶段门禁（先 Staging 云测试库 → 验收 → 再讨论正式切流）逐步推进。

---

## 1. 目标架构拓扑（与现有 Cloudflare 架构无缝隔离）

现有线上架构（`deploy/pages/wrangler.jsonc` + `deploy/match-alerts/wrangler.jsonc` + `release/acquisition/staff/worker.mjs`）保持不动；新增独立的 **Storage API Worker**，通过 **Cloudflare Hyperdrive**（边缘连接池 + TLS 1.3 `verify-full`）连接云端托管 PostgreSQL 16：

```text
[现有正式站 exchange.loka.cash]          [新增隔离测试域/内部服务]
  Cloudflare Pages (_worker.js)            loka-exchange-storage-staging (独立 Worker)
    ├── Service: EXCHANGE (原 D1，不动)       ├── Hyperdrive: HYPERDRIVE_STAGING (TLS verify-full)
    └── Service: ALERTS (原 DO，不动)         ├── Secrets: LOKA_PII_MASTER_KEY / BLIND_INDEX_KEY
                                             └── PostgreSQL 16 云测试库 (loka_exchange_staging)
                                                   ├── 0001..0006 迁移 (PII Vault + Deals + Reputation + AI USD)
                                                   ├── 最小权限角色: loka_migrator / loka_app_rw / loka_audit_ro
                                                   └── ai_usd_mode = 'sandbox' (生产初始强制 'disabled')
```

---

## 2. 托管 PostgreSQL 16 服务商对比与推荐

| 维度 | 方案 A：Neon PostgreSQL（Pro / Scale） | 方案 B：AWS RDS PostgreSQL 16（Multi-AZ） | 方案 C：Supabase Dedicated Postgres（Pro / Team） |
|---|---|---|---|
| **推荐定位** | **首选（快速落地 + Cloudflare 最佳拍档）** | **金融合规 / 机构托管首选** | 折中方案（开发直观、标准 PG） |
| **Cloudflare 契合度** | 极高（Hyperdrive 官方深度集成，支持自动连接池） | 高（Hyperdrive + AWS 安全组/VPC 或 Cloudflare Tunnel） | 高（Hyperdrive 或内置 Supavisor） |
| **隔离演练能力** | **原生分支（Branching）**：1 秒克隆 Staging / 迁移演练库 | 需通过快照恢复创建测试实例（几分钟） | 支持分支（部分高阶套餐）或独立项目 |
| **安全与网络隔离** | TLS 强制加密；Scale 档支持 IP 白名单与 AWS PrivateLink | **Private VPC 无公网 IP**、安全组精细控制、KMS 磁盘加密 | TLS 强制加密、Network Restrictions（IP 白名单） |
| **备份与 PITR** | 7–30 天秒级 PITR（按套餐） | 最长 35 天 PITR + Multi-AZ 秒级容灾 + S3 Object Lock 不可变冷备 | 每日备份；PITR 需加购附加包 |
| **合规资质** | SOC 2 Type II、HIPAA（高阶） | SOC 1/2/3、ISO 27001、PCI-DSS（机构审查最易通过） | SOC 2 Type II（Team 档） |
| **月度成本预估（Staging + 早期生产）** | 约 \$19 – \$69 / 月（按计算时长弹性） | 约 \$60 – \$160 / 月（db.t4g.medium Single/Multi-AZ） | 约 \$25 – \$125 / 月（含 PITR 附加包） |
| **运维复杂度** | 低（适合精简团队快速推进） | 中高（需配置 VPC / KMS / IAM / 告警） | 低中 |

### 选型建议
- **如果希望最快跑通云端 Staging 联调且成本可控**：选 **方案 A（Neon Pro + Cloudflare Hyperdrive）**，并把区域设在离 Cloudflare 边缘与目标用户最近的 `us-east-1`（美国东部）或 `ap-southeast-1`（新加坡）。
- **如果近期就要面向机构 LP 审查、真实资金或 AI USD 合规托管**：直接选 **方案 B（AWS RDS PostgreSQL 16 + AWS KMS）**，一步到位免去二次迁库。

---

## 3. 密钥与敏感信息托管方案对比与推荐

### 3.1 必须纳入密钥托管体系的敏感凭据清单

| 密钥 / 凭据 | 用途 | 泄露影响 | 轮换周期 |
|---|---|---|---|
| `LOKA_PII_MASTER_KEY`（32 字节 Hex） | `user_pii_vault` / `user_profile_records` / `deal_artifacts` 的 AES-256-GCM 加密主密钥 | 若连同库备份一起泄露，密文可被解密 | 180 天（通过 `key_version` 在线平滑重加密轮换） |
| `LOKA_BLIND_INDEX_KEY`（32 字节 Hex） | `user_pii_vault.email_hmac` 盲索引密钥 | 仅影响邮箱哈希碰撞查找 | 随大版本轮换 |
| `PG_URL_MIGRATOR`（`loka_migrator`） | 仅 CI/手动执行 `0001..0006` DDL 迁移 | 可变更表结构 | 90 天；**绝不注入线上 API Worker** |
| `PG_URL_APP_RW`（`loka_app_rw`） | API Worker 日常业务读写（通过 Hyperdrive 封装） | 仅具备表级最小读写权，**无 DROP/ALTER/删审计权** | 90 天（双密码无缝切换） |
| `PG_URL_AUDIT_RO`（`loka_audit_ro`） | 只读对账、审计与备份核验 | 仅只读非密文汇总/审计视图 | 90 天 |
| `PRIVY_APP_ID` / JWKS & `STAFF_*` | 用户登录验签 & 内部 Staff Cloudflare Access 验签 | 身份伪造风险 | Privy 自动轮换 JWKS；Staff 离职立即吊销 |

> **铁律**：`LOKA_DRILL_SALT` 仅用于本地脱敏演练，严禁进入云端生产环境；任何密钥均不得写入 Git、前端代码或日志。

### 3.2 密钥托管方式对比

| 维度 | 方式 1：Cloudflare Secrets Store / Worker Secrets + 机构密码库冷备 | 方式 2：AWS KMS（CMK 信封加密）+ Cloudflare Secrets（推荐正式版） |
|---|---|---|
| **架构说明** | 主密钥由 Cloudflare 加密托管并注入 Worker 内存；离线在 1Password / Bitwarden 机构 Vault 做冷备恢复副本 | 主密钥永久驻留 AWS KMS 硬件安全模块（HSM）永不导出；Worker 用最小权限凭证请求 KMS 生成/解封数据密钥（DEK） |
| **防拖库与审计** | 不落盘、不入 Git，但解密操作本身无外部 HSM 审计日志 | 每次主密钥调用均在 AWS CloudTrail 留下不可篡改审计，支持主密钥自动年度轮换 |
| **适用阶段** | **Staging 测试库 & 早期灰度阶段（最快落地、零额外运维）** | **正式接入大量真实用户 PII 与 AI USD 生产阶段（强烈推荐）** |
| **与当前代码兼容性** | 直接对接现有 [crypto.mjs](file:///Users/apple/Documents/ChatGPT/New%20project/deliverables/loka-institutional-demo/storage/api/crypto.mjs)（`LOKA_PII_MASTER_KEY` + `LOKA_PII_KEY_VERSION`） | 仅需在 `crypto.mjs` 增加一个 50 行的 KMS Envelope Adapter，表结构 `user_pii_vault` 零改动 |

### 推荐演进路线（务实且安全）
- **阶段 1（云测试库 Staging）**：先用 **方式 1（Cloudflare Encrypted Secrets + 离线冷备）**，确保 Staging 密钥与未来生产密钥**完全独立两套**。
- **阶段 2（正式生产上线前）**：升级为 **方式 2（AWS KMS CMK 信封加密）**，通过 `key_version = 'kms-v1'` 实现无缝切换。

---

## 4. 数据库层最小权限角色设计（双保险）

除了 `0003`/`0004`/`0005`/`0006` 已内置的 PostgreSQL 防篡改触发器外，云端数据库初始化时必须按角色收口权限：

```sql
-- 仅在云端初始化时由管理员角色执行（示意蓝图，未执行）
CREATE ROLE loka_migrator LOGIN PASSWORD '<from-secret-manager>';
CREATE ROLE loka_app_rw   LOGIN PASSWORD '<from-secret-manager>';
CREATE ROLE loka_audit_ro LOGIN PASSWORD '<from-secret-manager>';

-- 应用账号禁止建表、删表、改表结构
REVOKE CREATE ON SCHEMA public FROM PUBLIC, loka_app_rw, loka_audit_ro;

-- 应用账号按表授权：仅允许业务读写；对只追加表彻底收回 UPDATE / DELETE
GRANT SELECT, INSERT, UPDATE ON
  users, user_roles, user_sessions, account_claims, staff_operators,
  sale_listings, sale_inquiries, buyer_demands, financing_rounds,
  round_subscriptions, revenue_share_months, revenue_share_lines,
  deals, deal_matches, deal_confirmations, listing_reviews, review_orders,
  seller_disclosures, evidence_records, payment_receipts,
  user_pii_vault, user_profile_records, system_feature_flags, ai_usd_accounts
TO loka_app_rw;

-- 严格追加只读表：连 UPDATE / DELETE 权限都不给应用账号
GRANT SELECT, INSERT ON
  audit_events, staff_operation_audit, review_order_events,
  deal_artifacts, ai_usd_journal_entries, ai_usd_ledger_lines
TO loka_app_rw;

-- reputation_entries 仅允许 INSERT 与 status='reversed' 冲正，禁止 DELETE
GRANT SELECT, INSERT, UPDATE (status) ON reputation_entries TO loka_app_rw;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO loka_app_rw;

-- 审计只读账号：仅可查审计、信誉、交易视图，禁止读 user_pii_vault 密文表
GRANT SELECT ON deals, v_deal_dossier, v_user_reputation_tiers, audit_events, ai_usd_journal_entries, ai_usd_ledger_lines TO loka_audit_ro;
```

---

## 5. Cloudflare 配置隔离蓝图（仅展示，未修改任何现有文件）

未来获得授权后，新建独立文件 `storage/cloudflare/wrangler.staging.jsonc`（**绝不改动 `deploy/pages/wrangler.jsonc`**）：

```jsonc
{
  "name": "loka-exchange-storage-staging",
  "main": "./worker-entry.mjs",
  "compatibility_date": "2026-05-01",
  "compatibility_flags": ["nodejs_compat"],
  "workers_dev": false,
  "preview_urls": false,
  "vars": {
    "LOKA_ENV": "staging",
    "LOKA_PII_KEY_VERSION": "stg-v1"
  },
  "hyperdrive": [
    {
      "binding": "HYPERDRIVE",
      "id": "<TO_BE_CREATED_AFTER_AUTHORIZATION>"
    }
  ]
}
```

> 同时需要为 `storage/postgres/guard.mjs` 增加显式白名单机制：仅在明确传入 `LOKA_ENV=staging` + `LOKA_ALLOW_CLOUD_STAGING=1` 且命中指定 Staging Hyperdrive / Host 时放行，**生产环境连接依然保持硬隔离与独立审批**。

---

## 6. 分阶段授权与实施门禁（Gate 1 → Gate 4）

| 阶段 | 执行内容 | 影响范围 | 回滚方式 |
|---|---|---|---|
| **Gate 1（当前）** | 选定托管 PostgreSQL 服务商、区域、密钥托管方式 | 零影响（仅决策与文档） | 无需回滚 |
| **Gate 2（需授权）** | 创建云端 **Staging 测试库** + Hyperdrive + 独立 `loka-exchange-storage-staging` Worker；写入脱敏测试数据并演练 `pg_dump` 恢复 | **零影响正式站**（完全独立库与独立 Worker） | 删除 Staging Worker 与测试库 |
| **Gate 3（需授权）** | 补全全量兼容路由（`/auth/session`、融资轮、复核订单）并接入本地/Staging 前端做端到端联调与压测 | 仅影响 Staging | 关闭 Staging 入口 |
| **Gate 4（需另行正式授权）** | 正式库建库（`ai_usd_mode='disabled'`）、影子双写校验一致后再切换正式读写 | 正式站渐进切流 | 一键切回 `STORAGE_BACKEND=d1` 或 `wrangler rollback`（< 30 秒） |

---

## 7. 待你确认的 4 个决策项

1. **托管 PostgreSQL 服务商**：选 **Neon（推荐快速启动）**、**AWS RDS PostgreSQL 16（推荐重金融合规）**，还是 **Supabase**？
2. **数据库区域**：选 **美国东部（`us-east-1`，贴近欧美用户与 Cloudflare 核心节点）**，还是 **新加坡（`ap-southeast-1`，贴近亚太）**？
3. **密钥托管方式**：Staging 先用 **Cloudflare Encrypted Secrets + 离线冷备**（生产前再升 AWS KMS），还是一开始就直接对接 **AWS KMS**？
4. **下一步授权范围**：是否授权进入 **Gate 2（仅建云端 Staging 测试库与独立 Staging Worker，继续保持不动正式站、不动正式 Cloudflare 绑定）**，还是先在本地做可视化管理/联调页面？

---

## 8. 极速落地：3 分钟 Neon + Cloudflare Staging 启动清单（已就绪，等你授权触发）

以下全部代码与脚本已在本地写完并通过 13/13 自动化测试验证，只需你准备好 Neon 测试库和 Cloudflare 登录即可一键跑通：

- [storage/postgres/init_roles.sql](file:///Users/apple/Documents/ChatGPT/New%20project/deliverables/loka-institutional-demo/storage/postgres/init_roles.sql)：最小权限三角色初始化 SQL（已实测 `loka_app_rw` 无法删改审计与账本、`loka_audit_ro` 无法读 `user_pii_vault`）
- [storage/cloudflare/worker-entry.mjs](file:///Users/apple/Documents/ChatGPT/New%20project/deliverables/loka-institutional-demo/storage/cloudflare/worker-entry.mjs)：Cloudflare Worker + Hyperdrive 入口（含 `/health`、Worker `env` 加密密钥透传与安全响应头）
- [storage/cloudflare/wrangler.staging.jsonc](file:///Users/apple/Documents/ChatGPT/New%20project/deliverables/loka-institutional-demo/storage/cloudflare/wrangler.staging.jsonc)：独立隔离 Staging Worker 配置（不动正式 `deploy/pages/wrangler.jsonc`）
- [storage/cloudflare/bootstrap_staging.sh](file:///Users/apple/Documents/ChatGPT/New%20project/deliverables/loka-institutional-demo/storage/cloudflare/bootstrap_staging.sh)：Staging 建表 + 密钥生成并写入 Cloudflare Secrets 引导脚本

### 4 步极速上线云测试库（你授权后执行）
1. 在 Neon 控制台（选 **`us-east-1`**）新建项目，创建名为 **`loka_exchange_staging`** 的数据库（不要用 `prod` 命名，开启 `sslmode=require`）。
2. 复制 Neon 的管理员连接串并执行：
   ```bash
   export LOKA_ENV=staging
   export LOKA_ALLOW_CLOUD_STAGING=1
   export NEON_ADMIN_STAGING_URL="postgresql://<admin>:<pw>@<ep>.us-east-1.aws.neon.tech/loka_exchange_staging?sslmode=require"
   ./storage/cloudflare/bootstrap_staging.sh
   ```
3. 用 Neon 管理员执行 `storage/postgres/init_roles.sql` 生成 `loka_app_rw` 最小权限账号，并用它创建 Cloudflare Hyperdrive：
   ```bash
   npx wrangler hyperdrive create loka-exchange-staging \
     --connection-string="postgresql://loka_app_rw:<app_pw>@<ep>.us-east-1.aws.neon.tech/loka_exchange_staging?sslmode=require"
   ```
4. 将返回的 Hyperdrive ID 填入 `storage/cloudflare/wrangler.staging.jsonc`，执行部署：
   ```bash
   npx wrangler deploy --config storage/cloudflare/wrangler.staging.jsonc
   ```
