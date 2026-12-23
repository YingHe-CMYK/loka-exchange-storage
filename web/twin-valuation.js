// All amounts are USD. A dated MRR observation is a scenario anchor, never cash flow.
const money = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:2});
const percent = new Intl.NumberFormat('en-US', {maximumFractionDigits:1});
const scenarioNames = ['谨慎', '基准', '乐观'];
const pingoDisclosure = 'https://www.ycombinator.com/launches/O6R-pingo-ai-ai-companion-that-helps-you-learn-languages';

function sourceLink(url) {
  try {
    const parsed = new URL(url);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : '';
  } catch { return ''; }
}

export function prepareValuation(detail) {
  const project = detail?.project;
  if (!project?.domain) throw Error('项目经营资料暂不可用，请重新打开项目。');

  const id = project.domain, name = project.name || id;
  const reported = detail.history?.find(point => point.period === project.metric_date && point.amount === project.mrr);
  const date = project.metric_date || '', source = sourceLink(project.metric_source) || sourceLink(reported?.source);
  const mrr = Number.isFinite(project.mrr) && project.mrr >= 0 ? project.mrr : null;
  const runRate = mrr === null ? null : mrr * 12;
  const eligible = Boolean(date && source && Number.isFinite(runRate) && runRate > 0);
  const evidence = [], evidenceSources = [], questions = [];
  if (source) evidenceSources.push({label:'收入披露原文', url:source, date});
  if (eligible) {
    evidence.push(`${date} 披露的 MRR 为 ${money.format(mrr)}。按当月规模乘 12 得 ${money.format(runRate)} 年化收入基数，全年实收金额仍需核对。`);
  } else {
    evidence.push('目前没有带日期和出处的正 MRR 可用于这项持续经营估值。');
  }
  if (id === 'pingo.ai' && source === pingoDisclosure && date === '2025-07') {
    evidence.push('创始人在同一篇 YC 发布帖中提到用户超过 30 万。帖子没有列出其中多少人付费，也没有给出同批付费用户到期后的续费人数。');
  }
  questions.push(eligible ? `从 ${date} 到最近一个完整月，每月 MRR、净回款和退款各是多少？能提供支付渠道导出记录吗？` : '最近一个完整月的订阅 MRR、退款和实际收款分别是多少？能提供注明日期的支付渠道记录吗？');

  // Only use attributable, internally consistent ratios. Show the disclosure month with each one.
  const latest = kind => (detail.operating || []).filter(record =>
    record.kind === kind && sourceLink(record.source) && record.month &&
    Number.isFinite(record.amount) && record.amount >= 0 &&
    Number.isFinite(record.total) && record.total > 0 && (kind === 'margin' || record.amount <= record.total)
  ).sort((a,b) => b.month.localeCompare(a.month))[0];
  for (const [kind, label] of [['renewal','客户续费率'], ['margin','扣除直接交付成本后的毛利率']]) {
    const record = latest(kind);
    if (!record) continue;
    const ratio = kind === 'margin' ? 1 - record.amount / record.total : record.amount / record.total;
    evidence.push(`${record.month} 的${label}为 ${percent.format(ratio * 100)}%，详见创始人披露。`);
    evidenceSources.push({label, url:sourceLink(record.source), date:record.month});
  }
  questions.push(latest('renewal') ? '这份续费数据覆盖哪些到期客户？能更新到最近一批，并列出续费收入吗？' : '近三批到期的付费客户各有多少人、续费多少人？请分别列出到期和续费收入。');
  questions.push(id === 'pingo.ai'
    ? '最近 12 个月扣除语音模型用量、应用商店抽成、人工、税款、资本开支和营运资金占用后，还剩多少经营性自由现金流？'
    : '最近 12 个月扣除交付成本、经营费用、现金税款、资本开支和营运资金占用后，留下多少经营性自由现金流？');
  questions.push('公司现有多少超额现金和有息债务？需要据此把企业价值换算成股权价格。');

  return {id, name, date, source, mrr, runRate, eligible, evidence, evidenceSources, questions,
    assumptions:{margins:[10,15,20], discount:15}};
}

// Annual, end-of-year FCFF at zero perpetual growth: sum(FCFF / (1+r)^t) = FCFF / r.
export function confirmValuation(brief, assumptions) {
  if (!brief?.eligible || !Number.isFinite(brief.runRate) || brief.runRate <= 0) throw Error('收入基数尚待核实。');
  const {margins, discount} = assumptions || {};
  if (!Array.isArray(margins) || margins.length !== 3 || !margins.every((n,i) =>
    Number.isFinite(n) && n >= 0 && n <= 100 && (!i || n >= margins[i-1]))) {
    throw Error('三档自由现金流率需从低到高排列，范围为 0% 至 100%。');
  }
  if (!Number.isFinite(discount) || discount <= 0) throw Error('年折现率必须大于 0%。');
  const scenarios = margins.map((margin,i) => {
    const annualCashFlow = brief.runRate * (margin / 100);
    const value = annualCashFlow / (discount / 100);
    if (!Number.isFinite(value)) throw Error('假设超出计算范围。');
    return {label:scenarioNames[i], margin, annualCashFlow, value};
  });
  const {id,name,date,source,mrr,runRate,evidenceSources,evidence,questions} = brief;
  return {id,name,date,source,mrr,runRate,evidenceSources,evidence,questions,
    assumptions:{margins:[...margins], discount}, scenarios,
    low:scenarios[0].value, base:scenarios[1].value, high:scenarios[2].value,
    method:`将 ${date} 的 MRR 乘 12，以 ${money.format(runRate)} 为假设的年收入。分别乘以 ${margins.join('%、')}% 自由现金流率，得到每年可供债权人和股东分配的经营现金流。假设首笔在一年后收到，以后每年相同，无限期持续，企业价值等于年自由现金流除以 ${discount}% 年折现率。`,
    scope:'这是以披露时点收入为起点的假设性企业价值区间。估算依赖公司能长期产生正现金流；如续费下滑、交付成本上升或经营期限有限，需重新估算。股权价格还需加超额现金并减去债务。'};
}
