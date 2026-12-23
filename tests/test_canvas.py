import unittest

from twin_engine import completed_layout, format_canvas, referenced_block, revenue_limits, meets_revenue_limits, interpret


class ResearchCanvasTests(unittest.TestCase):
    def test_workbench_preserves_only_editable_research_fields(self):
        spec = {"nodes":[{"element":"workbench", "title":"核对", "controls":[
            {"type":"choice","label":"意向","options":["继续","继续","暂缓"]},
            {"type":"publish","label":"发布"},
            {"type":"note","label":"追问"}]}]}
        out = format_canvas(spec, "填写核查单", ["a"], {"a":{"name":"Alpha"}}, None)
        fields = out["nodes"][0]["controls"]
        self.assertEqual([f["type"] for f in fields], ["choice", "note"])
        self.assertEqual(fields[0]["options"], ["继续", "暂缓"])

    def compose(self, words, blocks, selected=("a","b")):
        projects = {"a":{"name":"Alpha AI"}, "b":{"name":"Beta AI"}, "c":{"name":"Gamma AI"}}
        spec = {"title":"研究", "action":"compose", "ids":["c"], "months":3, "rate":5, "nodes":[
            {"element":element,"title":"对照","fields":fields} for element,fields in blocks
        ]}
        return format_canvas(spec,words,selected,projects,None)

    def test_scope_does_not_drift_to_an_unselected_company(self):
        view = self.compose("两家的原始披露", [("coverage",["projected"])])
        self.assertEqual(view["ids"],["a","b"])
        self.assertEqual([n["element"] for n in view["nodes"]],["coverage","references"])
        self.assertEqual(view["nodes"][0]["fields"],[])

    def test_historical_request_cannot_gain_scenario(self):
        view = self.compose("看历史、不要预测", [("timeline",[]),("control",[]),("grid",["mrr","projected"])])
        self.assertEqual([n["element"] for n in view["nodes"]],["timeline","grid"])
        self.assertEqual(view["nodes"][1]["fields"],["mrr"])

    def test_only_sources_and_gaps_replaces_prior_chart(self):
        view=self.compose("只留资料缺口和原始来源",[("bars",["mrr"])])
        self.assertEqual([node["element"] for node in view["nodes"]],["coverage","references"])

    def test_stream_only_exposes_complete_nodes(self):
        prefix='{"title":"行情","ids":["a"],"months":3,"rate":5,"nodes":['
        first='{"element":"grid","title":"经营数据","fields":["mrr"]}'
        view=completed_layout(prefix+first+',{"element":"control","title":"增长')
        self.assertEqual(len(view["nodes"]),1)
        self.assertEqual(view["nodes"][0]["fields"],["mrr"])
        self.assertEqual(completed_layout(prefix+'{"element":'),{"title":"行情","ids":["a"],"months":3,"rate":5,"nodes":[]})

    def test_explicit_assumption_and_named_company(self):
        view = self.compose("Alpha AI 每月 -8%",[("control",[]),("grid",["projected"])])
        self.assertEqual(view["ids"],["a"])
        self.assertEqual(view["rate"],-8)

    def test_cursor_to_table_keeps_exact_month_and_assumption(self):
        last={"nodes":[{"element":"control"}],"rate":8,"months":6}
        cursor=referenced_block({"kind":"cursor","month":2,"rate":8},last)
        raw={"title":"收入","ids":["a"],"months":6,"rate":12,"nodes":[{"element":"grid","fields":["mrr"]}]}
        spec=format_canvas(raw,"把这里改成表格",["a"],{"a":{"name":"Alpha"}},last,cursor)
        self.assertEqual((spec["months"],spec["rate"]),(2,8))
        self.assertEqual(spec["nodes"][0]["fields"],["projected","date"])
        self.assertIsNone(referenced_block({"kind":"cursor","month":7,"rate":8},last))
        self.assertIsNone(referenced_block({"kind":"other"},last))

    def test_ordinal_selects_the_company_on_screen(self):
        self.assertEqual(self.compose("只看第二家的实际披露",[("timeline",[])])["ids"],["b"])
        self.assertEqual(self.compose("只看第三家的实际披露",[("timeline",[])])["ids"],[])

    def test_explicit_months_and_rate_apply_to_table_without_slider(self):
        view=self.compose("改为六个月，每月增长 -3%，只保留情景 MRR 和日期的表格",[("grid",["projected","date"])])
        self.assertEqual((view["months"],view["rate"]),(6,-3))

    def test_fractional_growth_preserves_the_assumption(self):
        view=self.compose("三个月，每月增长 2.5%",[("control",[])])
        self.assertEqual(view["rate"],2.5)
        unsupported=self.compose("推演40个月，每月增长 2.5%",[("control",[])])
        self.assertEqual(unsupported["action"],"reply")

    def test_project_questions_use_only_current_ids(self):
        node={"element":"questions","title":"会前","fields":[],"prompts":[
            {"id":"a","ask":"哪类客户持续续费？"},{"id":"b","ask":"其他项目的问题？"}]}
        layout={"title":"尽调","ids":["a"],"nodes":[node]}
        result=format_canvas(layout,"会前要问什么",["a"],{"a":{"name":"Alpha"}},None)
        self.assertEqual(result["nodes"][0]["prompts"],[{"id":"a","ask":"哪类客户持续续费？"}])

    def test_explicit_revenue_bound_precedes_model_ranking(self):
        limits=revenue_limits("只研究披露月经常性收入超过 14 万美元的项目")
        for amount,ok in [(112000,False),(140000,False),(143000,True),(None,False)]:
            self.assertEqual(meets_revenue_limits({"mrr":amount},limits),ok)
        self.assertTrue(meets_revenue_limits({"mrr":10000},revenue_limits("MRR >= $10k")))
        self.assertEqual(revenue_limits("无需 MRR 超过 14 万美元"),[])
        self.assertEqual(revenue_limits("MRR 超过 14 万人民币"),[])

    def test_income_only_selection_does_not_drop_eligible_disclosures(self):
        projects=[{"id":name,"name":name,"mrr":mrr,"date":"2025-07"} for name,mrr in
                  [("Alpha",200000),("Beta",143000),("Gamma",112000)]]
        request={"criteria":"只研究披露月经常性收入超过 14 万美元的项目"}
        self.assertEqual([p["id"] for p in interpret("recommend",request,projects)["picks"]],["Alpha","Beta"])
        request["feedback"]=[{"excluded":["Alpha"]}]
        self.assertEqual([p["id"] for p in interpret("recommend",request,projects)["picks"]],["Beta"])

    def test_explicit_comparison_chart_does_not_revert_to_a_table(self):
        view=self.compose("把两家公司的收入画一张对照图，下面放原始来源",[("grid",["mrr"])])
        self.assertEqual([n["element"] for n in view["nodes"]],["bars","references"])
