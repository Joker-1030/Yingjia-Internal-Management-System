      // Working Demo only. Simulate a bound member and external events without network access.
      const wxPhone = $("#wxPhone");
      const wxMember = "wx-004";
      let wxTab = "home", wxMessageId = null, wxStopHead = null;

      function wxLinkedAccount() {
        const links = wecomBindings.filter(b => b.wecomId === wxMember);
        if (links.length !== 1 || !wecomEmployees.some(e => e.id === wxMember && e.status === "在职")) return null;
        const code = links[0].employeeCode;
        if (wecomBindings.filter(b => b.employeeCode === code).length !== 1) return null;
        const employee = employees.find(e => e.code === code);
        const account = accounts.find(a => a.username === "pm");
        return employee?.status === "在职" && employee.accountStatus === "启用" &&
          account?.name === employee.name && !activeLoginFailureState(account)?.lockedUntil ? account : null;
      }

      function wxShow() {
        const account = wxLinkedAccount();
        if (!account || (currentUser && currentUser !== account)) {
          wxPhone.innerHTML = '<div class="wx-panel"><h2>无法进入应用</h2>企微身份未绑定或账号不可用，请联系人事或管理员。<p><button class="btn" data-wx="exit">返回</button></p></div>';
        } else {
          if (!currentUser) {
            completeLogin(account, "企微免登演示");
            $("#toast").classList.add("hidden");
          }
          renderWx();
        }
        wxPhone.hidden = false;
        document.body.classList.add("wx-mode");
      }

      function wxTasks() {
        const ids = new Set(dashboardTodoItems().filter(x => x.action === "task-detail").map(x => x.id));
        return tasks.filter(t => ids.has(t.id) && taskCanTakeAction(t))
          .sort((a,b) => a.due.localeCompare(b.due));
      }

      const wxIcons = {
        quick:"M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M16 8l2 2 4-4",
        "opportunity-create":"M9 17h6m-5 4h4M8 14a7 7 0 1 1 8 0l-1 3H9z M12 6v6 M9 9h6",
        "project-create":"M4 5h6l2 3h9v12H3V5z M12 11v6m-3-3h6",
        "teacher-schedule":"M3 5h18v16H3z M7 3v4m10-4v4M3 10h18M8 15l3 3 5-5",
        projects:"M4 4h16v16H4z M8 8h8m-8 4h8m-8 4h4",
        opportunities:"M4 18l5-6 4 3 7-10m-6 0h6v6 M4 21h16",
        home:"M3 10l9-7 9 7v11h-6v-7H9v7H3z",
        todos:"M8 5H4v16h16V5h-4 M8 3h8v5H8z M8 14l3 3 5-6",
      };
      function wxIcon(key) {
        return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${wxIcons[key]}"/></svg>`;
      }
      const wxLinks = [
        ["quick","客户维系"], ["opportunity-create","新增商机"], ["project-create","项目立项"],
        ["teacher-schedule","老师排期"], ["projects","我的项目"], ["opportunities","我的商机"]
      ];
      const wxFilters = {all:"全部", late:"已逾期", today:"今日待办", soon:"即将到期"};
      let wxFilter = "all";
      function wxBucket(item) {
        const day = item.due?.slice(0,10);
        if (!day) return "";
        return day < DEMO_TODAY ? "late" : day === DEMO_TODAY ? "today" : "soon";
      }
      function wxItemKey(item) {
        return encodeURIComponent(JSON.stringify([item.category,item.id,item.opportunityId,item.projectId,item.recommendationId,item.title]));
      }
      function wxStageCard(title, analysis, labelFor = label => label) {
        if (!analysis) return `<section class="wx-panel"><h2>${title}概况</h2><p class="wx-empty">${title}数据暂不可用</p></section>`;
        const { total, groups } = analysis;
        const colors = ["#4274d9","#25a49a","#e59c36","#8661c9","#8094ad","#cf7181"];
        let cursor = 0;
        const segments = groups.map(({value}, i) => {
          const start = cursor;
          if (total) cursor += value / total * 100;
          return `${colors[i]} ${start}% ${cursor}%`;
        });
        const ring = total ? `conic-gradient(${segments.join(",")})` : "#e6ebf3";
        return `<section class="wx-panel wx-stage">
          <h2>${title}概况</h2>
          <div class="wx-stage-body">
            <div class="wx-ring" style="background:${ring}">
              <div><small>${title}总数</small><strong>${total}</strong></div>
            </div>
            <ul>${groups.map(({label,value,share},i) => `
              <li><span><i style="background:${colors[i]}"></i>${escapeNotificationHtml(labelFor(label))}</span>
              <b>${value}</b><span>${share == null ? "—" : dashboardPercent(share)}</span></li>`).join("")}
            </ul>
          </div></section>`;
      }

      function wxStageOverview() {
        const sales = salesWorkbenchAllowed()
          ? wxStageCard("商机", salesOverviewGroups(salesWorkbenchOpportunities(), "stage", "count"), salesStageLabel) : "";
        const projectsCard = hasPermission("projects")
          ? wxStageCard("项目", dashboardProjectAnalysis(dashboardProjectSummary(), "stage", "count", "")) : "";
        return sales + projectsCard;
      }

      function wxHomeContent(line) {
        const esc = escapeNotificationHtml;
        const todos = dashboardTodoItems();
        const list = key => key === "all" ? todos : todos.filter(t => wxBucket(t) === key);
        const renderList = key => list(key).map(item => {
          const task = item.action === "task-detail" && tasks.find(t => t.id === item.id);
          const opp = item.opportunityId && salesVisibleOpportunities().find(o => o.id === item.opportunityId);
          const title = task ? "关键人维系" : opp ? "商机跟进" : item.title;
          const desc = task ? task.company + " · " + task.person : opp ? opp.name : item.detail;
          const action = task ? "task" : opp && salesCanProgress(opp) ? "follow" : "view";
          const command = action === "task" ? "去维系" : action === "follow" ? "去跟进" : "查看";
          const date = item.due ? `<small class="${wxBucket(item) === "late" ? "wx-late" : ""}">${wxBucket(item) === "late" ? "逾期 " : ""}${esc(item.due.slice(0,10))}</small>` : "";
          return line(action, action === "task" ? task.id : wxItemKey(item), title, desc, command + " ›" + date);
        }).join("") || `<p class="wx-empty">${key === "today" ? "今日暂无到期待办" : "暂无相关待办"}</p>`;
        const undated = todos.filter(item => !wxBucket(item)).length;
        if (wxTab === "todos") return `<section class="wx-panel"><h2 class="wx-heading">我的待办${undated && wxFilter === "all" ? `<small>含 ${undated} 项无截止日期</small>` : ""}</h2>
          <div class="wx-filters">${Object.entries(wxFilters).map(([key,label]) =>
            `<button data-wx="filter" data-key="${key}" aria-pressed="${wxFilter === key}">${label}<b>${list(key).length}</b></button>`).join("")}</div>
          ${renderList(wxFilter)}</section>`;
        const hour = Number(new Date().toLocaleTimeString("en-GB",{timeZone:"Asia/Shanghai",hour:"2-digit",hourCycle:"h23"}));
        const greeting = hour < 12 ? "上午好" : hour < 18 ? "下午好" : "晚上好";
        const { companies, people } = dashboardBusinessRows();
        const coverage = dashboardCoverageRate(companies, people);
        const covered = new Set(people.map(person => person.company));
        const uncovered = companies.filter(company => !covered.has(company.name)).length;
        const stats = hasDataObject("客户单位") && hasDataObject("关键人") ? `
          <section class="wx-panel wx-overview">
            <h2>客户概况</h2>
            <div class="wx-metrics">
              <div>负责客户<b>${companies.length}<small>家</small></b></div>
              <div>有效关键人<b>${people.length}<small>人</small></b></div>
              <div>未覆盖客户<b>${uncovered}<small>家</small></b></div>
            </div>
            <div class="wx-coverage">关键人覆盖率<b>${dashboardPercent(coverage)}</b></div>
            ${coverage == null ? "" : `<progress aria-label="关键人覆盖率" max="100" value="${coverage}"></progress>`}
          </section>` : "";
        return `<div class="wx-greeting">${greeting}，${esc(currentUser.name)}</div>${stats}
          <section class="wx-panel"><h2>快捷操作</h2><div class="wx-grid">${wxLinks.filter(([key])=>key === "quick" ? canCreateMaintenanceRecord() : canAccessPage(key) && (key !== "opportunity-create" || salesCanCreate())).map(([key,label]) =>
            `<button data-wx="${key === "quick" ? "quick" : "link"}" data-key="${key}"><span>${wxIcon(key)}</span>${label}${key !== "quick" ? '<i aria-label="电脑版打开">↗</i>' : ""}</button>`).join("")}</div></section>
          <small class="wx-pc-note">↗ 标记的功能将在电脑版打开</small>
          ${wxStageOverview()}`;
      }

      function wxDesktop(page) {
        if (!canAccessPage(page)) return toast("当前账号无法访问");
        document.body.classList.remove("wx-mode");
        wxPhone.hidden = true;
        salesNavigate(page);
        renderNav();
      }

      function renderWx() {
        const esc = escapeNotificationHtml;
        const rows = wxTasks();
        const mine = approvals.filter(a => a.templateKey === "contact-disable" && a.applicant === currentUser.name);
        const pending = mine.filter(a => a.status === "pending");
        const actions = [
          ["home", "首页"], ["todos", "待办"]
        ];
        const line = (action, id, label, sub, tail) =>
          `<button class="wx-line" data-wx="${action}" data-key="${id}"><span><b>${esc(label)}</b><small>${esc(sub)}</small></span><strong>${tail}</strong></button>`;
        let html = "";
        const active = ["todos","message"].includes(wxTab) ? "todos" : "home";
        if (wxTab === "home" || wxTab === "todos") {
          html = wxHomeContent(line);
        } else if (wxTab === "quick") {
          html = `<h2>客户维系</h2>
            <button data-wx="record" class="btn btn-primary wx-record">＋ 新增维系记录</button>
            ${line("stop","",approvalDirect() ? "关键人停用" : "关键人停用申请","选择关键人并填写停用原因","进入 ›")}
            ${line("history","","申请进度","查看企微审批结果",pending.length ? pending.length + " 项审批中 ›" : "查看 ›")}`;
        } else if (wxTab === "message") {
          if (wxMessageId == null) wxMessageId = rows.find(t => t.due <= DEMO_TODAY)?.id;
          const task = rows.find(t => t.id === wxMessageId);
          html = `<small>企微应用消息模拟</small><h2>关键人维系提醒</h2>${task ?
            `<p>您有一项维系任务待处理。</p><p>截止日期　${esc(task.due)}</p><button class="btn btn-primary" data-wx="task" data-key="${task.id}">立即维系 ›</button>` :
            "<p>任务已处理或当前不可办理。</p>"}`;
        } else if (wxTab === "history") {
          const labels = {pending:"审批中", rejected:"已驳回", withdrawn:"已撤回", approved:"已通过", processing_failed:"已通过 · 业务处理失败"};
          html = '<h2>我发起的停用申请</h2>' + (mine.map(a =>
            `<article><b>${esc(a.targetObject)} · ${labels[a.status] || esc(a.status)}</b>
             <small>${esc(a.stopCompany)} · ${esc(a.date)}</small><p>${esc(a.reason)}</p>
             ${a.status === "approved" ? "已停用，关闭 " + a.closedTaskCount + " 条任务" : a.status === "pending" ? "等待企微审批，关键人仍可用" : ""}
             <small>${esc(a.code)}</small></article>`).join("") || "暂无申请");
        } else {
          const people = scopedContacts().filter(c => contactIsActive(c) && canRequestObjectStop("contact", c));
          html = `<h2>选择要停用的关键人</h2><input class="input" id="wxSearch" type="search" placeholder="搜索姓名或客户公司" aria-label="搜索姓名或客户公司">
            ${people.map(c => line("person", c.id, c.name, c.company, contactStopPending(c.id) ? "查看进度" : approvalDirect() ? "停用" : "申请停用")).join("")}
            <p id="wxNone" ${people.length ? "hidden" : ""}>暂无匹配的关键人</p>`;
        }
        wxPhone.innerHTML = `<div class="wx-frame">
          <div class="wx-tools">企微模拟 · 陈经理<button data-wx="message">应用消息</button><button data-wx="exit">返回 PC</button></div>
          <header>${["stop","history"].includes(wxTab) ? '<button class="wx-back" data-wx="quick">‹ 客户维系</button>' : ""}<b>英嘉管理</b></header>
          <div class="wx-scroll">${!["home","todos"].includes(wxTab) ? `<div class="wx-panel">${html}</div>` : html}
          ${wxTab === "history" ? pending.map(a => `<div class="wx-sim">演示工具 · 模拟企微回调<br>${esc(a.title)}
            <div>${[["approved","通过"],["rejected","驳回"],["withdrawn","撤回"]].map(([key,label])=>`<button class="btn" data-key="${a.id}" data-wx="${key}">${label}</button>`).join("")}</div></div>`).join("") : ""}
          </div>
          <nav>${actions.map(([key,label]) => `<button aria-pressed="${active === key}" data-wx="${key}">${wxIcon(key)}${label}</button>`).join("")}</nav></div>`;
        if ($("#wxSearch")) $("#wxSearch").oninput = e => {
          const lines = [...wxPhone.querySelectorAll(".wx-line")];
          lines.forEach(btn => btn.hidden = !btn.firstElementChild.textContent.includes(e.target.value.trim()));
          $("#wxNone").hidden = lines.some(btn => !btn.hidden);
        };
      }

      wxPhone.onclick = event => {
        const button = event.target.closest("[data-wx]");
        if (!button) return;
        const {wx, key} = button.dataset;
        if (wx === "exit") {
          document.body.classList.remove("wx-mode");
          wxPhone.hidden = true;
          return;
        }
        if (wx === "openAlert") {
          wxTab = "message";
          wxShow();
          if (!currentUser || currentUser !== wxLinkedAccount()) return;
          if (wxTasks().some(t => t.id === wxMessageId)) openCompleteTask(wxMessageId);
          return;
        }
        if (!currentUser || wxLinkedAccount() !== currentUser) return wxShow();
        if (wx === "filter" || wx === "todos") {
          wxFilter = wx === "filter" ? key : "all";
          wxTab = "todos";
          return renderWx();
        }
        if (wx === "link") {
          if (!wxLinks.some(([page]) => page === key) || !canAccessPage(key)) return;
          if (key === "projects") projectListTab = "mine";
          if (key === "opportunities") salesListTab = "list";
          wxDesktop(key);
          return toast("已打开电脑版，可从侧栏返回企微 H5 预览");
        }
        if (wx === "follow" || wx === "view") {
          const item = dashboardTodoItems().find(row => wxItemKey(row) === key);
          if (item?.opportunityId) {
            const opp = salesVisibleOpportunities().find(o => o.id === item.opportunityId);
            if (opp && salesCanProgress(opp)) return openSalesFollowupModal(opp);
            if (!opp) return toast("商机已不可用");
            selectedOpportunityId = opp.id;
            opportunityDetailTab = "overview";
            opportunityDetailContext = "sales";
            return wxDesktop("opportunity-detail");
          }
          if (item?.projectId) {
            selectedProjectId = item.projectId;
            projectDetailTab = "basic";
            return wxDesktop("project-detail");
          }
          if (item?.recommendationId) {
            wxDesktop("dashboard");
            return openTeacherRecommendation(item.recommendationId);
          }
          return toast("事项已变化，请重新查看");
        }
        if (wx === "task") {
          const t = wxTasks().find(t => String(t.id) === key);
          if (!t) return toast("任务已处理或不可办理");
          return openCompleteTask(t.id);
        }
        if (wx === "record") return openRecord();
        if (wx === "person") {
          if (!contactStopPending(key)) {
            wxStopHead = approvals[0];
            return openStopObject("contact", key);
          }
          wxTab = "history";
        } else if (["approved","rejected","withdrawn"].includes(wx)) {
          const a = approvals.find(a => String(a.id) === key && a.applicant === currentUser.name && a.templateKey === "contact-disable");
          if (!a || a.status !== "pending") return;
          syncWecomProjectResult({code:a.code, status:wx, operator:wx === "withdrawn" ? a.applicant : a.expectedApprover,
            time:recordCreatedAt()}, "contact-disable", applyContactStopResult);
          renderPage();
        } else wxTab = wx;
        renderWx();
      };

      // Existing forms own validation, saving and PC rendering. Refresh after they close.
      new MutationObserver(() => {
        if (wxPhone.hidden || $("#modalLayer").childElementCount) return;
        if (wxStopHead !== approvals[0] && currentPage === "approvals" && wxTab === "stop" && approvals[0]?.templateKey === "contact-disable")
          wxTab = "history";
        wxShow();
      }).observe($("#modalLayer"), {childList:true});
      $("#wxLaunch").onclick = () => {
        wxTab = "home";
        wxShow();
      };
      $("#wxResume").onclick = wxShow;
      $("#wxAlert").onclick = () => {
        // A historical reminder from the seeded PM account. Recheck ownership after sign-in.
        wxMessageId = 202;
        const task = tasks.find(t => t.id === wxMessageId);
        wxPhone.innerHTML = `<div class="wx-frame"><div class="wx-tools">企微应用消息模拟<button data-wx="exit">返回登录页</button></div>
          <div class="wx-scroll"><div class="wx-panel"><small>英嘉管理</small><h2>关键人维系提醒</h2>
          <p>您有一项维系任务待处理。</p><p>截止日期　${escapeNotificationHtml(task?.due)}</p>
          <button class="btn btn-primary" data-wx="openAlert">立即维系 ›</button></div></div></div>`;
        wxPhone.hidden = false;
        document.body.classList.add("wx-mode");
      };
      new MutationObserver(() => {
        $("#wxResume").hidden = currentUser?.username !== "pm";
      }).observe($("#appView"), {attributes:true,attributeFilter:["class"]});
      if (location.hash === "#wecom-h5") {
        history.replaceState(null, "", "#dashboard");
        wxShow();
      }
