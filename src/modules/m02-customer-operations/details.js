      let selectedPersonDetailTab = "base";
      let selectedPersonTaskScope = "unfinished";
      function personDetailCanMaintain(person) {
        return !person.archived && canMaintainContact(person);
      }
      function bindPersonDetailInteractions(person) {
        document.querySelectorAll("#overlay [data-person-detail-tab]").forEach(
          (button) =>
            (button.onclick = () => {
              selectedPersonDetailTab = button.dataset.personDetailTab;
              renderPersonDetail(person);
            }),
        );
        document.querySelectorAll("#overlay [data-person-task-scope]").forEach(
          (button) =>
            (button.onclick = () => {
              selectedPersonTaskScope = button.dataset.personTaskScope;
              renderPersonDetail(person);
            }),
        );
      }
      function personTaskOrder(task) {
        if (task.status === "overdue") return 1;
        if (task.status === "pending" && task.due === DEMO_TODAY) return 2;
        if (
          task.status === "pending" &&
          task.due > DEMO_TODAY &&
          task.due <= addDays(DEMO_TODAY, 7)
        )
          return 3;
        if (task.status === "pending") return 4;
        if (task.status === "paused") return 5;
        return 7;
      }
      function personTaskEndTime(task) {
        return task.completedAt || task.closedAt || task.updatedAt || task.due || "";
      }
      function sortPersonTasks(left, right) {
        const orderDifference = personTaskOrder(left) - personTaskOrder(right);
        if (orderDifference) return orderDifference;
        if (personTaskOrder(left) === 7)
          return (
            personTaskEndTime(right).localeCompare(personTaskEndTime(left)) ||
            right.executionCode.localeCompare(left.executionCode)
          );
        return (
          left.due.localeCompare(right.due) ||
          left.executionCode.localeCompare(right.executionCode)
        );
      }
      function taskMatchesPersonIdentity(task, person) {
        if (task.personId != null)
          return String(task.personId) === String(person.id);
        if (task.person !== person.name) return false;
        const employmentCompanies = new Set([
          person.company,
          ...(person.employmentHistory || []).map((history) => history.company),
        ]);
        return employmentCompanies.has(task.company);
      }
      function renderPersonDetail(person, initial = false) {
        const personTasks = scopedTasks()
          .filter((task) => taskMatchesPersonIdentity(task, person))
          .sort(sortPersonTasks);
        const currentEmploymentTasks = personTasks.filter(
          (task) => task.company === person.company,
        );
        const activeTasks = currentEmploymentTasks.filter(
          (task) => !["done", "cancelled", "expired"].includes(task.status),
        );
        const records = scopedRecords()
          .filter(
            (record) =>
              record.person === person.name && record.company === person.company,
          )
          .sort((left, right) => right.date.localeCompare(left.date));
        const taskCounts = {
          overdue: activeTasks.filter((task) => task.status === "overdue").length,
          today: activeTasks.filter((task) => task.status === "pending" && task.due === DEMO_TODAY).length,
          next7: activeTasks.filter((task) => task.status === "pending" && task.due > DEMO_TODAY && task.due <= addDays(DEMO_TODAY, 7)).length,
          pending: activeTasks.filter((task) => task.status === "pending" && task.due > addDays(DEMO_TODAY, 7)).length,
          paused: activeTasks.filter((task) => task.status === "paused").length,
        };
        const taskRows = (rows) =>
          rows.map((task) => `<tr><td><strong>${task.executionCode}</strong></td><td>${task.company}</td><td>${taskDisplayType(task)}</td><td>${task.title}</td><td><span class="tag ${taskStatusTone(task)}">${taskStatusName(task.status, task)}</span></td><td>${task.due} 23:59:59</td><td>${task.status === "overdue" ? Math.max(dayDiff(task.due, DEMO_TODAY), 1) + " 天" : "—"}</td><td>${task.pm}</td><td>${task.status === "done" ? completionTypeName(task.completionType) : "待完成"}</td><td><button class="link" data-action="task-detail" data-id="${task.id}">详情</button></td></tr>`).join("");
        const tabs = [
          ["base", "基本信息"],
          ["employment", "当前任职"],
          ["history", "任职历史"],
          ["tasks", `维系任务 ${activeTasks.length}`],
          ["records", `维系记录 ${records.length}`],
          ["logs", "操作日志"],
        ];
        let content = "";
        if (selectedPersonDetailTab === "base") {
          content = `<div class="detail-grid"><div class="detail-item"><label>关键人编号</label><div>${person.code}</div></div><div class="detail-item"><label>状态</label><div><span class="tag ${person.archived ? "red" : "green"}">${person.archived ? "已停用" : "正常"}</span></div></div><div class="detail-item"><label>手机号</label><div>${person.phone}</div></div><div class="detail-item"><label>微信号</label><div>${person.wechat || "未填写"}</div></div><div class="detail-item"><label>邮箱</label><div>${person.email || "未填写"}</div></div><div class="detail-item"><label>性别</label><div>${person.gender || "未说明"}</div></div><div class="detail-item"><label>生日</label><div>${person.birthday || "未填写"}</div></div><div class="detail-item"><label>关键决策人</label><div>${person.decision ? "是" : "否"}</div></div><div class="detail-item full"><label>备注</label><div style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeMaintenanceMethodText(person.remark || "未填写")}</div></div><div class="detail-item"><label>最近维系</label><div>${person.last || "从未"}</div></div><div class="detail-item"><label>写入来源</label><div>${person.source === "import" ? "批量导入" : person.source === "system" ? "系统生成" : "手工录入"}</div></div><div class="detail-item"><label>创建时间</label><div>${person.createdAt || "待补录"}</div></div><div class="detail-item"><label>更新时间</label><div>${person.updatedAt}</div></div></div><div class="section-title">当前任务摘要</div><div class="metrics compact-metrics">${metric("当前逾期", taskCounts.overdue, "", "red")}${metric("今日到期", taskCounts.today, "", "orange")}${metric("未来 7 天", taskCounts.next7, "待执行", "yellow")}${metric("暂停中", taskCounts.paused, "", "blue")}</div><button class="btn" type="button" data-person-detail-tab="tasks">查看全部任务</button>`;
        }
        if (selectedPersonDetailTab === "employment")
          content = `<div class="detail-grid"><div class="detail-item full"><label>客户公司</label><div>${person.company}</div></div><div class="detail-item"><label>客户部门</label><div>${person.department}</div></div><div class="detail-item"><label>关键人岗位</label><div>${person.positionName}${person.positionId ? ` · ${person.positionId}` : ""}</div></div><div class="detail-item full"><label>分管内容</label><div style="white-space:pre-wrap;overflow-wrap:anywhere">${escapeMaintenanceMethodText(person.responsibilityText || "未填写")}</div></div><div class="detail-item"><label>职级</label><div>${person.level}</div></div><div class="detail-item"><label>任职生效日</label><div>${person.effectiveDate}</div></div><div class="detail-item"><label>当前负责人</label><div>${contactOwnerName(person)}</div></div></div>${person.pendingTransfer ? `<div class="role-note"><strong>待生效调岗</strong>：${person.pendingTransfer.targetCompany} / ${person.pendingTransfer.targetDepartment} / ${person.pendingTransfer.targetPositionName}，计划 ${person.pendingTransfer.effectiveDate} 生效；生效前当前任职继续有效。<div style="white-space:pre-wrap;overflow-wrap:anywhere">新分管内容：${escapeMaintenanceMethodText(person.pendingTransfer.targetResponsibilityText || "未填写")}</div></div>` : '<div class="role-note">变更公司、部门或岗位，请发起调岗。</div>'}`;
        if (selectedPersonDetailTab === "history")
          content = `<div class="timeline">${(person.employmentHistory || []).map((history) => `<div class="timeline-item is-done"><div class="timeline-title">${history.startDate || "历史"} 至 ${history.endDate}</div><div class="timeline-content">${history.company} / ${history.department} / ${history.positionName || history.title} / ${history.level || "职级快照"}<div style="white-space:pre-wrap;overflow-wrap:anywhere">分管内容：${escapeMaintenanceMethodText(history.responsibilityText || "未填写")}</div>原负责人 ${history.pm}</div></div>`).join("")}<div class="timeline-item is-current"><div class="timeline-title">${person.effectiveDate} 至今 · 当前任职</div><div class="timeline-content">${person.company} / ${person.department} / ${person.positionName} / ${person.level}<div style="white-space:pre-wrap;overflow-wrap:anywhere">分管内容：${escapeMaintenanceMethodText(person.responsibilityText || "未填写")}</div></div></div></div>`;
        if (selectedPersonDetailTab === "tasks") {
          const finishedTasks = personTasks.filter((task) => task.status === "done");
          const scopedTaskRows =
            selectedPersonTaskScope === "all"
              ? personTasks
              : selectedPersonTaskScope === "done"
                ? finishedTasks
                : activeTasks;
          content = `<div class="metrics compact-metrics">${metric("当前逾期", taskCounts.overdue, "", "red")}${metric("今日到期", taskCounts.today, "待执行", "orange")}${metric("未来 7 天", taskCounts.next7, "待执行", "yellow")}${metric("其他待执行", taskCounts.pending, "七天以后")}${metric("暂停中", taskCounts.paused, "", "blue")}</div><div class="tabs execution-tabs"><button class="tab ${selectedPersonTaskScope === "unfinished" ? "active" : ""}" type="button" data-person-task-scope="unfinished">未结束 <span class="tab-count">${activeTasks.length}</span></button><button class="tab ${selectedPersonTaskScope === "all" ? "active" : ""}" type="button" data-person-task-scope="all">全部 <span class="tab-count">${personTasks.length}</span></button><button class="tab ${selectedPersonTaskScope === "done" ? "active" : ""}" type="button" data-person-task-scope="done">已完成 <span class="tab-count">${finishedTasks.length}</span></button></div><div class="table-wrap"><table style="min-width:1200px"><thead><tr><th>任务执行记录编号</th><th>客户公司</th><th>任务类型</th><th>任务标题</th><th>状态</th><th>截止时间</th><th>逾期天数</th><th>执行人</th><th>完成认定</th><th>操作</th></tr></thead><tbody>${taskRows(scopedTaskRows) || '<tr><td colspan="10">当前范围暂无任务</td></tr>'}</tbody></table></div>`;
        }
        if (selectedPersonDetailTab === "records")
          content = `<div class="table-wrap"><table><thead><tr><th>记录编号</th><th>维系时间</th><th>方式</th><th>沟通摘要</th><th>维系人</th><th>关联任务</th><th>创建 / 更新时间</th><th>操作</th></tr></thead><tbody>${records.map((record) => { const linkedTask = tasks.find((task) => task.id === record.taskId); return `<tr><td>${maintenanceRecordCode(record)}</td><td>${record.maintenanceAt || record.date}</td><td>${record.method}${record.method === "其他" ? ` · ${escapeMaintenanceMethodText(record.otherMethod || "未说明")}` : ""}</td><td>${record.summary}</td><td>${record.pm}</td><td>${linkedTask?.executionCode || "未关联"}</td><td>${record.createdAt || record.date}<div class="list-sub">更新 ${record.updatedAt || record.createdAt || record.date}</div></td><td><button class="link" data-action="record-detail" data-id="${record.id}">详情</button></td></tr>`; }).join("") || '<tr><td colspan="8">暂无维系记录</td></tr>'}</tbody></table></div>`;
        if (selectedPersonDetailTab === "logs")
          content = '<div class="empty">暂无操作日志</div>';
        const html = `<div class="drawer-head"><div class="modal-title">关键人详情</div><button class="icon-btn close" data-close>×</button></div><div class="drawer-body"><div class="detail-hero"><div class="avatar">${person.name[0]}</div><div><div class="detail-name">${person.name} ${person.archived ? '<span class="tag red">已停用</span>' : contactHasOverdue(person) ? '<span class="tag red">当前逾期</span>' : '<span class="tag green">健康</span>'}</div></div></div><div class="tabs detail-tabs">${tabs.map(([key, label]) => `<button class="tab ${selectedPersonDetailTab === key ? "active" : ""}" type="button" data-person-detail-tab="${key}">${label}</button>`).join("")}</div><div class="person-detail-content">${content}</div></div><div class="drawer-foot"><button class="btn" data-close>关闭</button>${objectLifecycleActionHtml("contact", person.id)}${personDetailCanMaintain(person) ? `<button class="btn" data-action="edit-contact" data-id="${person.id}">编辑关键人</button>` : ""}${!person.archived && canTransferContact(person) ? `<button class="btn" data-action="transfer" data-id="${person.id}">调岗</button>` : ""}${!person.archived && canCreateMaintenanceForPerson(person) ? `<button class="btn btn-primary" data-action="new-record" data-id="${person.id}">新增记录</button>` : ""}</div>`;
        if (initial)
          openDrawer(html, () => bindPersonDetailInteractions(person));
        else renderDrawerLayer(html);
        bindPersonDetailInteractions(person);
      }
      function openPerson(id) {
        const person = contacts.find((item) => item.id === id);
        const company = customers.find((item) => item.name === person?.company);
        const canViewStoppedContact = Boolean(
          currentUser?.fullAccess && person?.archived && companyIsVisible(company),
        );
        if (
          !person ||
          (!canViewStoppedContact &&
            !scopedContacts().some((item) => item.id === id))
        )
          return toast("无权查看该关键人");
        selectedPersonDetailTab = "base";
        selectedPersonTaskScope = "unfinished";
        renderPersonDetail(person, true);
      }

      function genericAction(action, id, kind) {
        const actions = {
          "notification-center": openNotificationCenter,
          "go-imports": () => {
            currentPage = "imports";
            closeOverlay();
            renderNav();
            renderPage();
          },
          "go-archive": () => {
            currentPage = "archive";
            closeOverlay();
            renderNav();
            renderPage();
          },
          "download-template": downloadTemplate,
          "download-full-import-template": () => downloadTemplate("full"),
          "download-contact-import-template": () => downloadTemplate("contact"),
          "add-group": openGroupForm,
          "add-customer": () => openCustomerForm(),
          "edit-customer-parent": () => openCustomerForm(Number(id)),
          "go-customer-settings": () => {
            if (!hasPermission("settings"))
              return toast("当前账号无客户基础配置访问权限");
            currentPage = "settings";
            settingsSection = "groups";
            if (kind && id) {
              clearCustomerOrgInternalContext();
              selectedCustomerOrgNode = `${kind}:${id}`;
            }
            window.history.replaceState(null, "", "#settings");
            closeAllOverlays();
            renderNav();
            renderPage();
          },
          "edit-department-relation": () =>
            openCustomerDepartmentRelationForm(Number(id), kind),
          "add-contact": () => openContactForm(null, Number(id)),
          "edit-contact": () => openContactForm(Number(id)),
          transfer: () => openTransfer(Number(id)),
          "new-record": () => openRecord(Number(id)),
          "stop-object": () =>
            openStopObject(kind, kind === "group" ? String(id) : Number(id)),
          "task-detail": () => openTaskDetail(Number(id)),
          "task-theme-detail": () => openTaskThemeDetail(String(id)),
          "refresh-task-theme": () => refreshTaskThemeData(String(id)),
          "refresh-campaign-data": () => refreshCampaignData(Number(id)),
          "refresh-execution-list": () => {
            taskDataUpdatedAt = formatTaskUpdateTime(new Date());
            renderPage();
            toast("任务数据已更新");
          },
          "change-task": () => openTaskChange(Number(id)),
          "new-campaign": () => openCampaign(),
          "edit-campaign": () => openCampaign(Number(id)),
          "campaign-detail": () => openCampaignDetail(Number(id)),
          "record-detail": () => openRecordDetail(Number(id)),
          "all-person-records": () => openPersonRecords(Number(id)),
          "edit-record": () => openRecord(null, Number(id)),
          "city-handover-detail": () => openCityHandoverDetail(Number(id)),
          "archive-audit": () => openArchiveAudit(Number(id)),
          "restore-object": () => openRestore(Number(id)),
          "add-org-department": () => openOrganizationDepartmentForm(),
          "edit-org-department": () => openOrganizationDepartmentForm(Number(id)),
          "add-employee": () => openEmployeeForm(),
          "employee-detail": () => openEmployeeDetail(Number(id)),
          "employee-edit": () => openEmployeeEditForm(Number(id)),
          "employee-suspend": () => openEmployeeStatusChange(Number(id), "停用"),
          "employee-restore": () => openEmployeeStatusChange(Number(id), "恢复"),
          "reset-password": () => openResetPassword(Number(id)),
          "change-own-password": openChangeOwnPassword,
          "edit-region": () => openRegionForm(Number(id)),
          "region-detail": () => openRegionDetail(Number(id)),
          "assign-city": () => openCityForm(),
          "handover-city": () => openCityHandover(Number(id)),
          "city-impact": () => openCityImpact(Number(id)),
          "direct-adjust-city": () => openDirectAdjust(Number(id)),
                    "save-level-config": () => saveLevelConfig(String(id)),
          "save-escalation": saveEscalationConfig,
          "toggle-add-menu": () => { const m = document.getElementById("addMenu"); if (m) m.classList.toggle("hidden"); },
                    "edit-rule": () => openRuleForm(Number(id)),
          "toggle-rule": () => toggleRule(Number(id)),
          "sync-holidays": syncHolidayCalendar,
          "edit-position-relation": () =>
            openCustomerPositionRelationForm(String(id), kind),
          "add-department-atom": () => openDepartmentAtomForm(),
          "edit-department-atom": () => openDepartmentAtomForm(String(id)),
          "toggle-department-atom": () => toggleDepartmentAtom(String(id)),
          "view-department-associations": () => openDepartmentAssociationDetails(String(id)),
          "associate-department-companies": () => openDepartmentCompanyAssociation(String(id)),
          "add-position-atom": () => openPositionAtomForm(),
          "edit-position-atom": () => openPositionAtomForm(String(id)),
          "toggle-position-atom": () => togglePositionAtom(String(id)),
          "view-position-associations": () => openPositionAssociationDetails(String(id)),
          "associate-position-departments": () => openPositionDepartmentAssociation(String(id)),
          "add-industry": () => openIndustryForm(),
          "edit-industry": () => openIndustryForm(Number(id)),
          "toggle-industry": () => toggleIndustry(Number(id)),
          "upload-import": openImportUpload,
          "import-detail": () => openImportDetail(String(id)),
          "download-report": () => downloadImportReport(String(id)),
          "preview-file": () =>
            hasAttachmentPermission("attachment_view")
              ? openFilePreview()
              : toast("当前账号无附件查看权限"),
          "download-file": () => {
            if (!hasAttachmentPermission("attachment_download"))
              return toast("当前账号无附件下载权限");
            downloadText(
              "附件预览说明.txt",
              "此为演示附件，未连接真实文件。",
            );
            toast("附件已下载");
          },
        };
        (actions[action] || (() => toast("该操作已完成演示响应")))();
      }

      function openCustomerForm(id) {
        const c = customers.find((x) => x.id === id);
        const isEdit = Boolean(c);
        if (c && !hasOperationPermission("settings.edit"))
          return toast("当前账号无权编辑客户公司");
        if (c && customerOrgStatus("company", c) === "已停用")
          return toast("已停用客户公司不可编辑，请先恢复");
        if (!c && !canCreateCustomerUnit())
          return toast("当前账号无新增客户单位权限");
        const levels =
          currentUser.role === "pm"
            ? ["市公司", "区县公司"]
            : ["省公司", "市公司", "区县公司"];
        const enabledIndustries = industries.filter((item) => item.enabled);
        const currentCompanyId = c?.companyCode || `CC${String(c?.id || "").padStart(8, "0")}`;
        openModal(
          `<div class="modal-head"><div class="modal-title">${isEdit ? "编辑客户公司" : "新增客户单位"}</div><button class="icon-btn close" data-close>×</button></div><form id="customerForm"><div class="modal-body"><div class="form-grid">${isEdit ? `<div class="form-group"><label class="form-label">客户公司稳定 ID</label><input class="input" value="${currentCompanyId}" disabled></div>` : ""}<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>行业</label><select class="input" id="cfIndustry" required>${enabledIndustries.map((x) => `<option value="${escapeHtml(x.name)}">${escapeHtml(x.name)}</option>`).join("")}</select></div><div class="form-group"><label class="form-label">集团公司</label><select class="input" id="cfGroup"><option value="">无集团</option>${customerGroupNames.map((x) => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join("")}</select></div><div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>客户公司名称</label><input class="input" id="cfName" minlength="2" maxlength="100" required></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>客户公司层级</label><select class="input" id="cfLevel"><option value="">请选择层级</option>${levels.map((x) => `<option value="${x}">${x}</option>`).join("")}</select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>责任省份</label><select class="input" id="cfProvince" required></select></div><div class="form-group" id="cfCityGroup"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>责任城市</label><select class="input" id="cfCity" required></select></div><div class="form-group" id="cfDistrictGroup"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>责任区县</label><select class="input" id="cfDistrict" required></select></div><div class="form-group full"><label class="form-label">统一社会信用代码</label><input class="input" id="cfCredit" maxlength="18" pattern="[0-9A-HJ-NPQRTUWXY]{18}" placeholder="18 位；未填写可留空"></div></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">${isEdit ? "保存" : "保存客户公司"}</button></div></form>`,
        );
        $("#cfLevel").closest(".form-group").querySelector(".form-label").textContent =
          "业务责任层级 *";
        $("#cfProvince").closest(".form-group").querySelector(".form-label").textContent =
          "业务责任省份 *";
        $("#cfCity").closest(".form-group").querySelector(".form-label").textContent =
          "业务责任城市 *";
        $("#cfDistrict").closest(".form-group").querySelector(".form-label").textContent =
          "业务责任区县 *";
        $("#cfLevel").innerHTML =
          '<option value="">请选择业务责任层级</option><option value="省公司">省公司</option><option value="市公司">市公司</option><option value="区县公司">区县公司</option>';
        $("#cfGroup").closest(".form-group").insertAdjacentHTML(
          "afterend",
          '<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>组织上级</label><select class="input" id="cfOrganizationParent" required></select></div>',
        );

        const refreshOrganizationParents = () => {
          const group = $("#cfGroup").value;
          const parentGroup = $("#cfOrganizationParent").closest(".form-group");
          parentGroup.hidden = !group;
          $("#cfOrganizationParent").required = Boolean(group);
          $("#cfOrganizationParent").disabled = !group;
          if (!group) {
            $("#cfOrganizationParent").innerHTML = '<option value="">无</option>';
            $("#cfOrganizationParent").value = "";
            return;
          }
          const excludedIds = c
            ? new Set([c.id, ...customerOrganizationDescendantIds(c.id)])
            : new Set();
          const candidates = customers
            .filter(
              (company) =>
                company.group === group &&
                !company.archived &&
                customerOrgStatus("company", company) === "正常" &&
                !excludedIds.has(company.id),
            )
            .sort((a, b) => customerOrganizationPath(a).localeCompare(customerOrganizationPath(b), "zh-CN"));
          $("#cfOrganizationParent").innerHTML =
            `<option value="group">${escapeHtml(group)}</option>` +
            candidates
              .map(
                (company) =>
                  `<option value="company:${company.id}">${escapeHtml(customerOrganizationPath(company))}</option>`,
              )
              .join("");
          if (c) {
            $("#cfOrganizationParent").value =
              c.organizationParentType === "company"
                ? `company:${c.organizationParentCompanyId}`
                : "group";
          }
        };

        const refreshGroupByIndustry = () => {
          const selectedIndustry = $("#cfIndustry").value;
          const eligibleGroups = customerGroupNames.filter(
            (group) =>
              !customerOrgArchivedGroup(group) &&
              customerGroupIndustries[group] === selectedIndustry,
          );
          const selectedGroup = $("#cfGroup").value;
          $("#cfGroup").innerHTML =
            '<option value="">无集团</option>' +
            eligibleGroups
              .map((group) => `<option value="${escapeHtml(group)}">${escapeHtml(group)}</option>`)
              .join("");
          if (selectedGroup && eligibleGroups.includes(selectedGroup))
            $("#cfGroup").value = selectedGroup;
          refreshOrganizationParents();
        };
        $("#cfIndustry").onchange = refreshGroupByIndustry;
        $("#cfGroup").onchange = refreshOrganizationParents;

        if (c) {
          $("#cfIndustry").value = c.industry || "";
          refreshGroupByIndustry();
          $("#cfGroup").value = c.group || "";
          refreshOrganizationParents();
          $("#cfName").value = c.name || "";
          $("#cfLevel").value = c.level || "";
          $("#cfCredit").value = c.creditCode || "";
        } else {
          const selectedTreeGroup = selectedCustomerOrgNode.startsWith("group:")
            ? selectedCustomerOrgNode.slice(6)
            : selectedCustomerOrgNode.startsWith("company:")
              ? customers.find((item) => item.id === Number(selectedCustomerOrgNode.slice(8)))?.group
              : "";
          if (selectedTreeGroup && customerGroupNames.includes(selectedTreeGroup)) {
            $("#cfIndustry").value = customerGroupIndustries[selectedTreeGroup] || "";
            refreshGroupByIndustry();
            $("#cfGroup").value = selectedTreeGroup;
            refreshOrganizationParents();
          } else {
            refreshGroupByIndustry();
          }
        }

        const refreshAreas = () => {
          const provinces =
            currentUser.role === "pm"
              ? [...new Set(scopedCustomers().map(customerBusinessProvince))]
              : Object.keys(administrativeDivisions);
          const prevProv = $("#cfProvince").value;
          $("#cfProvince").innerHTML =
            '<option value="">请选择省份</option>' + provinces.map((x) => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join("");
          $("#cfProvince").value = provinces.includes(prevProv) ? prevProv : "";
          const province = $("#cfProvince").value;
          const allowedCities =
            currentUser.role === "pm"
              ? assignedCitiesForCurrentUser()
              : Object.keys(administrativeDivisions[province] || {});
          const prevCity = $("#cfCity").value;
          $("#cfCity").innerHTML =
            '<option value="">请选择城市</option>' + allowedCities.map((x) => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join("");
          $("#cfCity").value = allowedCities.includes(prevCity) ? prevCity : "";
          const districts = administrativeDivisions[province]?.[$("#cfCity").value] || [];
          const prevDistrict = $("#cfDistrict").value;
          $("#cfDistrict").innerHTML =
            '<option value="">请选择区县</option>' + districts.map((x) => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join("");
          $("#cfDistrict").value = districts.includes(prevDistrict) ? prevDistrict : "";
          const level = $("#cfLevel").value;
          const needsCity = ["市公司", "区县公司"].includes(level);
          const needsDistrict = level === "区县公司";
          $("#cfProvince").required = Boolean(level);
          $("#cfProvince").disabled = !level;
          $("#cfCity").required = needsCity;
          $("#cfCity").disabled = !needsCity;
          $("#cfDistrict").required = needsDistrict;
          $("#cfDistrict").disabled = !needsDistrict;
          if (!level) {
            $("#cfProvince").value = "";
            $("#cfCity").value = "";
            $("#cfDistrict").value = "";
          } else if (level === "省公司") {
            $("#cfCity").value = "";
            $("#cfDistrict").value = "";
          } else if (level === "市公司") {
            $("#cfDistrict").value = "";
          }
        };
        $("#cfLevel").onchange = refreshAreas;
        $("#cfProvince").onchange = refreshAreas;
        $("#cfCity").onchange = refreshAreas;
        if (c) {
          $("#cfLevel").value = c.level || "";
          refreshAreas();
          $("#cfProvince").value = customerBusinessProvince(c);
          refreshAreas();
          $("#cfCity").value = customerBusinessCity(c);
          refreshAreas();
          $("#cfDistrict").value = customerBusinessDistrict(c);
        } else {
          refreshAreas();
        }

        $("#customerForm").onsubmit = (e) => {
          e.preventDefault();
          if (isEdit ? !hasOperationPermission("settings.edit") : !canCreateCustomerUnit())
            return toast(isEdit ? "当前账号无权编辑客户公司" : "当前账号无权保存客户公司");
          const actor = employees.find(
            (employee) => employee.code === currentUser?.employeeCode || employee.name === currentUser?.name,
          );
          if (!actor || actor.status !== "在职" || actor.accountStatus === "停用" || currentUser?.disabled)
            return toast("账号已失效，请重新登录");
          const selectedIndustry = $("#cfIndustry").value;
          const selectedGroup = $("#cfGroup").value;
          if (!industries.some((item) => item.enabled && item.name === selectedIndustry))
            return toast("请选择正常行业");
          if (
            selectedGroup &&
            (!customerGroupNames.includes(selectedGroup) ||
              customerOrgArchivedGroup(selectedGroup) ||
              customerGroupIndustries[selectedGroup] !== selectedIndustry)
          )
            return toast("请选择该行业下的正常集团，或留空集团");
          const level = $("#cfLevel").value;
          const province = $("#cfProvince").value;
          const city = $("#cfCity").value;
          const district = $("#cfDistrict").value;
          const name = $("#cfName").value.trim();
          const creditCode = $("#cfCredit").value.trim().toUpperCase();
          if (!level) return toast("请选择业务责任层级");
          if (name.length < 2 || name.length > 100) return toast("单位名称需填写 2-100 字");
          if (creditCode && !/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(creditCode))
            return toast("统一社会信用代码需为 18 位标准格式");
          if (
            creditCode &&
            customers.some((item) => item.id !== c?.id && item.creditCode === creditCode) ||
            creditCode &&
            Object.values(customerGroupCreditCodes).includes(creditCode)
          )
            return toast("统一社会信用代码已存在，请联系管理员核对");
          const provinces = Object.keys(administrativeDivisions);
          const cities = Object.keys(administrativeDivisions[province] || {});
          const districts = administrativeDivisions[province]?.[city] || [];
          if (!provinces.includes(province)) return toast("请选择标准省份");
          if (
            level !== "省公司" &&
            (!cities.includes(city) ||
              (currentUser.role === "pm" && !assignedCitiesForCurrentUser().includes(city)))
          )
            return toast("请选择授权范围内的标准城市");
          if (level === "区县公司" && !districts.includes(district)) return toast("请选择标准区县");
          const parentValue = $("#cfOrganizationParent").value;
          const selectedParentId = parentValue.startsWith("company:") ? Number(parentValue.slice(8)) : null;
          const selectedParent = selectedParentId ? customers.find((company) => company.id === selectedParentId) : null;
          const excludedIds = c ? new Set([c.id, ...customerOrganizationDescendantIds(c.id)]) : new Set();
          if (
            (selectedGroup && !["group", ...[...customers.filter((item) => item.group === selectedGroup && !excludedIds.has(item.id)).map((item) => `company:${item.id}`)]].includes(parentValue)) ||
            (!selectedGroup && parentValue) ||
            (selectedParent && (selectedParent.group !== selectedGroup || selectedParent.archived || excludedIds.has(selectedParent.id)))
          )
            return toast("请选择所属集团或同集团正常客户公司作为组织上级");
          const candidate = {
            ...(c || {}),
            group: selectedGroup,
            industry: selectedIndustry,
            name,
            level,
            businessResponsibilityLevel: { 省公司: "省级", 市公司: "市级", 区县公司: "区县级" }[level],
            province,
            businessResponsibilityProvince: province,
            city: level === "省公司" ? "" : city,
            businessResponsibilityCity: level === "省公司" ? "" : city,
            district: level === "区县公司" ? district : "",
            businessResponsibilityDistrict: level === "区县公司" ? district : "",
            organizationParentType: selectedParent ? "company" : selectedGroup ? "group" : null,
            organizationParentCompanyId: selectedParent?.id || null,
            creditCode,
          };
          const duplicate = customers.some(
            (item) =>
              item.id !== c?.id &&
              !item.archived &&
              item.group === candidate.group &&
              (candidate.group || item.industry === candidate.industry) &&
              item.organizationParentType === candidate.organizationParentType &&
              item.organizationParentCompanyId === candidate.organizationParentCompanyId &&
              item.name.toLocaleLowerCase("zh-CN") === name.toLocaleLowerCase("zh-CN"),
          );
          if (duplicate) return toast("同一组织上级下已存在同名客户公司");
          pendingCustomerFacts.add(candidate);
          const regionMatch = operatingCenterForCustomer(candidate);
          if (!regionMatch || regionConfigurationStatus(regionMatch) !== "已配置")
            return toast("该责任区域无法唯一解析正常区域中心，请先完成区域配置");
          const owner = responsibilityOwnerForCustomer(candidate, regionMatch) || "";
          if (!owner || !responsibilityReceiverIsValid(candidate, regionMatch, owner))
            return toast("当前责任范围缺少有效接收人，请先完成区域或地市负责人配置");
          const region = regionScopeName(regionMatch);
          const pm = customerPmName(candidate, owner);
          if (isEdit) {
            Object.assign(c, {
              group: candidate.group,
              industry: candidate.industry,
              name: candidate.name,
              level: candidate.level,
              businessResponsibilityLevel: candidate.businessResponsibilityLevel,
              province: candidate.province,
              businessResponsibilityProvince: candidate.businessResponsibilityProvince,
              city: candidate.city,
              businessResponsibilityCity: candidate.businessResponsibilityCity,
              district: candidate.district,
              businessResponsibilityDistrict: candidate.businessResponsibilityDistrict,
              organizationParentType: candidate.organizationParentType,
              organizationParentCompanyId: candidate.organizationParentCompanyId,
              creditCode: candidate.creditCode,
              region,
              owner,
              pm,
              updatedAt: recordCreatedAt(),
            });
            clearCustomerOrgInternalContext();
            customerOrgCompanyTab = "info";
            selectedCustomerOrgNode = `company:${c.id}`;
            closeOverlay();
            renderPage();
            return toast("客户公司已更新，组织路径与责任已刷新");
          }
          const duplicateForCreate = customers.some(
            (item) =>
              !item.archived &&
              item.group === candidate.group &&
              (candidate.group || item.industry === candidate.industry) &&
              item.organizationParentType === candidate.organizationParentType &&
              item.organizationParentCompanyId === candidate.organizationParentCompanyId &&
              item.name.toLocaleLowerCase("zh-CN") === name.toLocaleLowerCase("zh-CN"),
          );
          if (duplicateForCreate) return toast("同一组织上级下已存在同名客户公司");
          const data = {
            ...candidate,
            region,
            owner,
            pm,
            source: "manual",
            createdAt: recordCreatedAt(),
          };
          const unit = { id: Date.now(), ...data, contacts: 0, health: "健康" };
          customers.push(unit);
          expandedCustomerNodes.add(`group:${data.group}`);
          if (selectedParent) expandedCustomerNodes.add(`company-org:${selectedParent.id}`);
          if (data.level === "省公司") expandedCustomerNodes.add(`province:${data.group}:${data.province}`);
          if (data.city) expandedCustomerNodes.add(`city:${data.group}:${data.city}`);
          selectedCustomerId = unit.id;
          selectedOperationCustomerId = unit.id;
          selectedOperationContactId = null;
          selectedCustomerGroup = data.group;
          clearCustomerOrgInternalContext();
          selectedCustomerOrgNode = `company:${unit.id}`;
          expandedCustomerOrgNodes.add(`industry:${data.industry}`);
          expandedCustomerOrgNodes.add(`group:${data.group}`);
          expandedCustomerOrgNodes.add(`company:${unit.id}`);
          customerTreeDimension = "group";
          closeOverlay();
          renderPage();
          toast("客户公司已创建");
        };
      }

      function openGroupForm() {
        if (!canCreateCustomerGroup())
          return toast("当前账号无新增集团公司权限");
        openModal(
          `<div class="modal-head"><div class="modal-title">新增集团公司</div><button class="icon-btn close" data-close>×</button></div><form id="groupForm"><div class="modal-body"><div class="form-grid"><div class="form-group full"><label class="form-label">集团编号</label><input class="input" id="gfNumber" value="保存后自动生成" disabled></div><div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>集团公司名称</label><input class="input" id="gfName" minlength="2" maxlength="100" required placeholder="例如：中国华能集团"></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>行业</label><select class="input" id="gfIndustry" required><option value="">请选择行业</option>${industries
            .filter((x) => x.enabled)
            .map((x) => `<option>${x.name}</option>`)
            .join(
              "",
            )}</select></div><div class="form-group full"><label class="form-label">统一社会信用代码</label><input class="input" id="gfCredit" maxlength="18" pattern="[0-9A-HJ-NPQRTUWXY]{18}" placeholder="18 位；未填写可留空"></div></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">创建集团公司</button></div></form>`,
        );
        $("#groupForm").onsubmit = (e) => {
          e.preventDefault();
          const name = $("#gfName").value.trim();
          const creditCode = $("#gfCredit").value.trim().toUpperCase();
          if (name.length < 2 || name.length > 100)
            return toast("集团公司名称需填写 2-100 字");
          const existingGroup = Object.keys(customerGroupNumbers).find(
              (item) =>
                item.toLocaleLowerCase("zh-CN") ===
                name.toLocaleLowerCase("zh-CN"),
            );
          if (existingGroup) {
            $("#gfNumber").value = customerGroupNumbers[existingGroup];
            toast("集团公司名称已存在");
            return;
          }
          if (creditCode && !/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(creditCode))
            return toast("统一社会信用代码需为 18 位标准格式");
          if (
            creditCode &&
            (customers.some((item) => item.creditCode === creditCode) ||
              Object.values(customerGroupCreditCodes).includes(creditCode))
          )
            return toast("统一社会信用代码已存在，请联系管理员核对");
          const groupNumber = nextCustomerGroupNumber();
          customerGroupNames.push(name);
          customerGroupNumbers[name] = groupNumber;
          customerGroupIndustries[name] = $("#gfIndustry").value;
          customerGroupCreditCodes[name] = creditCode;
          clearCustomerOrgInternalContext();
          selectedCustomerOrgNode = `group:${name}`;
          expandedCustomerOrgNodes.add(
            `industry:${customerGroupIndustries[name]}`,
          );
          expandedCustomerOrgNodes.add(`group:${name}`);
          closeOverlay();
          renderPage();
          toast(`集团公司已创建，行业为${customerGroupIndustries[name]}`);
        };
      }

      function openDepartmentTemplateForm(departmentId) {
        if (!hasOperationPermission("settings.edit"))
          return toast("当前角色仅可查看客户基础配置");
        const department = customerDepartments.find(
          (item) => item.id === departmentId,
        );
        const [selectedType, selectedId] = (
          selectedCustomerOrgInternalNode || selectedCustomerOrgNode
        ).split(":");
        const contextDepartment =
          selectedType === "department"
            ? customerDepartments.find((item) => String(item.id) === selectedId)
            : null;
        const contextCompany =
          department?.company ||
          contextDepartment?.company ||
          (selectedType === "company"
            ? customers.find((item) => String(item.id) === selectedId)?.name
            : "");
        const selectedCompany = customers.find(
          (item) => item.name === contextCompany,
        );
        const selectedIndustry = selectedCompany?.industry || "";
        const selectedGroup = department?.group || selectedCompany?.group || "";
        const industries = [...new Set(customers.map((item) => item.industry))];
        openModal(
          `<div class="modal-head"><div class="modal-title">${department ? "编辑" : "新增"}客户部门</div><button class="icon-btn close" data-close>×</button></div><form id="deptForm"><div class="modal-body"><div class="form-grid"><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>行业</label><select class="input" id="dfIndustry" ${department ? "disabled" : ""}><option value="">请选择行业</option>${industries.map((item) => `<option ${item === selectedIndustry ? "selected" : ""}>${item}</option>`).join("")}</select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>集团</label><select class="input" id="dfGroup" ${department ? "disabled" : ""}><option value="">请先选择行业</option></select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>客户公司</label><select class="input" id="dfCompany" ${department ? "disabled" : ""}><option value="">请先选择集团</option></select></div><div class="form-group"><label class="form-label">部门编码</label><input class="input" value="${department?.code || "保存后自动生成"}" disabled></div><div class="form-group"><label class="form-label">上级部门</label><select class="input" id="dfParent"><option value="无">无（公司直属部门）</option></select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>部门名称</label><input class="input" id="dfName" minlength="2" maxlength="100" value="${department?.name || ""}" required></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>排序</label><input class="input" id="dfSort" type="number" min="1" max="9999" value="${department?.sort || 100}" required></div><div class="form-group full"><label class="form-label">部门说明</label><textarea class="input" id="dfDuty" maxlength="500">${department?.duty || ""}</textarea></div></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">保存</button></div></form>`,
        );
        const refreshDepartmentCascade = (source) => {
          const industry = $("#dfIndustry").value;
          const groups = [...new Set(customers.filter((item) => item.industry === industry).map((item) => item.group))];
          const group = source === "industry" ? "" : $("#dfGroup").value || selectedGroup;
          $("#dfGroup").innerHTML = '<option value="">请选择集团</option>' + groups.map((item) => `<option ${item === group ? "selected" : ""}>${item}</option>`).join("");
          const companies = customers.filter((item) => !item.archived && item.industry === industry && item.group === $("#dfGroup").value);
          const company = source === "group" || source === "industry" ? "" : $("#dfCompany").value || contextCompany;
          $("#dfCompany").innerHTML = '<option value="">请选择客户公司</option>' + companies.map((item) => `<option ${item.name === company ? "selected" : ""}>${item.name}</option>`).join("");
          const companyName = $("#dfCompany").value;
          $("#dfParent").innerHTML = '<option value="无">无（公司直属部门）</option>' + customerDepartments.filter((item) => !item.archived && item.id !== department?.id && item.company === companyName).map((item) => `<option ${department?.parent === item.name || (!department && contextDepartment?.name === item.name) ? "selected" : ""}>${item.name}</option>`).join("");
        };
        $("#dfIndustry").onchange = () => refreshDepartmentCascade("industry");
        $("#dfGroup").onchange = () => refreshDepartmentCascade("group");
        $("#dfCompany").onchange = () => refreshDepartmentCascade("company");
        refreshDepartmentCascade("initial");
        $("#deptForm").onsubmit = (event) => {
          event.preventDefault();
          const company = $("#dfCompany").value;
          const companyRecord = customers.find((item) => item.name === company);
          if (!companyRecord) return toast("请按行业、集团、客户公司逐级选择");
          const data = {
            group: companyRecord.group,
            company,
            code: department?.code || `CDEPT${String(customerDepartments.length + 1).padStart(8, "0")}`,
            name: $("#dfName").value.trim(),
            parent: $("#dfParent").value,
            duty: $("#dfDuty").value.trim(),
            sort: Number($("#dfSort").value),
            status: department?.status || "正常",
            updatedAt: recordCreatedAt(),
          };
          if (data.name.length < 2 || data.name.length > 100)
            return toast("部门名称须为 2-100 字");
          if (customerDepartments.some((item) => !item.archived && item.id !== department?.id && item.company === company && item.parent === data.parent && item.name.toLowerCase() === data.name.toLowerCase()))
            return toast("该客户公司同一上级下已存在同名部门");
          let savedDepartment = department;
          if (department) Object.assign(department, data);
          else {
            savedDepartment = { id: Date.now(), ...data };
            customerDepartments.push(savedDepartment);
          }
          selectedCustomerOrgInternalNode = `department:${savedDepartment.id}`;
          expandedCustomerOrgNodes.add(`department:${savedDepartment.id}`);
          closeOverlay();
          renderPage();
          toast(`客户部门已保存，归属 ${company}`);
        };
      }

      function stopDepartmentTemplate(id) {
        if (!hasOperationPermission("settings.edit"))
          return toast("当前角色仅可查看客户基础配置");
        openStopObject("department", id);
      }

      function openContactForm(id, customerId, onCreated = null) {
        const contactActor = currentUser;
        const opportunityForm = onCreated ? $("#opportunityCreateForm") : null;
        const person = contacts.find((item) => item.id === id);
        if (person && !canMaintainContact(person))
          return toast("当前账号无权编辑该关键人");
        const requestedCompany = customers.find((item) => item.id === customerId);
        if (requestedCompany && !canMaintainContactForCompany(requestedCompany))
          return toast("当前账号无权维护该客户公司的关键人");
        const choices = scopedCustomers().filter((company) =>
          canMaintainContactForCompany(company),
        );
        const initialCompanyName =
          person?.company || requestedCompany?.name || choices[0]?.name || "";
        const initialCompany = customers.find(
          (item) => item.name === initialCompanyName,
        );
        if (!initialCompany)
          return toast("当前授权范围内暂无可选客户公司");
        const lockedProfession = Boolean(person || customerId);
        const initialDepartment = customerDepartments.find(
          (item) =>
            item.company === initialCompanyName &&
            item.name === person?.department &&
            !item.archived,
        );
        const initialPosition = contactPositionCatalog.find(
          (item) =>
            item.id === person?.positionId &&
            item.departmentId === initialDepartment?.id &&
            item.status === "正常",
        );
        const [birthdayMonth = "", birthdayDay = ""] = (
          person?.birthday || ""
        ).split("-");
        const industries = [...new Set(choices.map((item) => item.industry))];
        openModal(
          `<div class="modal-head"><div class="modal-title">${person ? "编辑关键人" : "新增关键人"}</div><button class="icon-btn close" data-close>×</button></div><form id="contactForm"><div class="modal-body"><div class="section-title">职业信息</div><div class="form-grid"><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>行业</label><select class="input" id="pfIndustry" ${lockedProfession ? "disabled" : ""}><option value="">请选择行业</option>${industries.map((item) => `<option ${item === initialCompany.industry ? "selected" : ""}>${item}</option>`).join("")}</select></div><div class="form-group"><label class="form-label">集团</label><select class="input" id="pfGroup" ${lockedProfession ? "disabled" : ""}><option value="">请先选择行业</option></select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>客户公司</label><select class="input" id="pfCompany" ${lockedProfession ? "disabled" : ""}><option value="">请先选择集团</option></select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>客户部门</label><select class="input" id="pfDept" ${person ? "disabled" : ""}><option value="">请先选择客户公司</option></select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>关键人岗位</label><select class="input" id="pfPosition" ${person ? "disabled" : ""}><option value="">请先选择客户部门</option></select></div><div class="form-group"><label class="form-label" for="pfResponsibility"><span class="required-marker" aria-hidden="true">*</span>分管内容</label><input class="input" id="pfResponsibility" type="text" value="${escapeMaintenanceMethodText(person?.responsibilityText || "")}" placeholder="请输入分管内容" required></div></div>${person ? '<div class="role-note">变更公司、部门或岗位，请发起调岗。</div>' : ""}<div class="section-title">个人信息</div><div class="form-grid"><div class="form-group"><label class="form-label">关键人编号</label><input class="input" value="${person?.code || "保存后自动生成"}" disabled></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>姓名</label><input class="input" id="pfName" value="${person?.name || ""}" minlength="2" maxlength="50" required></div><div class="form-group"><label class="form-label">性别</label><select class="input" id="pfGender"><option value="未说明" ${!person?.gender || person?.gender === "未说明" ? "selected" : ""}>未说明</option><option value="男" ${person?.gender === "男" ? "selected" : ""}>男</option><option value="女" ${person?.gender === "女" ? "selected" : ""}>女</option></select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>职级</label><select class="input" id="pfLevel" required><option value="">请选择职级</option>${contactLevelOptions(person?.level || "")}</select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>手机号</label><input class="input" id="pfPhone" value="${String(person?.phone || "").replace(/\D/g, "")}" inputmode="numeric" maxlength="11" pattern="1[3-9][0-9]{9}" required><div class="list-sub">11 位手机号，公司全局唯一</div></div><div class="form-group"><label class="form-label">微信号</label><input class="input" id="pfWechat" value="${person?.wechat || ""}" maxlength="64"></div><div class="form-group"><label class="form-label">邮箱</label><input class="input" id="pfEmail" type="email" maxlength="254" value="${person?.email || ""}"></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>任职生效日</label><input class="input" id="pfEffectiveDate" type="date" max="${DEMO_TODAY}" value="${person?.effectiveDate || DEMO_TODAY}" ${person ? "disabled" : "required"}></div><div class="form-group"><label class="form-label">生日（公历月日）</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-2)"><select class="input" id="pfBirthdayMonth"><option value="">月</option>${Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0")).map((month) => `<option value="${month}" ${month === birthdayMonth ? "selected" : ""}>${Number(month)}月</option>`).join("")}</select><select class="input" id="pfBirthdayDay"><option value="">日</option></select></div></div><div class="form-group"><label class="form-label">关键决策人</label><select class="input" id="pfDecision"><option value="true" ${person?.decision === true ? "selected" : ""}>是</option><option value="false" ${person?.decision !== true ? "selected" : ""}>否</option></select></div><div class="form-group full"><label class="form-label" for="pfRemark">备注</label><textarea class="input" id="pfRemark" rows="3" placeholder="可记录其他补充信息">${escapeMaintenanceMethodText(person?.remark || "")}</textarea></div></div></div><div class="modal-foot">${person ? `<button class="btn" type="button" data-action="transfer" data-id="${person.id}">发起调岗</button>` : ""}<button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">保存关键人</button></div></form>`,
        );

        const fillContactCascade = (source = "initial") => {
          const industry = $("#pfIndustry").value;
          const groupCandidates = [...new Set(
            choices
              .filter((item) => item.industry === industry)
              .map((item) => item.group),
          )];
          const desiredGroup =
            source === "industry"
              ? ""
              : source === "initial" ? initialCompany.group : $("#pfGroup").value;
          $("#pfGroup").innerHTML =
            '<option value="">无集团</option>' +
            groupCandidates.filter(Boolean)
              .map(
                (item) =>
                  `<option ${item === desiredGroup ? "selected" : ""}>${item}</option>`,
              )
              .join("");
          const companyCandidates = choices.filter(
            (item) =>
              item.industry === industry && item.group === $("#pfGroup").value,
          );
          const desiredCompany =
            ["industry", "group"].includes(source)
              ? ""
              : $("#pfCompany").value || initialCompanyName;
          $("#pfCompany").innerHTML =
            '<option value="">请选择客户公司</option>' +
            companyCandidates
              .map(
                (item) =>
                  `<option ${item.name === desiredCompany ? "selected" : ""}>${item.name}</option>`,
              )
              .join("");
          const departmentCandidates = customerDepartmentsForCompany(
            $("#pfCompany").value,
          );
          const desiredDepartment =
            ["industry", "group", "company"].includes(source)
              ? ""
              : $("#pfDept").value || String(initialDepartment?.id || "");
          $("#pfDept").innerHTML =
            '<option value="">请选择客户部门</option>' +
            departmentCandidates
              .map(
                (item) =>
                  `<option value="${item.id}" ${String(item.id) === desiredDepartment ? "selected" : ""}>${customerDepartmentPath(item)}</option>`,
              )
              .join("");
          const positionCandidates = contactPositionsForDepartment(
            $("#pfDept").value,
          );
          const desiredPosition =
            ["industry", "group", "company", "department"].includes(source)
              ? ""
              : $("#pfPosition").value || initialPosition?.id || "";
          $("#pfPosition").innerHTML =
            '<option value="">请选择关键人岗位</option>' +
            positionCandidates
              .map(
                (item) =>
                  `<option value="${item.id}" ${item.id === desiredPosition ? "selected" : ""}>${item.name} · ${item.code}</option>`,
              )
              .join("");
          $("#pfGroup").disabled = lockedProfession || !industry;
          $("#pfCompany").disabled =
            lockedProfession || !industry;
          $("#pfDept").disabled =
            Boolean(person) || !$("#pfCompany").value;
          $("#pfPosition").disabled =
            Boolean(person) || !$("#pfDept").value;
        };
        $("#pfIndustry").onchange = () => fillContactCascade("industry");
        $("#pfGroup").onchange = () => fillContactCascade("group");
        $("#pfCompany").onchange = () => fillContactCascade("company");
        $("#pfDept").onchange = () => fillContactCascade("department");
        fillContactCascade();

        const refreshBirthdayDays = () => {
          const month = Number($("#pfBirthdayMonth").value);
          const current = $("#pfBirthdayDay").value || birthdayDay;
          const days = month ? new Date(2024, month, 0).getDate() : 0;
          $("#pfBirthdayDay").innerHTML =
            '<option value="">日</option>' +
            Array.from({ length: days }, (_, index) =>
              String(index + 1).padStart(2, "0"),
            )
              .map(
                (day) =>
                  `<option value="${day}" ${day === current ? "selected" : ""}>${Number(day)}日</option>`,
              )
              .join("");
        };
        $("#pfBirthdayMonth").onchange = refreshBirthdayDays;
        refreshBirthdayDays();

        const contactForm = $("#contactForm");
        contactForm.onsubmit = (event) => {
          event.preventDefault();
          if (onCreated && (contactForm !== $("#contactForm") || opportunityForm !== $("#opportunityCreateForm") || currentUser !== contactActor || !salesCanCreate()))
            return toast("商机或权限已变化，请重新打开操作");
          if (onCreated && $("#pfCompany").value !== requestedCompany?.name)
            return toast("当前选择不可用于新增关键人，请重新选择");
          const company = customers.find(
            (item) => item.name === $("#pfCompany").value,
          );
          const contactOperation = person
            ? "customers.edit_contact"
            : "customers.create_contact";
          if (
            !company ||
            !canMaintainContactForCompany(company, contactOperation)
          )
            return toast("当前选择不可用于新增关键人，请重新选择");
          const department = customerDepartments.find(
            (item) =>
              String(item.id) === String($("#pfDept").value) &&
              item.company === company?.name &&
              !item.archived,
          );
          const position = contactPositionCatalog.find(
            (item) =>
              item.id === $("#pfPosition").value &&
              item.departmentId === department?.id &&
              item.status === "正常",
          );
          if (!department || !position)
            return toast("请按行业、集团、客户公司、部门、岗位逐级完成选择");
          if (!Object.hasOwn(contactLevelLabels, $("#pfLevel").value))
            return toast("请选择有效职级");
          const responsibilityText = $("#pfResponsibility").value.trim();
          if (!responsibilityText) return toast("请输入分管内容");
          const name = $("#pfName").value.trim();
          const phone = $("#pfPhone").value.trim();
          const wechat = $("#pfWechat").value.trim();
          const month = $("#pfBirthdayMonth").value;
          const day = $("#pfBirthdayDay").value;
          if (name.length < 2 || name.length > 50)
            return toast("姓名需填写 2-50 字");
          if (!/^1[3-9][0-9]{9}$/.test(phone))
            return toast("请输入 11 位关键人手机号");
          if (Boolean(month) !== Boolean(day))
            return toast("生日月和生日日必须同时填写或同时留空");
          const duplicatePerson = contacts.find(
            (item) =>
              item.id !== person?.id &&
              ((phone && String(item.phone || "").replace(/\D/g, "") === phone) ||
                (wechat && item.wechat === wechat)),
          );
          if (duplicatePerson) {
            const visible = scopedContacts().some(
              (item) => item.id === duplicatePerson.id,
            );
            return toast(
              visible
                ? `联系方式已属于${duplicatePerson.name}，请打开既有关键人处理`
                : "联系方式已存在，请联系管理员核对",
            );
          }
          const data = {
            name,
            gender: $("#pfGender").value,
            title: position.name,
            company: company.name,
            department: department.name,
            positionSource: "standard",
            positionId: position.id,
            positionName: position.name,
            responsibilityText,
            level: $("#pfLevel").value,
            phone,
            wechat,
            email: $("#pfEmail").value.trim(),
            remark: $("#pfRemark").value.trim(),
            birthday: month && day ? `${month}-${day}` : "",
            decision: $("#pfDecision").value === "true",
            decisionConfirmed: true,
            effectiveDate: person?.effectiveDate || $("#pfEffectiveDate").value,
            pm: customerPmName(company),
            region: company.region,
            city: company.city,
            last: person?.last || "从未",
            status: person?.status || "健康",
            createdAt: person?.createdAt || `${DEMO_TODAY} 11:30`,
            updatedAt: recordCreatedAt(),
            source: person?.source || "manual",
          };
          if (person) Object.assign(person, data);
          else {
            const directorCityCreation = currentUser?.role === "director" && customerResponsibilityRole(company) === "PM";
            const cityPm = directorCityCreation ? currentCityPmForContact(company) : null;
            const created = {
              id: Date.now(),
              code: nextBusinessCode("KP"),
              ...data,
            };
            if (directorCityCreation) {
              // Refresh only this customer's projection from its final responsibility.
              company.owner = cityPm?.name || "待分配";
              company.pm = cityPm?.name || "";
              created.pm = cityPm?.name || "";
            }
            contacts.push(created);
            company.contacts += 1;
            if (!directorCityCreation || cityPm) ensureRegularTask(created, DEMO_TODAY, true);
            queueDirectorContactCreatedNotice(created, company);
          }
          closeOverlay();
          if (!person && onCreated) onCreated();
          else renderPage();
          toast(
            person
              ? "关键人信息已更新"
              : `关键人 ${contacts[contacts.length - 1].code} 已创建`,
          );
        };
      }
      function canRequestObjectStop(kind, obj) {
        const roleCanStopContact = ["pm", "director", "vp"].includes(currentUser?.role);
        const contactInScope = kind !== "contact" || scopedContacts().some((item) => item.id === obj?.id);
        return Boolean(
          (currentUser?.fullAccess || (kind === "contact" && roleCanStopContact && contactInScope)) &&
            obj &&
            !obj.archived &&
            (currentUser?.fullAccess || hasOperationPermission("customers.edit_contact")),
        );
      }

      function stopObjectActionHtml(kind, id) {
        const obj =
          kind === "group"
            ? { name: String(id) }
            : kind === "contact"
              ? contacts.find((item) => item.id === Number(id))
              : kind === "department"
                ? customerDepartments.find((item) => item.id === Number(id))
                : customers.find((item) => item.id === Number(id));
        return canRequestObjectStop(kind, obj)
          ? `<button class="btn btn-danger" data-action="stop-object" data-kind="${kind}" data-id="${id}">停用</button>`
          : "";
      }

      function activeObjectArchiveRecord(kind, id) {
        return archivedItems.find(
          (item) =>
            item.status === "已停用" &&
            item.targetKind === kind &&
            (kind === "group"
              ? item.name === String(id)
              : String(item.targetId) === String(id)),
        );
      }

      function objectLifecycleActionHtml(kind, id) {
        const archived = activeObjectArchiveRecord(kind, id);
        if (archived)
          return currentUser?.fullAccess
            ? `<button class="btn btn-primary" data-action="restore-object" data-id="${archived.id}">恢复</button>`
            : "";
        return stopObjectActionHtml(kind, id);
      }

      function openStopObject(kind, id) {
        const normalizedId = kind === "group" ? String(id) : Number(id);
        const obj =
          kind === "group"
            ? customerGroupNames.includes(normalizedId)
              ? { id: normalizedId, name: normalizedId, group: normalizedId }
              : null
            : kind === "contact"
              ? contacts.find((x) => x.id === normalizedId)
              : kind === "department"
                ? customerDepartments.find((x) => x.id === normalizedId)
                : customers.find((x) => x.id === normalizedId);
        if (!obj) return;
        if (!canRequestObjectStop(kind, obj))
          return toast("当前账号无权停用该对象");
        const kindName =
          kind === "group"
            ? "集团公司"
            : kind === "contact"
            ? "关键人"
            : kind === "department"
            ? "客户部门"
              : "客户单位";
        if (
          archivedItems.some(
            (item) =>
              item.status === "已停用" &&
              item.targetKind === kind &&
              String(item.targetId) === String(normalizedId),
          )
        )
          return toast("该对象已停用，不能重复操作");
        const affectedCustomers =
          kind === "group"
            ? customers.filter(
                (company) => !company.archived && company.group === obj.name,
              )
            : kind === "customer"
              ? [obj]
              : [];
        const affectedPeople =
          kind === "group"
            ? contacts.filter((person) => {
                const company = customers.find(
                  (item) => item.name === person.company,
                );
                return (
                  contactIsActive(person) && company?.group === obj.name
                );
              })
            : kind === "contact"
            ? [obj]
            : kind === "department"
              ? contacts.filter((person) => {
                  return (
                    contactIsActive(person) &&
                    person.company === obj.company &&
                    person.department === obj.name
                  );
                })
              : contacts.filter(
                  (person) =>
                    contactIsActive(person) && person.company === obj.name,
                );
        const affectedNames = new Set(affectedPeople.map((person) => person.name));
        const unfinishedTasks = tasks.filter(
          (task) =>
            (kind === "contact" ? contactStopTask(task, obj) : affectedNames.has(task.person)) &&
            !["done", "cancelled"].includes(task.status),
        );
        const replacementDepartments =
          kind === "department"
            ? customerDepartments.filter(
                (department) =>
                  !department.archived &&
                  department.company === obj.company &&
                  department.id !== obj.id,
                )
            : [];
        const contactRequiresApproval = kind === "contact" && !approvalDirect();
        openModal(
          `<div class="modal-head"><div class="modal-title">停用${kindName}</div><button class="icon-btn close" data-close>×</button></div><form id="stopForm"><div class="modal-body">${kind === "contact" ? `<p>${escapeNotificationHtml(obj.company)}</p>` : ""}<div class="detail-grid"><div class="detail-item"><label>对象</label><div>${obj.name}</div></div>${kind === "group" ? `<div class="detail-item"><label>集团编号</label><div>${customerGroupNumbers[obj.name]}</div></div>` : ""}<div class="detail-item"><label>当前状态</label><div>正常</div></div>${kind === "group" ? `<div class="detail-item"><label>正常客户单位</label><div>${affectedCustomers.length}</div></div><div class="detail-item"><label>正常客户部门</label><div>${customerDepartments.filter((item) => !item.archived && item.group === obj.name).length}</div></div>` : ""}${kind !== "contact" ? `<div class="detail-item"><label>有效关键人 / 任职</label><div>${affectedPeople.length}</div></div>` : ""}${kind !== "contact" ? `<div class="detail-item"><label>未完成任务</label><div>${unfinishedTasks.length}</div></div><div class="detail-item"><label>未完成任务处理</label><div>统一关闭</div></div>` : ""}</div>${kind === "group" && affectedCustomers.length ? `<label class="choice-item" style="margin-top:var(--space-4)"><input id="stopCascadeGroup" type="checkbox"><span>完整级联停用全部 ${affectedCustomers.length} 家客户单位及 ${affectedPeople.length} 名有效关键人</span></label>` : ""}${kind === "customer" && affectedPeople.length ? `<label class="choice-item" style="margin-top:var(--space-4)"><input id="stopCascade" type="checkbox"><span>完整级联停用该单位全部 ${affectedPeople.length} 名有效关键人</span></label>` : ""}${kind === "department" && affectedPeople.length ? `<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>替代客户部门</label><select class="input" id="stopReplacementDepartment"><option value="">请选择同一客户公司内的正常部门</option>${replacementDepartments.map((department) => `<option value="${department.id}">${department.name}</option>`).join("")}</select><div class="list-sub">仅迁移当前任职，历史任职保留原部门名称</div></div>` : ""}<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>停用原因</label><textarea class="input" id="stopReason" minlength="5" maxlength="500" required placeholder="请填写 5-500 字停用原因"></textarea></div><div class="role-note danger-note">${kind === "contact" && contactRequiresApproval ? `审批通过后停用，${unfinishedTasks.length} 条未完成任务将按规则关闭。` : kind === "contact" ? `确认后立即停用，${unfinishedTasks.length} 条未完成任务将按规则关闭。` : "确认后立即停用。该对象不再出现在正常列表、可选项及经营统计中，未完成任务将关闭，历史记录保留。"}</div>${contactRequiresApproval ? approvalPeopleHtml("contact-disable","contact",obj.id) : ""}</div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn ${kind === "contact" && contactRequiresApproval ? "btn-primary" : "btn-danger"}" type="submit">${kind === "contact" && contactRequiresApproval ? "提交审批" : "确认停用"}</button></div></form>`,
        );
        $("#stopForm").onsubmit = (e) => {
          e.preventDefault();
          if (kind === "customer" && affectedPeople.length && !$("#stopCascade").checked)
            return toast("客户单位存在有效关键人，必须完整级联停用或先完成调岗");
          if (
            kind === "group" &&
            affectedCustomers.length &&
            !$("#stopCascadeGroup").checked
          )
            return toast("集团存在正常客户单位，必须选择完整级联停用");
          if (
            kind === "department" &&
            affectedPeople.length &&
            !$("#stopReplacementDepartment").value
          )
            return toast("客户部门仍有当前任职引用，请选择同一客户公司内的替代部门");
          const actionAt = recordCreatedAt();
          const reason = $("#stopReason").value.trim();
          if (kind === "contact" && contactRequiresApproval) {
            if (reason.length < 5 || reason.length > 500)
              return toast("停用原因须为 5-500 字");
            return submitBusinessApproval({
              templateKey: "contact-disable",
              title: `停用关键人 · ${obj.name}`,
              formData: { contactId: String(obj.id), reason },
              reason,
              targetObject: `关键人 · ${obj.name}`,
              targetKind: "contact",
              targetId: obj.id,
              extra: {
                taskHandle: "关闭未完成任务并记录原因",
                impactSnapshot: {
                  customers: 1,
                  people: 1,
                  tasks: unfinishedTasks.length,
                  approvals: 0,
                },
              },
            });
          }
          const replacement =
            kind === "department" && affectedPeople.length
              ? replacementDepartments.find(
                  (department) =>
                    department.id === Number($("#stopReplacementDepartment").value),
                )
              : null;
          if (kind === "group") {
            affectedCustomers.forEach((company) => {
              company.archived = true;
              company.pendingStop = false;
            });
            affectedPeople.forEach((person) => {
              person.archived = true;
              person.pendingStop = false;
            });
            const groupIndex = customerGroupNames.indexOf(obj.name);
            if (groupIndex >= 0) customerGroupNames.splice(groupIndex, 1);
            pendingGroupStops.delete(obj.name);
          } else {
            obj.archived = true;
            obj.pendingStop = false;
          }
          if (kind === "customer")
            affectedPeople.forEach((person) => {
              person.archived = true;
              person.pendingStop = false;
            });
          affectedPeople.forEach((person) =>
            tasks
              .filter(
                (task) =>
                  (kind === "contact" ? contactStopTask(task, person) : task.person === person.name) &&
                  !["done", "cancelled"].includes(task.status),
              )
              .forEach((task) => {
                task.status = "cancelled";
                task.closeReason = `${obj.name}已停用：${reason}`;
              }),
          );
          if (kind === "department" && replacement)
            affectedPeople.forEach((person) => {
              person.department = replacement.name;
              person.updatedAt = actionAt;
            });
          archivedItems.unshift({
            id: Date.now(),
            name: obj.name,
            type: kindName,
            parent:
              kind === "group"
                ? "客户组织"
                : obj.company || obj.group || "客户组织",
            reason,
            date: actionAt.slice(0, 10),
            operator: currentUser.name,
            status: "已停用",
            targetKind: kind,
            targetId: normalizedId,
            region: obj.region || (kind === "group" ? "公司全局" : "山东区域"),
            effectiveAt: actionAt,
            recoveryResult: "未恢复",
            confirmationResult: "已确认",
            taskHandle: "关闭未完成任务并记录原因",
            impact: `${affectedCustomers.length ? `客户单位 ${affectedCustomers.length} 家，` : ""}关键人/任职 ${affectedPeople.length}，未完成任务 ${unfinishedTasks.length}`,
            businessNumber:
              kind === "group" ? customerGroupNumbers[obj.name] : "",
            groupSnapshot:
              kind === "group"
                ? {
                    groupNumber: customerGroupNumbers[obj.name],
                    industry: customerGroupIndustries[obj.name] || "",
                    creditCode: customerGroupCreditCodes[obj.name] || "",
                  }
                : null,
          });
          closeOverlay();
          renderPage();
          toast(kind === "contact" ? "停用成功" : "停用已直接生效并记录操作历史");
        };
      }
