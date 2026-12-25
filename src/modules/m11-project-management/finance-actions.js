      function projectFinanceSignature(project) {
        return JSON.stringify([project.stage, project.finalProjectAmount, projectFinalSettlementAmount(project), project.terminationInvolvesSettlement,
          projectFinanceRecords(project), project.teacherFeeConfirmations || [], projectFinanceTeachers(project).map(row => [row.teacherId, row.role, row.days]),
          projectFinanceExpenseApprovals(project).map(item => [item.id, item.status, item.formData])]);
      }
      function projectFinancePaymentContext(project, kind, target = {}) {
        if (!projectFinanceCanWrite(project) || !projectFinanceKinds[kind] || !(projectFinanceRemaining(project, kind, target) > 0)) return null;
        return { projectId: project.id, kind, target: { ...target }, actor: currentUser, signature: projectFinanceSignature(project), used: false };
      }
      function projectFinanceTargetName(project, kind, target) {
        if (kind === "expense") return projectFinanceExpenseApprovals(project).find(item => String(item.id) === String(target.approvalId))?.code || "报销单";
        if (kind === "teacher") {
          const teacher = teacherById(target.teacherId);
          return `${teacher ? teacherName(teacher) : target.teacherId} · ${target.role}`;
        }
        return "项目管理费";
      }
      function projectFinanceSubmitPayment(context, rawAmount, files, note = "", allocations = null) {
        const project = context && projectById(context.projectId);
        if (!context || context.used || context.actor !== currentUser || !project || !projectFinanceCanWrite(project) ||
            context.signature !== projectFinanceSignature(project)) return "项目或支付信息已变化，请重新打开登记";
        const amount = parseYuanMoney(rawAmount), remaining = projectFinanceRemaining(project, context.kind, context.target);
        if (!Number.isFinite(amount) || amount <= 0 || remaining == null || Math.round(amount * 100) > Math.round(remaining * 100))
          return `请输入大于0且不超过${projectFinanceMoney(remaining)}元的支付金额`;
        if(context.kind==="expense") {
          const budgets=projectFinanceExpenseBudgets(project,context.target);
          if(!Array.isArray(allocations) || !allocations.length) return "请填写本笔各类别支付金额";
          const seen=new Set();
          for(const item of allocations) {
            const budget=budgets.find(b=>b.category===item.category), value=parseYuanMoney(String(item.amount));
            if(!budget || seen.has(item.category) || !Number.isFinite(value) || value<=0 || Math.round(value*100)>Math.round(budget.remaining*100))
              return "费用类别无效或金额超过该类别剩余额度";
            seen.add(item.category);
          }
          if(allocations.reduce((sum,a)=>sum+Math.round(Number(a.amount)*100),0)!==Math.round(amount*100)) return "分类金额与支付合计不一致";
        }
        const error = validateAttachmentFiles(files, true);
        if (error) return error;
        const targetName = projectFinanceTargetName(project, context.kind, context.target);
        const record = { ...(context.kind==="expense" ? { allocations:allocations.map(a=>({category:a.category,amount:Number(a.amount)})) } : {}), kind: context.kind, ...context.target, targetName, amount, note: String(note).trim(),
          vouchers: Array.from(files).map(file => ({ name: file.name, size: file.size, kind: amountConfirmationFileKind(file),
            ...(typeof Blob !== "undefined" && file instanceof Blob ? { url: URL.createObjectURL(file) } : {}) })),
          recordedBy: currentUser.name, recordedAt: projectNow() };
        project.financePayments = [...projectFinanceRecords(project), record];
        context.used = true;
        return "";
      }
      function openProjectFinancePayment(projectId, kind, target = {}) {
        const project = projectById(projectId), context = project && projectFinancePaymentContext(project, kind, target);
        if (!context) return toast("当前无可登记的支付额度，或没有登记权限");
        let files = [];
        const targetName = projectFinanceTargetName(project, kind, target);
        const budgets=kind==="expense" ? projectFinanceExpenseBudgets(project,target) : [];
        const categoryInputs=kind==="expense" ? `<div class="finance-allocation-fields">${budgets.map((b,index)=>`<div class="form-group"><label class="form-label" for="financeAllocation${index}">${escapeHtml(b.category)}（元） · 剩余 ${projectFinanceMoney(b.remaining)}</label><input class="input" id="financeAllocation${index}" data-finance-allocation="${index}" type="number" min="0" max="${b.remaining}" step="0.01" placeholder="本笔支付金额"></div>`).join("")}</div><p class="panel-sub">本笔不支付的类别留空，分类金额自动合计，共用本笔凭证。</p>` : "";
        openModal(`<div class="modal-head"><div class="modal-title">登记${projectFinanceKinds[kind]}</div><button class="icon-btn close" data-close>×</button></div><form id="projectFinancePaymentForm"><div class="modal-body"><p>${escapeHtml(project.name)} · ${escapeHtml(targetName)}</p><div class="form-group"><label class="form-label">剩余可支付金额（元）</label><strong>${projectFinanceMoney(projectFinanceRemaining(project, kind, target))}</strong></div>${categoryInputs}<div class="form-group"><label class="form-label" for="financePaymentAmount"><span class="required-marker">*</span>${kind==="expense" ? "本笔支付合计（元）" : "本次支付/扣费金额（元）"}</label><input class="input" id="financePaymentAmount" ${kind==="expense" ? "readonly" : ""} type="number" step="0.01" min="0.01" required></div><div class="form-group"><label class="form-label" for="financePaymentVouchers"><span class="required-marker">*</span>支付/扣费凭证</label><input class="input" id="financePaymentVouchers" type="file" multiple accept=".jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"><div class="panel-sub" id="financeVoucherNames">未选择凭证</div></div><div class="form-group"><label class="form-label" for="financePaymentNote">备注（选填）</label><textarea class="input" id="financePaymentNote" rows="3"></textarea></div><div class="field-error" id="financePaymentError"></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">保存支付登记</button></div></form>`);
        const form = $("#projectFinancePaymentForm");
        const collectAllocations=()=>budgets.map((b,index)=>({category:b.category,amount:$("#financeAllocation"+index).value})).filter(a=>a.amount!=="");
        budgets.forEach((b,index)=>$("#financeAllocation"+index).oninput=()=>{
          const values=collectAllocations();
          const sum=values.reduce((c,a)=>c+Math.round(Number(a.amount)*100),0);
          $("#financePaymentAmount").value=Number.isFinite(sum) ? (sum/100).toFixed(2) : "";
        });

        $("#financePaymentVouchers").onchange = event => {
          files = Array.from(event.target.files || []);
          $("#financeVoucherNames").textContent = files.map(file => file.name).join("、") || "未选择凭证";
        };
        form.onsubmit = event => {
          event.preventDefault();
          if ($("#projectFinancePaymentForm") !== form || !form.isConnected) return;
          const error = projectFinanceSubmitPayment(context, $("#financePaymentAmount").value, files, $("#financePaymentNote").value, kind==="expense" ? collectAllocations().filter(a=>Number(a.amount)!==0) : null);
          if (error) return $("#financePaymentError").textContent = error;
          projectFinanceTab = kind;
          projectFinanceGroups[kind] = "records";
          closeOverlay(); renderPage(); toast("支付登记已保存");
        };
      }
      function projectFinanceConfirmationContext(project, row, channelId) {
        if (!projectFinanceCanWrite(project) || !row || projectFinanceTeacherConfirmation(project, row)) return null;
        if (row.teacher?.type==="内部" && (!canWriteTeacherPrices() || teacherPriceValue(row.teacher,row.role)==null)) return null;
        if (row.teacher?.type !== "内部" && !row.teacher?.channels?.some(item => item.id === channelId)) return null;
        return { projectId: project.id, teacherId: row.teacherId, role: row.role, channelId,
          actor: currentUser, signature: projectFinanceSignature(project), reference: JSON.stringify([row.days, row.teacher?.roleFees, row.teacher?.channels]), used: false };
      }
      function projectFinanceConfirmTeacher(context, rawAmount) {
        const project = context && projectById(context.projectId);
        const row = project && projectFinanceTeachers(project).find(item => item.teacherId === context.teacherId && item.role === context.role);
        if (!context || context.used || context.actor !== currentUser || !project || !projectFinanceCanWrite(project) || !row ||
            projectFinanceTeacherConfirmation(project, row) || context.signature !== projectFinanceSignature(project) ||
            context.reference !== JSON.stringify([row.days, row.teacher?.roleFees, row.teacher?.channels])) return "项目、老师或参考课酬已变化，请重新确认";
        if (row.teacher?.type !== "内部" && !row.teacher?.channels?.some(item => item.id === context.channelId)) return "请选择有效合作渠道";
        if (row.teacher?.type==="内部" && (!canWriteTeacherPrices() || teacherPriceValue(row.teacher,row.role)==null)) return "请先由财务补齐对应授课类型的内部结算价";
        const amount = parseYuanMoney(rawAmount);
        if (!Number.isFinite(amount) || amount < 0) return "请填写不小于0的最终课酬金额，最多6位整数及2位小数";
        const reference = projectFinanceTeacherReference(row, context.channelId);
        const confirmation = { teacherId: row.teacherId, role: row.role, channelId: context.channelId,
          ...reference, days: row.days, amount, confirmedBy: currentUser.name, confirmedAt: projectNow() };
        project.teacherFeeConfirmations = [...(project.teacherFeeConfirmations || []), confirmation];
        context.used = true;
        return "";
      }
      function openProjectFinanceTeacher(projectId, rowIndex) {
        const project = projectById(projectId), row = project && projectFinanceTeachers(project)[Number(rowIndex)];
        if (!row || !projectFinanceCanWrite(project) || projectFinanceTeacherConfirmation(project, row)) return;
        const teacher = row.teacher, external = teacher?.type !== "内部";
        if (!external && !canWriteTeacherPrices()) return;
        if (!external && teacherPriceValue(teacher,row.role)==null) return openTeacherPriceEditor(teacher.id);
        let context = null;
        openModal(`<div class="modal-head"><div class="modal-title">确认老师课酬</div><button class="icon-btn close" data-close>×</button></div><form id="projectFinanceTeacherForm"><div class="modal-body"><p>${escapeHtml(teacher ? teacherName(teacher) : row.teacherId)} · ${row.role}</p>${external ? `<div class="form-group"><label class="form-label" for="financeTeacherChannel"><span class="required-marker">*</span>合作渠道</label><select class="input" id="financeTeacherChannel"><option value="">请选择渠道</option>${(teacher?.channels || []).map(channel => `<option value="${escapeHtml(channel.id)}">${escapeHtml(channel.kind === "personal" ? "个人渠道" : channel.agencyName)}</option>`).join("")}</select></div>` : ""}<div class="detail-grid"><div class="detail-item"><label>参考课酬（元/天）</label><div id="financeTeacherDaily">—</div></div><div class="detail-item"><label>计费天数</label><div>${row.days}</div></div><div class="detail-item"><label>系统计算课酬（元）</label><div id="financeTeacherCalculated">—</div></div></div><div class="form-group"><label class="form-label" for="financeTeacherAmount"><span class="required-marker">*</span>最终确认课酬（元）</label><input class="input" id="financeTeacherAmount" type="number" min="0" step="0.01" required></div><div class="field-error" id="financeTeacherError"></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">确认课酬</button></div></form>`);
        const form = $("#projectFinanceTeacherForm");
        const refresh = () => {
          const channelId = external ? $("#financeTeacherChannel").value : "";
          context = projectFinanceConfirmationContext(project, row, channelId);
          const reference = projectFinanceTeacherReference(row, channelId);
          $("#financeTeacherDaily").textContent = projectFinanceMoney(reference.daily);
          $("#financeTeacherCalculated").textContent = projectFinanceMoney(reference.calculated);
          $("#financeTeacherAmount").value = reference.calculated == null ? "" : reference.calculated.toFixed(2);
        };
        if (external) {
          $("#financeTeacherChannel").value = projectFinanceDefaultTeacherChannel(teacher);
          $("#financeTeacherChannel").onchange = refresh;
        }
        refresh();
        form.onsubmit = event => {
          event.preventDefault();
          if ($("#projectFinanceTeacherForm") !== form || !form.isConnected) return;
          const error = context ? projectFinanceConfirmTeacher(context, $("#financeTeacherAmount").value) : "请选择有效合作渠道";
          if (error) return $("#financeTeacherError").textContent = error;
          projectFinanceTab = "teacher";
          projectFinanceGroups.teacher = projectFinanceRemaining(project, "teacher", row) === 0 ? "settled" : "pending";
          closeOverlay(); renderPage(); toast("老师课酬已确认");
        };
      }
      function openProjectFinanceConfirmation(projectId, teacherId, role) {
        const project = projectById(projectId);
        if (!project || !projectFinanceCanView(project)) return;
        const confirmed = projectFinanceTeacherConfirmation(project, { teacherId, role });
        if (!confirmed) return;
        const teacher = teacherById(teacherId);
        if ((teacher?.type==="内部" || confirmed.channelName==="内部结算") && !canReadTeacherPrices()) return;
        const fields = [["老师", teacher ? teacherName(teacher) : teacherId], ["授课角色", confirmed.role], ["合作渠道", confirmed.channelName],
          ["参考课酬（元/天）", projectFinanceMoney(confirmed.daily)], ["计费天数", confirmed.days],
          ["系统计算课酬（元）", projectFinanceMoney(confirmed.calculated)], ["最终确认课酬（元）", projectFinanceMoney(confirmed.amount)],
          ["确认人", confirmed.confirmedBy], ["确认时间", confirmed.confirmedAt]];
        openModal(`<div class="modal-head"><div class="modal-title">课酬确认记录</div><button class="icon-btn close" data-close>×</button></div><div class="modal-body"><div class="detail-grid">${fields.map(([label,value])=>`<div class="detail-item"><label>${label}</label><div>${escapeHtml(String(value ?? "—"))}</div></div>`).join("")}</div></div><div class="modal-foot"><button class="btn" type="button" data-close>关闭</button></div>`);
      }
      function bindProjectFinanceEvents() {
        bindProjectFinanceStatisticsEvents();
        document.querySelectorAll("[data-finance-view-confirmation]").forEach(button => button.onclick = () =>
          openProjectFinanceConfirmation(projectFinanceDetailId, button.dataset.financeViewConfirmation, button.dataset.financeRole));
        document.querySelectorAll("[data-project-finance]").forEach(button => button.onclick = () => {
          const project = projectById(button.dataset.projectFinance);
          if (!project || !projectFinanceCanView(project)) return;
          if (currentPage !== "project-payments") projectFinanceWorkspaceView = "projects";
          resetProjectFinanceDetail();
          projectFinanceDetailId = project.id; currentPage = "project-payments";
          window.history.replaceState(null, "", "#project-payments"); renderNav(); renderPage();
        });
        const back = $("#backToProjectFinance");
        if (back) back.onclick = () => { projectFinanceDetailId = null; renderPage(); };
        document.querySelectorAll("[data-finance-tab]").forEach(button => button.onclick = () => {
          if (!projectFinanceCanView(projectById(projectFinanceDetailId)) || !["overview","receipt","expense","teacher","management"].includes(button.dataset.financeTab)) return;
          projectFinanceTab = button.dataset.financeTab; renderPage();
        });
        document.querySelectorAll("[data-finance-group]").forEach(button => button.onclick = () => {
          const kind=button.dataset.financeKind, group=button.dataset.financeGroup;
          const allowed=kind === "teacher" ? ["unconfirmed","pending","settled","records"] : kind === "expense" ? ["pending","settled","records"] : kind === "management" ? ["pending","records"] : [];
          if (kind !== projectFinanceTab || !projectFinanceCanView(projectById(projectFinanceDetailId)) || !allowed.includes(group)) return;
          projectFinanceGroups[kind]=group; renderPage();
        });
        document.querySelectorAll("[data-finance-confirm]").forEach(button => button.onclick = () => {
          const project=projectById(projectFinanceDetailId);
          if (!project || !projectFinanceCanWrite(project)) return;
          const index=projectFinanceTeachers(project).findIndex(row=>row.teacherId === button.dataset.financeConfirm && row.role === button.dataset.financeRole);
          if (index<0) return toast("项目老师已变化，请刷新后重试");
          openProjectFinanceTeacher(project.id,index);
        });
        document.querySelectorAll("[data-finance-pay]").forEach(button => button.onclick = () => openProjectFinancePayment(projectFinanceDetailId, button.dataset.financePay,
          { approvalId: button.dataset.financeApproval || "", teacherId: button.dataset.financeTeacher || "", role: button.dataset.financeRole || "" }));
      }
