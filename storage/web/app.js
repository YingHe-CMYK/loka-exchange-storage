(() => {
  const $ = (id) => document.getElementById(id);
  const state = {
    persona: null,
    token: null,
    user: null,
    knownUsers: {},
    activeDealNo: null,
    activeMatchId: null,
    activeEvidenceId: null,
  };

  function toast(msg, isErr = false) {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 4200);
  }

  function show(id, data) {
    $(id).textContent = JSON.stringify(data, null, 2);
  }

  function setActiveDeal(dealNo) {
    if (!dealNo) return;
    state.activeDealNo = dealNo;
    $('activeDealBadge').textContent = dealNo;
    $('dossierDealNo').value = dealNo;
  }

  async function api(method, path, body) {
    const headers = {};
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(path, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    if (!res.ok) {
      const err = new Error(json.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.payload = json;
      throw err;
    }
    return json;
  }

  async function refreshOverview() {
    try {
      const [h, ov] = await Promise.all([
        api('GET', '/health'),
        api('GET', '/api/staging/overview'),
      ]);
      const badge = $('envBadge');
      badge.textContent = `ONLINE · ${h.env} · ai_usd=${h.ai_usd_mode}`;
      badge.className = 'badge ok';

      const m = ov.metrics;
      $('mDb').textContent = h.database;
      $('mUsers').textContent = `${m.users_count} / ${m.pii_vault_count}`;
      $('mMarket').textContent = `${m.active_listings_count} / ${m.active_demands_count}`;
      $('mDeals').textContent = `${m.deals_count}`;
      $('mEvRep').textContent = `${m.evidence_count} / ${m.reputation_entries_count}`;
      $('mLedger').textContent = ov.ledger_integrity.balanced
        ? `SUM=0 ✓ (${ov.ledger_integrity.ledger_lines}行)`
        : `异常 ${ov.ledger_integrity.global_sum_micro}`;

      const rows = (ov.recent_deals || [])
        .map(
          (d) => `<tr>
            <td><span class="deal-pill" data-pick-deal="${d.deal_no}">${d.deal_no}</span></td>
            <td>${d.deal_type}</td>
            <td>${d.status}</td>
            <td>${d.currency}</td>
            <td>${new Date(d.created_at).toLocaleString()}</td>
          </tr>`
        )
        .join('');
      $('recentDealsTable').innerHTML = rows
        ? `<table><thead><tr><th>统一交易号</th><th>类型</th><th>状态</th><th>币种</th><th>创建时间</th></tr></thead><tbody>${rows}</tbody></table>`
        : '<p class="hint">暂无交易记录</p>';

      $('recentDealsTable').querySelectorAll('[data-pick-deal]').forEach((el) => {
        el.onclick = () => {
          setActiveDeal(el.dataset.pickDeal);
          loadDossier();
        };
      });
    } catch (err) {
      $('envBadge').textContent = `离线：${err.message}`;
      $('envBadge').className = 'badge err';
    }
  }

  async function switchPersona(persona) {
    try {
      const res = await api('POST', '/api/staging/session', { persona });
      state.persona = persona;
      state.token = res.token;
      state.user = res.user;
      state.knownUsers[persona] = res.user;
      if (persona === 'buyer') $('aiTargetUser').value = res.user.id;

      $('currentUser').textContent = `${res.user.display_name} (${res.user.email})`;
      $('currentRoles').textContent = `[${res.user.roles.join(', ')}] · id=${res.user.id}`;
      document.querySelectorAll('[data-persona]').forEach((b) => {
        b.classList.toggle('active', b.dataset.persona === persona);
      });
      toast(`已切换到云端 Staging 角色：${persona}`);
    } catch (err) {
      toast(`切换身份失败：${err.message}`, true);
    }
  }

  // Tabs
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('[data-tab]').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      $(`tab-${btn.dataset.tab}`).classList.add('active');
    };
  });

  document.querySelectorAll('[data-persona]').forEach((btn) => {
    btn.onclick = () => switchPersona(btn.dataset.persona);
  });

  $('btnRefreshOverview').onclick = refreshOverview;
  $('activeDealBadge').onclick = () => {
    if (state.activeDealNo) {
      document.querySelector('[data-tab="dossier"]').click();
      loadDossier();
    }
  };

  // Tab 1: Sales & Briefs & Introductions & Artifacts
  $('sellWsKey').value = `stg-${Date.now().toString(36)}`;

  $('btnPublishSale').onclick = async () => {
    try {
      const res = await api('POST', '/api/rounds/sales/publish', {
        workspace_key: $('sellWsKey').value.trim() || `stg-${Date.now().toString(36)}`,
        name: $('sellName').value.trim(),
        sector: $('sellSector').value.trim(),
        description: $('sellDesc').value.trim(),
        asking: Number($('sellAsking').value),
        mrr: Number($('sellMrr').value),
        margin: Number($('sellMargin').value),
      });
      show('outSales', res);
      $('sellWsKey').value = `stg-${Date.now().toString(36)}`;
      toast('卖方挂牌已写入 Neon 云测试库');
      refreshOverview();
    } catch (err) {
      show('outSales', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnLoadSales').onclick = async () => {
    try {
      show('outSales', await api('GET', '/api/rounds/sales'));
    } catch (err) {
      toast(err.message, true);
    }
  };

  $('btnCreateBrief').onclick = async () => {
    try {
      const res = await api('POST', '/api/rounds/briefs', {
        kind: 'business',
        text: $('buyText').value.trim(),
        sector: $('buySector').value.trim(),
        max_price: Number($('buyMaxPrice').value),
        min_mrr: Number($('buyMinMrr').value),
        confirmed: true,
        email: state.user?.email || '',
      });
      show('outBriefs', res);
      toast('买方收购需求已保存，正在拉取匹配候选…');
      await loadMatches();
      refreshOverview();
    } catch (err) {
      show('outBriefs', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  async function loadMatches() {
    try {
      const res = await api('GET', '/api/rounds/briefs/mine');
      show('outBriefs', res);
      const host = $('matchActionList');
      host.innerHTML = '';
      for (const m of res.matches || []) {
        const div = document.createElement('div');
        div.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border:1px solid #d2dcd4;border-radius:7px;margin-bottom:6px;background:#f8fbf9';
        div.innerHTML = `<span><b>${m.name}</b> · $${m.asking} · MRR $${m.mrr} · 状态: <b>${m.status}</b> ${m.deal_no ? `(${m.deal_no})` : ''}</span>`;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn primary';
        b.textContent = m.status === 'eligible' ? '发起引荐（生成 DEAL 号）' : '选中此交易';
        b.onclick = async () => {
          if (m.status === 'eligible') {
            try {
              const req = await api('POST', `/api/rounds/briefs/${m.brief_id}/request`, {
                listing_id: m.listing_id,
                consent: true,
                asking: m.asking,
                mrr: m.mrr,
              });
              state.activeMatchId = req.id;
              $('introIdInput').value = req.id;
              setActiveDeal(req.deal_no);
              show('outEvidence', req);
              toast(`已创建统一交易：${req.deal_no}`);
              await loadMatches();
              refreshOverview();
            } catch (err) {
              toast(err.message, true);
            }
          } else {
            if (m.id) {
              state.activeMatchId = m.id;
              $('introIdInput').value = m.id;
            }
            if (m.deal_no) setActiveDeal(m.deal_no);
            toast(`已选中 ${m.deal_no || m.id}`);
          }
        };
        div.append(b);
        host.append(div);
      }
    } catch (err) {
      show('outBriefs', err.payload || { error: err.message });
      toast(err.message, true);
    }
  }
  $('btnLoadMatches').onclick = loadMatches;

  $('btnSellerInbox').onclick = async () => {
    try {
      const res = await api('GET', '/api/rounds/introductions/mine');
      show('outEvidence', res);
      if (res.introductions?.[0]) {
        $('introIdInput').value = res.introductions[0].id;
        setActiveDeal(res.introductions[0].deal_no);
      }
    } catch (err) {
      show('outEvidence', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnSellerAccept').onclick = async () => {
    const id = $('introIdInput').value.trim();
    if (!id) return toast('请先填入 match_id', true);
    try {
      const res = await api('POST', `/api/rounds/introductions/${id}/accept`, {
        consent: true,
        email: state.user?.email || '',
      });
      if (res.deal_no) setActiveDeal(res.deal_no);
      show('outEvidence', res);
      toast('卖方已双向确认引荐');
      refreshOverview();
    } catch (err) {
      show('outEvidence', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnAskRecords').onclick = async () => {
    const id = $('introIdInput').value.trim();
    if (!id) return toast('请先填入 match_id', true);
    try {
      const res = await api('POST', `/api/rounds/introductions/${id}/ask-records`, {
        consent: true,
        period_start: '2026-07',
      });
      show('outEvidence', res);
      toast('买方已发起 3 个月回款证据披露请求');
      refreshOverview();
    } catch (err) {
      show('outEvidence', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnShareRecords').onclick = async () => {
    const id = $('introIdInput').value.trim();
    if (!id) return toast('请先填入 match_id', true);
    try {
      const res = await api('POST', `/api/rounds/introductions/${id}/share-records`, {
        consent: true,
        months: [
          { month: '2026-07', subscription: 50000, one_time: 0, refund: 0, fee: 1500, received: 48500, mrr: 50000 },
          { month: '2026-08', subscription: 52000, one_time: 0, refund: 0, fee: 1560, received: 50440, mrr: 52000 },
          { month: '2026-09', subscription: 55000, one_time: 0, refund: 0, fee: 1650, received: 53350, mrr: 55000 },
        ],
      });
      if (res.evidence_record_id) {
        state.activeEvidenceId = res.evidence_record_id;
        $('evidenceIdInput').value = res.evidence_record_id;
      }
      show('outEvidence', res);
      toast('卖方已提交 3 个月回款证据，并自动记录 +5 信誉分');
      refreshOverview();
    } catch (err) {
      show('outEvidence', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnResearchVerify').onclick = async () => {
    const evId = $('evidenceIdInput').value.trim();
    if (!evId) return toast('请先填入 evidence_id', true);
    try {
      const res = await api('POST', `/api/v2/evidence/${evId}/verify`, {
        decision: 'verified',
        rationale: 'Staging 联调核验：3 个月美元分回款总额核对一致。',
      });
      show('outEvidence', res);
      toast('研究专员已核验证据，并追加 +15 信誉分');
      refreshOverview();
    } catch (err) {
      show('outEvidence', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnSaveArtifact').onclick = async () => {
    if (!state.activeDealNo) return toast('请先选择或生成一个交易编号 DEAL-...', true);
    try {
      const payload = JSON.parse($('artPayload').value);
      const res = await api('POST', `/api/v2/deals/${state.activeDealNo}/artifacts`, {
        artifact_type: $('artType').value,
        title: $('artTitle').value.trim(),
        visibility: $('artVis').value,
        encrypt: $('artEncrypt').checked,
        payload,
      });
      show('outArtifacts', res);
      toast('已追加不可篡改交易归档');
      refreshOverview();
    } catch (err) {
      show('outArtifacts', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnListArtifacts').onclick = async () => {
    if (!state.activeDealNo) return toast('请先选择交易编号', true);
    try {
      show('outArtifacts', await api('GET', `/api/v2/deals/${state.activeDealNo}/artifacts`));
    } catch (err) {
      show('outArtifacts', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  // Tab 2: Vault & 360 Archive
  $('btnVaultWrite').onclick = async () => {
    if (!state.user) return toast('请先切换测试角色', true);
    try {
      const res = await api('POST', `/api/v2/users/${state.user.id}/vault`, {
        legal_name: $('vLegalName').value.trim(),
        fund_name: $('vFundName').value.trim(),
        phone: $('vPhone').value.trim(),
        bank_routing_last4: $('vBank4').value.trim(),
        investment_mandate: $('vMandate').value.trim(),
      });
      show('outVault', res);
      toast('已使用 AES-256-GCM 密文写入 Neon 云端保险库');
      refreshOverview();
    } catch (err) {
      show('outVault', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnVaultRead').onclick = async () => {
    if (!state.user) return toast('请先切换测试角色', true);
    try {
      const res = await api('GET', `/api/v2/users/${state.user.id}/vault`);
      show('outVault', res);
      toast('已解密读取并记录 pii_vault_read 审计事件');
      refreshOverview();
    } catch (err) {
      show('outVault', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnUserArchive').onclick = async () => {
    if (!state.user) return toast('请先切换测试角色', true);
    try {
      show('outArchive', await api('GET', `/api/v2/users/${state.user.id}/archive`));
    } catch (err) {
      show('outArchive', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  // Tab 3: Reputation & AI USD
  $('btnLoadRep').onclick = async () => {
    if (!state.user) return toast('请先切换角色', true);
    try {
      show('outRep', await api('GET', `/api/v2/reputation/${state.user.id}`));
    } catch (err) {
      show('outRep', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnLoadAiStmt').onclick = async () => {
    if (!state.user) return toast('请先切换角色', true);
    try {
      show('outRep', await api('GET', `/api/v2/ai-usd/accounts/${state.user.id}`));
    } catch (err) {
      show('outRep', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnAiMint').onclick = async () => {
    const uid = $('aiTargetUser').value.trim() || state.knownUsers.buyer?.id || state.user?.id;
    if (!uid) return toast('请先填入目标用户 ID（或先切一次买方）', true);
    try {
      const res = await api('POST', '/api/v2/ai-usd/mint', {
        user_id: uid,
        amount_ai_usd: Number($('aiAmount').value),
        idempotency_key: `ui-mint-${Date.now()}`,
      });
      show('outAiUsd', res);
      toast('沙盒 AI USD 铸造成功（双分录平衡）');
      refreshOverview();
    } catch (err) {
      show('outAiUsd', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnAiLock').onclick = async () => {
    if (!state.activeDealNo) return toast('请先选择交易编号', true);
    try {
      const res = await api('POST', '/api/v2/ai-usd/escrow/lock', {
        deal_no: state.activeDealNo,
        amount_ai_usd: Number($('aiAmount').value),
        idempotency_key: `ui-lock-${state.activeDealNo}-${Date.now()}`,
      });
      show('outAiUsd', res);
      toast('买方已按信誉限额锁定 AI USD 托管');
      refreshOverview();
    } catch (err) {
      show('outAiUsd', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnAiSettle').onclick = async () => {
    const evId = $('evidenceIdInput').value.trim();
    if (!state.activeDealNo || !evId) return toast('需要交易编号与已核验的 evidence_id', true);
    try {
      const res = await api('POST', '/api/v2/ai-usd/escrow/settle', {
        deal_no: state.activeDealNo,
        evidence_record_id: evId,
        fee_bps: Number($('aiFeeBps').value),
        idempotency_key: `ui-settle-${state.activeDealNo}-${Date.now()}`,
      });
      show('outAiUsd', res);
      toast('AI USD 托管已结算释放，买卖双方均已加信誉分');
      refreshOverview();
    } catch (err) {
      show('outAiUsd', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnAiRefund').onclick = async () => {
    if (!state.activeDealNo) return toast('请先选择交易编号', true);
    try {
      const res = await api('POST', '/api/v2/ai-usd/escrow/refund', {
        deal_no: state.activeDealNo,
        reason: 'Staging UI 演练退款',
        idempotency_key: `ui-refund-${state.activeDealNo}-${Date.now()}`,
      });
      show('outAiUsd', res);
      toast('托管 AI USD 已退回买方');
      refreshOverview();
    } catch (err) {
      show('outAiUsd', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnModeSandbox').onclick = async () => {
    try {
      show('outAiUsd', await api('POST', '/api/v2/ai-usd/mode', { mode: 'sandbox' }));
      toast('ai_usd_mode 已切换为 sandbox');
      refreshOverview();
    } catch (err) {
      show('outAiUsd', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnModeDisabled').onclick = async () => {
    try {
      show('outAiUsd', await api('POST', '/api/v2/ai-usd/mode', { mode: 'disabled' }));
      toast('ai_usd_mode 已熔断为 disabled');
      refreshOverview();
    } catch (err) {
      show('outAiUsd', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  // Tab 4: Dossier & Audit
  async function loadDossier() {
    const dealNo = $('dossierDealNo').value.trim() || state.activeDealNo;
    if (!dealNo) return toast('请输入交易编号', true);
    try {
      show('outDossier', await api('GET', `/api/v2/deals/${dealNo}`));
    } catch (err) {
      show('outDossier', err.payload || { error: err.message });
      toast(err.message, true);
    }
  }
  $('btnLoadDossier').onclick = loadDossier;

  $('btnLoadDealAudit').onclick = async () => {
    const dealNo = $('dossierDealNo').value.trim() || state.activeDealNo;
    if (!dealNo) return toast('请先选择交易编号', true);
    try {
      show('outAudit', await api('GET', `/api/v2/audit?deal_no=${encodeURIComponent(dealNo)}`));
    } catch (err) {
      show('outAudit', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  $('btnLoadAllAudit').onclick = async () => {
    try {
      show('outAudit', await api('GET', '/api/v2/audit?limit=50'));
    } catch (err) {
      show('outAudit', err.payload || { error: err.message });
      toast(err.message, true);
    }
  };

  // Boot: load live cloud staging metrics & default sign in as seller
  refreshOverview();
  switchPersona('seller');
})();
