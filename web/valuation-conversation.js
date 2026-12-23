import { prepareValuation, confirmValuation } from './twin-valuation.js';

export { prepareValuation, confirmValuation };
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));
const usd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0});
const amount = value => usd.format(value);
const list = items => items.map(item=>'<li>'+escape(item)+'</li>').join('');
function sources(brief) {
  const items=brief.evidenceSources?.length?brief.evidenceSources:[{label:'原始披露',url:brief.source}];
  return items.filter(item=>/^https?:\/\//i.test(item.url)).map(item=>
    '<a target="_blank" rel="noopener noreferrer" href="'+escape(item.url)+'">'+escape(item.label)+' ↗</a>'
  ).join(' · ');
}

function assumptions(settings, editing) {
  const [low,base,high]=settings.margins;
  const intro='<h4>情景假设</h4><p>现金流率 '+[low,base,high].map(escape).join('% / ')+'% · 年要求回报率 '+escape(settings.discount)+'%</p>';
  const adjust=editing?'<fieldset class="valuation-editor"><legend>调整本次试算（%）</legend>'+
    ['保守现金流率','基准现金流率','乐观现金流率','年要求回报率'].map((label,i)=>
      '<label>'+label+'<input type="number" step="any" data-valuation-input="'+i+'" value="'+escape([...settings.margins,settings.discount][i])+'"></label>'
    ).join('')+'</fieldset>':'';
  return intro+adjust+'<div class="valuation-actions"><button type="button" data-valuation-confirm class="valuation-action-main">Confirm assumptions</button>'+
    (editing?'':'<button type="button" data-valuation-adjust>Adjust assumptions</button>')+'</div><p data-valuation-error role="status"></p>';
}
function result(snapshot,added) {
  return '<div data-valuation-result tabindex="-1" role="region" aria-label="按你的假设试算现金流价值"><h4>按你的假设试算现金流价值</h4><strong class="valuation-range">'+
    amount(snapshot.low)+' – '+amount(snapshot.high)+'</strong><p class="valuation-caption">企业价值 · USD · 按 '+escape(snapshot.date)+' 收入规模试算</p>'+
    '<div class="valuation-cases">'+snapshot.scenarios.map((s,i)=>'<div><small>'+['保守','基准','乐观'][i]+' · 现金流率 '+escape(s.margin)+'%</small><b>'+amount(s.value)+'</b></div>').join('')+'</div>'+
    '<div class="valuation-actions"><button type="button" class="valuation-action-main" data-valuation-add>'+
    (added?'View in report':'Add to report')+'</button><button type="button" data-valuation-edit>Revise assumptions</button></div></div>';
}
export function renderValuation(turn,added) {
  const brief=turn.valuationBrief;
  if(!brief)return '';
  const heading='<header><small>Round Exchange / 估值研究</small><h3>'+escape(brief.name)+' 的收入能支撑什么价格？</h3></header>';
  const evidence='<div class="valuation-evidence"><h4>能核实什么</h4><ul>'+list(brief.evidence)+'</ul><small>'+sources(brief)+'</small></div>';
  const questions='<div><h4>先问创始人</h4><ol>'+list(brief.questions)+'</ol></div>';
  const action=brief.eligible?(turn.valuationResult?result(turn.valuationResult,added):assumptions(turn.valuationSettings||brief.assumptions,turn.valuationEditing)):
    '<p>取得带日期和来源的正数月经常性收入后，再建立这项估值情景。</p>';
  return '<section class="valuation-brief" data-valuation-brief="'+escape(brief.id)+'">'+heading+evidence+questions+'<div class="valuation-decision">'+action+'</div></section>';
}
