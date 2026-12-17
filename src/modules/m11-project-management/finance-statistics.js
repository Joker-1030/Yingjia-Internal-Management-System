      let projectFinanceWorkspaceView = "projects";
      let projectFinanceStatsState = null;
      const projectFinanceStatsMetrics = [["income","本期二次确认项目金额"],["receipt","本期登记回款"],
        ["expense","已支付报销"],["teacher","已支付老师课酬"],["management","已支付/扣费管理费"],["spend","实际支出合计"]];
      function projectFinanceBeijingParts(date = new Date()) {
        const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" })
          .formatToParts(date).filter(part=>part.type!=="literal").map(part=>[part.type,Number(part.value)]));
        return { year: parts.year, month: parts.month, day: parts.day };
      }
      function projectFinanceStatsDefaults(date = new Date()) {
        const now=projectFinanceBeijingParts(date);
        return { actor: currentUser, grain: "year", year: now.year, quarter: Math.ceil(now.month/3), month: now.month, category:"all", detailView:"projects" };
      }
      function projectFinanceEnsureStats() {
        if (!projectFinanceStatsState || projectFinanceStatsState.actor !== currentUser) projectFinanceStatsState=projectFinanceStatsDefaults();
        return projectFinanceStatsState;
      }
      function projectFinanceStatDateKey(value) {
        if (typeof value !== "string" || !value.trim()) return null;
        const raw=value.trim();
        if (/(?:Z|[+-]\d{2}:\d{2})$/.test(raw)) {
          const source=raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/);
          if (!source || Number(source[1])<1000 || Number(source[2])<1 || Number(source[2])>12 || Number(source[3])<1 ||
              Number(source[3])>new Date(Date.UTC(Number(source[1]),Number(source[2]),0)).getUTCDate() || Number(source[4])>23 || Number(source[5])>59 || Number(source[6] || 0)>59) return null;
          const date=new Date(raw);
          if (!Number.isFinite(date.getTime())) return null;
          const parts=projectFinanceBeijingParts(date);
          return parts.year*10000+parts.month*100+parts.day;
        }
        const match=raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
        if (!match) return null;
        const [,ys,ms,ds,hs="0",mins="0",ss="0"]=match;
        const y=Number(ys),m=Number(ms),d=Number(ds);
        if (y<1000 || m<1 || m>12 || d<1 || d>new Date(Date.UTC(y,m,0)).getUTCDate() || Number(hs)>23 || Number(mins)>59 || Number(ss)>59) return null;
        return y*10000+m*100+d;
      }
      function projectFinanceStatsPeriod(filter) {
        const year=Number(filter?.year),quarter=Number(filter?.quarter),month=Number(filter?.month),grain=filter?.grain;
        if (!Number.isInteger(year) || year<1000 || year>9999 || !["year","quarter","month"].includes(grain) ||
            (grain==="quarter" && (!Number.isInteger(quarter) || quarter<1 || quarter>4)) ||
            (grain==="month" && (!Number.isInteger(month) || month<1 || month>12))) return null;
        const first=grain==="year" ? 1 : grain==="quarter" ? (quarter-1)*3+1 : month;
        const span=grain==="year" ? 12 : grain==="quarter" ? 3 : 1;
        const next=first+span, last=next-1;
        const pad=value=>String(value).padStart(2,"0");
        return { start:year*10000+first*100+1,end:next>12 ? (year+1)*10000+101 : year*10000+next*100+1,
          label:grain==="year" ? `${year}年` : grain==="quarter" ? `${year}年第${quarter}季度` : `${year}年${month}月`,
          range:`${year}-${pad(first)}-01 至 ${year}-${pad(last)}-${pad(new Date(Date.UTC(year,last,0)).getUTCDate())}` };
      }
      function projectFinanceStatistics(filter) {
        if (!projectFinanceCanView()) return { forbidden:true };
        const period=projectFinanceStatsPeriod(filter);
        if (!period) return { invalidFilter:true };
        normalizeAllProjectLifecycles();
        const keys=["income","receipt","expense","teacher","management"];
        const zero=()=>Object.fromEntries(keys.map(key=>[key,0]));
        let invalid=false;
        const rows=[];
        projects.filter(project=>projectFinanceCanView(project)).forEach(project=>{
          const cents=zero(); let contributed=false;
          const add=(kind,amount,time)=>{
            const date=projectFinanceStatDateKey(time);
            if (date==null) { invalid=true; return; }
            if (date<period.start || date>=period.end) return;
            if (amount==null || amount==="" || !Number.isFinite(Number(amount)) || Number(amount)<0 || (kind!=="income" && Number(amount)<=0)) { invalid=true;return; }
            cents[kind]+=Math.round(Number(amount)*100); contributed=true;
          };
          add("income",projectPaymentTargetAmount(project),project.amountConfirmedAt);
          projectPaymentRecords(project).forEach(record=>add("receipt",record.amount,record.recordedAt));
          projectFinanceRecords(project).forEach(record=>{
            if (!["expense","teacher","management"].includes(record.kind)) { invalid=true; return; }
            if(record.kind==="expense") {
              const parts=record.allocations,seen=new Set();
              if(!Array.isArray(parts) || !parts.length || parts.some(part=>{
                if(!part.category || seen.has(part.category) || !Number.isFinite(Number(part.amount)) || Number(part.amount)<=0) return true;
                seen.add(part.category);return false;
              }) || parts.reduce((sum,a)=>sum+Math.round(Number(a.amount)*100),0)!==Math.round(Number(record.amount)*100)) { invalid=true;return; }
            }
            add(record.kind,record.amount,record.recordedAt);
          });
          if (contributed) rows.push({ project,cents });
        });
        if (invalid) return { period,invalid:true,rows:[],totals:Object.fromEntries([...keys,"spend"].map(key=>[key,null])) };
        const totals=zero();
        rows.sort((a,b)=>String(b.project.id).localeCompare(String(a.project.id)));
        rows.forEach(row=>{keys.forEach(key=>totals[key]+=row.cents[key]);row.amounts=Object.fromEntries(keys.map(key=>[key,row.cents[key]/100]));row.amounts.spend=(row.cents.expense+row.cents.teacher+row.cents.management)/100;});
        const amounts=Object.fromEntries(keys.map(key=>[key,totals[key]/100]));amounts.spend=(totals.expense+totals.teacher+totals.management)/100;
        return { period,rows,totals:amounts,invalid:false };
      }
      function projectFinanceWorkspaceTabs() {
        return `<div class="tabs finance-workspace-tabs" role="tablist" aria-label="项目财务视图">${[["projects","项目明细"],["statistics","收支统计"]].map(([value,label])=>`<button class="tab ${projectFinanceWorkspaceView===value ? "active" : ""}" type="button" role="tab" aria-selected="${projectFinanceWorkspaceView===value}" data-finance-workspace="${value}">${label}</button>`).join("")}</div>`;
      }
      function projectFinanceStatLines(filter) {
        const result=projectFinanceStatistics(filter);
        if(result.forbidden || result.invalid || !result.period) return [];
        const lines=[];
        result.rows.forEach(row=>projectFinanceRecords(row.project).forEach((record,index)=>{
          const date=projectFinanceStatDateKey(record.recordedAt);
          if(date<result.period.start || date>=result.period.end) return;
          const parts=record.kind==="teacher" ? [{category:"课酬费",amount:record.amount}] :
            record.kind==="management" ? [{category:"管理费",amount:record.amount}] :
            record.allocations || [];
          parts.forEach((part,partIndex)=>lines.push({project:row.project,record,index,partIndex,...part}));
        }));
        const timestamp=value=>Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value.trim().replace(" ","T")+(value.trim().length===10 ? "T00:00:00" : "")+"+08:00");
        return lines.sort((a,b)=>timestamp(b.record.recordedAt)-timestamp(a.record.recordedAt) ||
          b.project.id.localeCompare(a.project.id) || b.index-a.index || a.partIndex-b.partIndex);
      }
      function renderProjectFinanceStatistics() {
        if (!projectFinanceCanView()) return forbiddenPage("收支统计","当前没有项目财务查看权限。");
        const state=projectFinanceEnsureStats(),result=projectFinanceStatistics(state);
        const options=(count,current,suffix)=>Array.from({length:count},(_,index)=>`<option value="${index+1}" ${Number(current)===index+1 ? "selected" : ""}>${index+1}${suffix}</option>`).join("");
        const fields=`<div class="finance-stat-filters"><label class="filter-field"><span class="filter-label">统计周期</span><select class="input" id="financeStatsGrain">${[["year","年度"],["quarter","季度"],["month","月度"]].map(([value,label])=>`<option value="${value}" ${state.grain===value ? "selected" : ""}>${label}</option>`).join("")}</select></label><label class="filter-field"><span class="filter-label">年份</span><input class="input" id="financeStatsYear" type="number" min="1000" max="9999" step="1" value="${state.year}"></label>${state.grain==="quarter" ? `<label class="filter-field"><span class="filter-label">季度</span><select class="input" id="financeStatsQuarter">${options(4,state.quarter,"季度")}</select></label>` : ""}${state.grain==="month" ? `<label class="filter-field"><span class="filter-label">月份</span><select class="input" id="financeStatsMonth">${options(12,state.month,"月")}</select></label>` : ""}</div><div class="field-error" id="financeStatsError" role="status"></div>`;
        const period=`<div class="finance-stat-heading"><h3>${result.period.label}</h3><span class="panel-sub">${result.period.range} · 北京时间</span></div>`;
        const kpis=`<div class="finance-stat-kpis">${[["income","本期确认项目金额"],["receipt","本期实际回款"],["spend","本期实际支出"]].map(([key,label])=>`<section><span>${label}（万元）</span><strong>${formatProjectAmount(result.totals[key])}</strong></section>`).join("")}</div>`;
        const scope=`<div class="finance-stat-scope"><div>统计范围为金额已确认的已完成及有结算已中止项目。项目金额按二次确认生效时间，回款与支出按每笔系统登记时间归属，均为北京时间自然周期。</div><div>支出只计实际已支付或已扣费金额。本期确认金额与本期回款可能来自不同项目，不直接相减计算待回款或毛利润。</div></div>`;
        const lines=projectFinanceStatLines(state),category=state.category || "all",view=state.detailView || "projects";
        const categories=["课酬费",...projectExpenseCategories.filter(c=>c!=="其他"),"管理费","其他"];
        const sum=items=>projectFinanceSum(items);
        const amountFor=c=>sum(lines.filter(line=>line.category===c));
        const controls=`<div class="finance-stat-heading"><h3>实际支出分类<span class="panel-sub">（万元）</span></h3><button type="button" class="btn ${category==="all" ? "btn-primary" : ""}" aria-pressed="${category==="all"}" data-finance-category="all">全部支出</button></div><div class="finance-category-grid">${categories.map(c=>`<button type="button" class="finance-category ${category===c ? "active" : ""}" aria-pressed="${category===c}" data-finance-category="${escapeHtml(c)}"><span>${escapeHtml(c)}</span><strong>${result.invalid ? "—" : formatProjectAmount(amountFor(c))}</strong></button>`).join("")}</div>`;
        const tabs=`<div class="tabs finance-query-tabs" role="tablist" aria-label="统计明细">${[["projects","项目汇总"],["payments","支出流水"]].map(([value,label])=>`<button class="tab ${view===value ? "active" : ""}" role="tab" aria-selected="${view===value}" data-finance-stat-view="${value}">${label}</button>`).join("")}</div>`;
        const projectRows=result.rows.map(row=>`<tr><td><strong>${escapeHtml(row.project.name)}</strong><div class="list-sub">${escapeHtml(row.project.id)}</div></td><td>${escapeHtml(projectPaymentListCustomer(row.project))}</td>${["income","receipt","spend"].map(key=>`<td class="finance-numeric">${formatProjectAmount(row.amounts[key])}</td>`).join("")}<td><button class="link" type="button" data-project-finance="${escapeHtml(row.project.id)}">查看项目累计财务</button></td></tr>`).join("");
        const filtered=category==="all" ? lines : lines.filter(line=>line.category===category);
        const paymentRows=filtered.map(line=>`<tr><td>${escapeHtml(line.record.recordedAt)}</td><td>${escapeHtml(line.project.name)}<div class="list-sub">${escapeHtml(line.project.id)}</div></td><td>${escapeHtml(line.category)}</td><td class="finance-numeric">${projectFinanceMoney(line.amount)}</td><td>${escapeHtml(line.record.targetName || projectFinanceTargetName(line.project,line.record.kind,line.record))}</td><td>${projectFinanceVoucherHtml(line.record.vouchers)}</td><td>${escapeHtml(line.record.recordedBy || "—")}</td></tr>`).join("");
        const table=view==="projects" ?
          `<p class="finance-query-total">本期共 ${result.rows.length} 个项目 · 金额单位为万元。查看项目累计财务将展示全生命周期金额。</p><div class="table-wrap"><table class="project-table finance-query-table"><colgroup><col style="width:27%"><col style="width:20%"><col style="width:13%"><col style="width:12%"><col style="width:12%"><col style="width:16%"></colgroup><thead><tr><th>项目</th><th>客户公司</th><th>本期确认金额</th><th>本期回款</th><th>本期支出</th><th>操作</th></tr></thead><tbody>${projectRows || '<tr><td colspan="6"><div class="empty">本期暂无项目确认或收付登记</div></td></tr>'}</tbody></table></div>` :
          `<p class="finance-query-total">当前类别 · ${category==="all" ? "全部支出" : escapeHtml(category)} · ${filtered.length} 条分类明细 · 合计 ${projectFinanceMoney(sum(filtered))} 元。单笔多类按类别分行，共用凭证。</p><div class="table-wrap"><table class="project-table finance-query-table"><colgroup><col style="width:14%"><col style="width:23%"><col style="width:9%"><col style="width:11%"><col style="width:15%"><col style="width:18%"><col style="width:10%"></colgroup><thead><tr><th>登记时间</th><th>项目</th><th>类别</th><th>金额（元）</th><th>关联对象</th><th>凭证</th><th>登记人</th></tr></thead><tbody>${paymentRows || '<tr><td colspan="7"><div class="empty">当前周期及类别暂无支出记录</div></td></tr>'}</tbody></table></div>`;
        return `<div class="project-page project-finance-statistics">${pageHead("项目财务","按周期查看收支总额，按费用类别核对实际支付。","")}${projectFinanceWorkspaceTabs()}<section class="panel finance-stat-panel">${fields}${period}${kpis}${scope}${result.invalid ? '<p class="finance-stat-error" role="alert">存在无法归属周期或金额无效的数据，统计暂不可用。请核对项目确认时间及收付登记记录。</p>' : ""}${controls}${tabs}${result.invalid ? "" : table}</section></div>`;
      }
      function bindProjectFinanceStatisticsEvents() {
        document.querySelectorAll("[data-finance-category]").forEach(button=>button.onclick=()=>{
          if(!projectFinanceCanView()) return;
          const value=button.dataset.financeCategory;
          if(value!=="all" && !["课酬费",...projectExpenseCategories,"管理费"].includes(value)) return;
          const state=projectFinanceEnsureStats();
          projectFinanceStatsState={...state,category:value,detailView:"payments"};renderPage();
        });
        document.querySelectorAll("[data-finance-stat-view]").forEach(button=>button.onclick=()=>{
          if(!projectFinanceCanView() || !["projects","payments"].includes(button.dataset.financeStatView)) return;
          projectFinanceStatsState={...projectFinanceEnsureStats(),detailView:button.dataset.financeStatView};renderPage();
        });

        document.querySelectorAll("[data-finance-workspace]").forEach(button=>button.onclick=()=>{
          if (!projectFinanceCanView() || !["projects","statistics"].includes(button.dataset.financeWorkspace)) return;
          projectFinanceDetailId=null;projectFinanceWorkspaceView=button.dataset.financeWorkspace;renderPage();
        });
        [["#financeStatsGrain","grain"],["#financeStatsYear","year"],["#financeStatsQuarter","quarter"],["#financeStatsMonth","month"]].forEach(([selector,key])=>{
          const input=$(selector);
          if (!input) return;
          input.onchange=()=>{
            if (!projectFinanceCanView()) return;
            const state=projectFinanceEnsureStats(),next={...state,[key]:key==="grain" ? input.value : Number(input.value)};
            if ((key==="year" && !/^\d{4}$/.test(input.value)) || !projectFinanceStatsPeriod(next)) {
              const error=$("#financeStatsError");if(error)error.textContent="请选择有效周期，并输入四位年份（1000–9999）";
              return;
            }
            projectFinanceStatsState=next;renderPage();
          };
        });
      }
