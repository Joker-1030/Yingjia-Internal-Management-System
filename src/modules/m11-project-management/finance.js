      let projectFinanceDetailId = null;
      let projectFinanceTab = "overview";
      let projectFinanceGroups = { expense: "pending", teacher: "unconfirmed", management: "pending" };
      function resetProjectFinanceDetail() {
        projectFinanceTab = "overview";
        projectFinanceGroups = { expense: "pending", teacher: "unconfirmed", management: "pending" };
      }
      const projectFinanceKinds = { expense: "报销支付", teacher: "课酬支付", management: "管理费支付/扣费" };
      function projectFinanceActorActive() {
        if (!currentUser || currentUser.disabled) return false;
        const employee = employees.find(item => item.code === currentUser.employeeCode);
        return (!employee && currentUser.fullAccess) || Boolean(employee && employee.status === "在职" && employee.accountStatus === "启用");
      }
      function projectFinanceCanView(project = null) {
        return Boolean(projectFinanceActorActive() && canAccessPage("project-payments") && (!project || (
          !isProjectDeleted(project) && projectIsVisibleToCurrentUser(project) && projectAmountConfirmationComplete(project) &&
          projectPaymentTargetAmount(project) != null && (project.stage === "已完成" || (project.stage === "已中止" && project.terminationInvolvesSettlement))
        )));
      }
      function projectFinanceCanWrite(project) {
        return Boolean(project && projectFinanceCanView(project) && hasOperationPermission("projects.finance-record"));
      }
      function projectFinanceRecords(project) { return Array.isArray(project?.financePayments) ? project.financePayments : []; }
      function projectFinanceSum(records) { return records.reduce((cents, item) => cents + Math.round(Number(item.amount || 0) * 100), 0) / 100; }
      function projectFinancePaid(project, kind, target = null) {
        return projectFinanceSum(projectFinanceRecords(project).filter(item => item.kind === kind && (!target ||
          (kind === "expense" ? String(item.approvalId) === String(target.approvalId) : item.teacherId === target.teacherId && item.role === target.role))));
      }
      function projectFinanceProfit(project) {
        const income = projectPaymentTargetAmount(project);
        return income == null ? null : round2(income - projectFinanceSum(projectFinanceRecords(project)));
      }
      function projectFinanceManagementTotal(project) {
        const income = projectPaymentTargetAmount(project), checkout = projectFinalSettlementAmount(project);
        if (income == null || checkout == null || !Number.isFinite(Number(checkout))) return null;
        return Number(checkout) < 0 || Number(checkout) > income ? null : project.cooperation === "走账合作" ? round2(income - Number(checkout)) : 0;
      }
      function projectFinanceExpenseApprovals(project) {
        return approvals.filter(item => item.templateKey === "project-expense" && item.status === "approved" &&
          String(item.formData?.projectId || item.targetId) === String(project.id));
      }
      function projectFinanceExpenseAmount(approval) {
        if (Array.isArray(approval?.formData?.expenseItems) && approval.formData.expenseItems.length)
          return projectFinanceSum(approval.formData.expenseItems);
        const value = approval?.formData?.totalAmount ?? approval?.formData?.amount;
        return value != null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
      }
      function projectFinanceExpenseBudgets(project, target) {
        const approval=projectFinanceExpenseApprovals(project).find(a=>String(a.id)===String(target.approvalId));
        const budgets=new Map();
        for(const item of approval?.formData?.expenseItems || []) budgets.set(item.category,(budgets.get(item.category)||0)+Math.round(Number(item.amount)*100));
        return [...budgets].map(([category,cents])=>{
          const paid=projectFinanceRecords(project).filter(r=>r.kind==="expense" && String(r.approvalId)===String(target.approvalId))
            .flatMap(r=>r.allocations || []).filter(a=>a.category===category).reduce((sum,a)=>sum+Math.round(Number(a.amount)*100),0);
          return {category,remaining:Math.max(0,cents-paid)/100};
        });
      }
      function projectFinanceTeachers(project) {
        if (!projectFinanceCanView(project)) return [];
        const rows = [];
        const add = (teacherId, role, days) => {
          const existing = rows.find(row => row.teacherId === teacherId && row.role === role);
          if (existing) existing.days += Number(days || 0);
          else rows.push({ teacherId, role, days: Number(days || 0) });
        };
        const independent = project.type === "培训项目" && project.resourceType === "独立项目" && project.courses?.length;
        if (independent) project.courses.forEach(course => {
          const days = naturalDayCount(course.startTime || project.startTime, course.endTime || project.endTime);
          (course.teacherAssignments?.lecturers || []).forEach(id => add(id, "主讲", days));
        });
        [["lecturers", "主讲"], ["assistantLecturers", "辅训"], ["teachingAssistants", "助教"]].forEach(([slot, role]) => {
          if (independent && slot === "lecturers") return;
          (project.teacherAssignments?.[slot] || []).forEach(id => add(id, role, project.days));
        });
        return rows.map(row => ({ ...row, teacher: teacherById(row.teacherId) }));
      }
      function projectFinanceDefaultTeacherChannel(teacher) {
        if (teacher?.type === "内部") return "";
        const channels = teacher?.channels || [];
        return channels.find(channel => channel.kind === "personal")?.id || (channels.length === 1 ? channels[0].id : "");
      }
      function projectFinanceTeacherReference(row, channelId = "") {
        const teacher = row?.teacher;
        const channel = teacher?.type === "内部" ? null : teacher?.channels?.find(item => item.id === channelId);
        const fee = teacher?.type === "内部" ? teacherPriceValue(teacher,row.role) : channel?.roleFees?.[row.role]?.reference?.fee;
        const daily = fee != null && fee !== "" && Number.isFinite(Number(fee)) && Number(fee) >= 0 ? Number(fee) : null;
        return { daily, calculated: daily == null || !(row.days > 0) ? null : round2(daily * row.days),
          channelName: teacher?.type === "内部" ? "内部结算" : channel ? (channel.kind === "personal" ? "个人渠道" : channel.agencyName) : "未选择渠道" };
      }
      function projectFinanceTeacherConfirmation(project, target) {
        return (project.teacherFeeConfirmations || []).find(item => item.teacherId === target.teacherId && item.role === target.role);
      }
      function projectFinanceLimit(project, kind, target = {}) {
        if (kind === "expense") {
          const approval = projectFinanceExpenseApprovals(project).find(item => String(item.id) === String(target.approvalId));
          return approval ? projectFinanceExpenseAmount(approval) : null;
        }
        if (kind === "teacher") {
          const belongs = projectFinanceTeachers(project).some(row => row.teacherId === target.teacherId && row.role === target.role);
          const confirmed = belongs && projectFinanceTeacherConfirmation(project, target);
          return confirmed ? confirmed.amount : null;
        }
        return kind === "management" ? projectFinanceManagementTotal(project) : null;
      }
      function projectFinanceRemaining(project, kind, target = {}) {
        const total = projectFinanceLimit(project, kind, target);
        return total == null ? null : Math.max(0, round2(total - projectFinancePaid(project, kind, target)));
      }
      function projectFinanceMoney(value) { return value == null ? "—" : Number(value).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
      function projectFinancePaymentButton(project, kind, target = {}) {
        const remaining = projectFinanceRemaining(project, kind, target);
        if (!projectFinanceCanWrite(project) || remaining == null || remaining <= 0) return "";
        return `<button class="btn" type="button" data-finance-pay="${kind}" data-finance-approval="${escapeHtml(String(target.approvalId || ""))}" data-finance-teacher="${escapeHtml(target.teacherId || "")}" data-finance-role="${escapeHtml(target.role || "")}">登记${projectFinanceKinds[kind]}</button>`;
      }
      function projectFinanceVoucherHtml(files) {
        if (!hasAttachmentPermission("attachment_view")) return "无凭证查看权限";
        return (files || []).map(file => hasAttachmentPermission("attachment_download") && file.url?.startsWith("blob:")
          ? `<a class="link" href="${escapeHtml(file.url)}" target="_blank" rel="noopener">${escapeHtml(file.name)}</a>` : escapeHtml(file.name)).join("、") || "—";
      }
      function projectFinanceHistory(project, kind) {
        const records = kind === "receipt" ? projectPaymentRecords(project) : projectFinanceRecords(project).filter(item => item.kind === kind);
        if (!records.length) return `<div class="empty">${kind === "receipt" ? "暂无回款记录" : "暂无支付记录"}</div>`;
        return `<div class="table-wrap"><table><thead><tr><th>登记时间</th><th>关联对象</th><th>金额（元）</th><th>凭证</th><th>登记人</th><th>备注</th></tr></thead><tbody>${[...records].reverse().map(item => `<tr><td>${escapeHtml(item.recordedAt || "—")}</td><td>${escapeHtml(item.targetName || "项目回款")}</td><td>${projectFinanceMoney(item.amount)}${item.allocations ? `<div class="list-sub">${item.allocations.map(a=>escapeHtml(a.category)+" "+projectFinanceMoney(a.amount)).join("、")}</div>` : ""}</td><td>${projectFinanceVoucherHtml(item.vouchers)}</td><td>${escapeHtml(item.recordedBy || "—")}</td><td>${escapeHtml(item.note || "—")}</td></tr>`).join("")}</tbody></table></div>`;
      }
      function projectFinanceSummary(project) {
        const group = (title, items) => `<section class="finance-overview-block"><h3>${title}<span>万元</span></h3><dl>${items.map(([label,value])=>`<div><dt>${label}</dt><dd>${formatProjectAmount(value)}</dd></div>`).join("")}</dl></section>`;
        return `<div class="finance-profit-strip"><div><span>当前毛利润（万元）</span><strong class="${projectFinanceProfit(project)<0 ? "finance-negative" : ""}">${formatProjectAmount(projectFinanceProfit(project))}</strong></div><p>全生命周期累计 · 二次确认项目金额减已支付支出</p></div><div class="finance-overview-grid">${group("收款概况",[["二次确认项目金额",projectPaymentTargetAmount(project)],["累计已回款",projectPaymentReceivedAmount(project)],["剩余待回款",projectPaymentRemainingAmount(project)]])}${group("已支付支出",[["报销",projectFinancePaid(project,"expense")],["老师课酬",projectFinancePaid(project,"teacher")],["管理费支付/扣费",projectFinancePaid(project,"management")]])}</div>`;
      }
      function projectFinanceTabs(items, active, kind = "") {
        return `<div class="tabs ${kind ? "finance-status-tabs" : "finance-business-tabs"}" role="tablist" aria-label="${kind ? "处理分组" : "财务业务"}">${items.map(([value,label])=>`<button class="tab ${active===value ? "active" : ""}" type="button" role="tab" aria-selected="${active===value}" ${kind ? `data-finance-group="${value}" data-finance-kind="${kind}"` : `data-finance-tab="${value}"`}>${label}</button>`).join("")}</div>`;
      }
      function projectFinanceTable(headers, rows, empty) {
        return rows ? `<div class="table-wrap"><table><thead><tr>${headers.map(label=>`<th>${label}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="empty finance-empty">${empty}</div>`;
      }
      function projectFinanceLocalAmounts(items) {
        return `<div class="finance-local-amounts">${items.map(([label,value])=>`<div><span>${label}（元）</span><strong>${projectFinanceMoney(value)}</strong></div>`).join("")}</div>`;
      }
      function projectFinanceExpenseContent(project) {
        const group = projectFinanceGroups.expense;
        const tabs = projectFinanceTabs([["pending","待支付"],["settled","已付清"],["records","支付记录"]],group,"expense");
        if (group === "records") return tabs+projectFinanceHistory(project,"expense");
        const rows = projectFinanceExpenseApprovals(project).filter(approval => {
          const remaining=projectFinanceRemaining(project,"expense",{approvalId:approval.id});
          return group === "settled" ? remaining === 0 : remaining > 0;
        }).map(approval=>{
          const target={approvalId:approval.id};
          return `<tr><td>${escapeHtml(approval.code)}</td><td>${escapeHtml(approval.applicant || "—")}</td><td>${projectFinanceMoney(projectFinanceExpenseAmount(approval))}</td><td>${projectFinanceMoney(projectFinancePaid(project,"expense",target))}</td><td>${projectFinanceMoney(projectFinanceRemaining(project,"expense",target))}</td>${group === "pending" ? `<td>${projectFinancePaymentButton(project,"expense",target) || "—"}</td>` : ""}</tr>`;
        }).join("");
        return tabs+projectFinanceTable(["报销审批单","申请人","审批金额（元）","已支付（元）","剩余待付（元）",...(group === "pending" ? ["操作"] : [])],rows,group === "pending" ? "暂无待支付报销单" : "暂无已付清报销单");
      }
      function projectFinanceTeacherContent(project) {
        const group=projectFinanceGroups.teacher;
        const tabs=projectFinanceTabs([["unconfirmed","待确认"],["pending","待支付"],["settled","已付清"],["records","支付记录"]],group,"teacher");
        if(group === "records") return tabs+projectFinanceHistory(project,"teacher");
        const rows=projectFinanceTeachers(project).filter(row=>{
          const confirmed=projectFinanceTeacherConfirmation(project,row);
          if(group === "unconfirmed") return !confirmed;
          const remaining=confirmed && projectFinanceRemaining(project,"teacher",row);
          return Boolean(confirmed) && (group === "settled" ? remaining===0 : remaining>0);
        }).map(row=>{
          const name=escapeHtml(row.teacher ? teacherName(row.teacher) : row.teacherId);
          if(group === "unconfirmed" && row.teacher?.type==="内部" && (!canWriteTeacherPrices() || teacherPriceValue(row.teacher,row.role)==null)) {
            const action=canWriteTeacherPrices()?`<button class="link" data-fill-price="${escapeHtml(row.teacherId)}">补齐结算价</button>`:"—";
            return `<tr><td>${name}</td><td>${row.role}</td><td>${row.days}</td><td>${action}</td></tr>`;
          }
          if(group === "unconfirmed") return `<tr><td>${name}</td><td>${row.role}</td><td>${row.days}</td><td>${projectFinanceCanWrite(project) ? `<button class="btn" data-finance-confirm="${escapeHtml(row.teacherId)}" data-finance-role="${row.role}">确认课酬</button>` : "—"}</td></tr>`;
          const confirmed=projectFinanceTeacherConfirmation(project,row);
          const view=row.teacher?.type==="内部" && !canReadTeacherPrices() ? "" : `<button class="link" type="button" data-finance-view-confirmation="${escapeHtml(row.teacherId)}" data-finance-role="${row.role}">查看确认记录</button>`;
          return `<tr><td>${name}</td><td>${row.role}</td><td>${escapeHtml(confirmed.channelName)}</td><td>${projectFinanceMoney(confirmed.amount)}</td><td>${projectFinanceMoney(projectFinancePaid(project,"teacher",row))}</td><td>${projectFinanceMoney(projectFinanceRemaining(project,"teacher",row))}</td><td><div class="page-actions">${view}${group === "pending" ? projectFinancePaymentButton(project,"teacher",row) : ""}</div></td></tr>`;
        }).join("");
        const headers=group === "unconfirmed" ? ["老师","授课角色","计费天数","操作"] : ["老师","授课角色","合作渠道","确认课酬（元）","已支付（元）","剩余待付（元）","操作"];
        return tabs+projectFinanceTable(headers,rows,group === "unconfirmed" ? "暂无待确认课酬" : group === "pending" ? "暂无待支付课酬" : "暂无已付清课酬");
      }
      function projectFinanceManagementContent(project) {
        const group=projectFinanceGroups.management;
        const tabs=projectFinanceTabs([["pending","待支付"],["records","支付记录"]],group,"management");
        if(group === "records") return tabs+projectFinanceHistory(project,"management");
        const total=projectFinanceManagementTotal(project), paid=projectFinancePaid(project,"management"),remaining=projectFinanceRemaining(project,"management");
        return tabs+projectFinanceLocalAmounts([["管理费总额",total],["已支付/扣费",paid],["剩余待付",remaining]])+`<div class="finance-register-action">${projectFinancePaymentButton(project,"management") || `<span class="panel-sub">${remaining===0 ? "当前无待支付管理费" : "当前无可用支付操作"}</span>`}</div>`;
      }
      function renderProjectFinanceDetail(project) {
        if(!project || !projectFinanceCanView(project)) return forbiddenPage("项目财务","当前无权查看该项目财务，或项目金额尚未生效。");
        let content;
        if(projectFinanceTab === "expense") content=projectFinanceExpenseContent(project);
        else if(projectFinanceTab === "teacher") content=projectFinanceTeacherContent(project);
        else if(projectFinanceTab === "management") content=projectFinanceManagementContent(project);
        else if(projectFinanceTab === "receipt") content=projectFinanceLocalAmounts([["待回款总额",projectPaymentTargetAmount(project)],["累计已回款",projectPaymentReceivedAmount(project)],["剩余待回款",projectPaymentRemainingAmount(project)]])+`<div class="project-finance-section-head"><h3>回款记录</h3>${canRegisterProjectPayment(project) ? `<button class="btn btn-primary" data-project-payment="${escapeHtml(project.id)}">登记回款</button>` : ""}</div>`+projectFinanceHistory(project,"receipt");
        else content=projectFinanceSummary(project);
        const tabs=projectFinanceTabs([["overview","财务概况"],["receipt","项目回款"],["expense","报销支付"],["teacher","老师课酬"],["management","管理费"]],projectFinanceTab);
        return `<div class="project-page project-finance-detail">${pageHead(`${escapeHtml(project.name)} · 项目财务`,`${escapeHtml(project.id)} · ${escapeHtml(projectPaymentListCustomer(project))}`,`<button class="btn" id="backToProjectFinance">${projectFinanceWorkspaceView === "statistics" ? "返回收支统计" : "返回财务列表"}</button>`)}<section class="panel project-finance-workspace">${tabs}<div class="finance-workspace-body" data-finance-active="${projectFinanceTab}">${content}</div></section></div>`;
      }
