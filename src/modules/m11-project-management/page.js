      const PROJECT_STAGES = ["已立项", "进行中", "已交付", "已完成", "已取消", "已中止"];
      const PROJECT_TODO_LABELS = ["资料待上传", "待评价", "金额确认", "待回款"];
      const PROJECT_ACTION_TODO_LABELS = [
        "确认 AI 项目交付",
        "资料待上传",
        "待评价",
        "金额确认",
      ];
      const PROJECT_TYPES = ["培训项目", "AI软件项目"];
      const PROJECT_LIST_FILTER_DEFAULTS = {
        id: "",
        name: "",
        type: "",
        stage: "",
        todo: "",
        customer: "",
        area: "",
        owner: "",
        startFrom: "",
        endTo: "",
      };
      function createProjectListFilters() {
        return { ...PROJECT_LIST_FILTER_DEFAULTS };
      }
      function createDirectorProjectListFilterStates() {
        return {
          mine: {
            draft: createProjectListFilters(),
            applied: createProjectListFilters(),
          },
          all: {
            draft: createProjectListFilters(),
            applied: createProjectListFilters(),
          },
        };
      }
      let projectListTab = "mine";
      let projectPaymentTab = "pending";
      let directorProjectListUser = "";
      let directorProjectListFilterStates =
        createDirectorProjectListFilterStates();
      function ensureDirectorProjectListState() {
        if (currentUser?.role !== "director") return;
        const userKey = `${currentUser.username || ""}:${currentUser.name}`;
        if (directorProjectListUser === userKey) return;
        directorProjectListUser = userKey;
        projectListTab = "mine";
        directorProjectListFilterStates =
          createDirectorProjectListFilterStates();
        const paginationState = unifiedTablePaginationStates["m11-projects"];
        if (paginationState) paginationState.page = 1;
      }
      function activeDirectorProjectListFilters() {
        return directorProjectListFilterStates[projectListTab];
      }
      const DEMO_NOW = `${DEMO_TODAY} 12:00`;
      const PROJECT_MATERIAL_CATEGORIES = {
        "培训项目": [
          { name: "授课视频", required: true, kinds: ["video"] },
          { name: "项目照片", required: true, kinds: ["image"] },
          { name: "项目验收报告", required: true, kinds: ["document"] },
          { name: "课程实例", required: false, kinds: ["image", "video", "document"] },
          { name: "教材或讲义", required: true, kinds: ["document"] },
          { name: "操作手册", required: false, kinds: ["document"] },
          { name: "复盘 PPT", required: false, kinds: ["document"] },
          { name: "总结长图或回顾视频", required: false, kinds: ["image", "video"] },
          { name: "其他", required: false, kinds: ["image", "video", "document"] },
        ],
        "AI软件项目": [
          { name: "项目验收报告", required: true, kinds: ["document"] },
          { name: "操作手册", required: true, kinds: ["document"] },
          { name: "交付版本或成果说明", required: true, kinds: ["document"] },
          { name: "部署或开通证明", required: true, kinds: ["image", "document"] },
          { name: "项目实施总结", required: true, kinds: ["document"] },
          { name: "其他", required: false, kinds: ["image", "video", "document"] },
        ],
      };
      const PROJECT_FILE_EXTENSION_RULES = {
        ".mp4": { mime: "video/mp4", kind: "video" },
        ".mov": { mime: "video/quicktime", kind: "video" },
        ".jpg": { mime: "image/jpeg", kind: "image" },
        ".jpeg": { mime: "image/jpeg", kind: "image" },
        ".png": { mime: "image/png", kind: "image" },
        ".pdf": { mime: "application/pdf", kind: "document" },
        ".doc": { mime: "application/msword", kind: "document" },
        ".docx": {
          mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          kind: "document",
        },
        ".xls": { mime: "application/vnd.ms-excel", kind: "document" },
        ".xlsx": {
          mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          kind: "document",
        },
        ".ppt": { mime: "application/vnd.ms-powerpoint", kind: "document" },
        ".pptx": {
          mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          kind: "document",
        },
      };
      const PROJECT_FILE_KIND_RULES = {
        video: { maxBytes: 2 * 1024 * 1024 * 1024, maxCount: 20, label: "视频" },
        image: { maxBytes: 20 * 1024 * 1024, maxCount: 100, label: "图片" },
        document: { maxBytes: 100 * 1024 * 1024, maxCount: 20, label: "文档" },
      };
      const DANGEROUS_FILE_EXTENSIONS = [
        ".exe", ".bat", ".cmd", ".com", ".scr", ".sh", ".js", ".vbs", ".ps1",
        ".msi", ".apk", ".jar", ".zip", ".rar", ".7z", ".tar", ".gz",
        ".docm", ".xlsm", ".pptm", ".enc", ".lock",
      ];
      let projectMaterialResults = { accountKey: "", projectId: "", items: [] };
      const PROJECT_HISTORY_PAGE_SIZE = 10;
      const PROJECT_HISTORY_CATEGORY_ORDER = [
        "状态变更",
        "基本信息",
        "时间与金额",
        "商业资源",
        "项目人员",
        "项目资料",
        "满意度",
      ];
      let projectHistoryPagination = {
        projectId: "",
        responsibility: 1,
        change: 1,
      };

      function resetProjectHistoryPagination(projectId = "") {
        projectHistoryPagination = {
          projectId,
          responsibility: 1,
          change: 1,
        };
      }
      function ensureProjectHistoryPagination(projectId) {
        if (projectHistoryPagination.projectId !== projectId)
          resetProjectHistoryPagination(projectId);
      }

      function projectCustomerFacts(project) {
        return project?.customerSnapshot || null;
      }
      function isProjectDeleted(project) {
        return Boolean(project?.deletedAt);
      }
      function customerStableCode(customer) {
        if (!customer) return "—";
        return customer.companyCode || String(customer.id);
      }
      function isEcosystemProject(project) {
        return project?.resourceType === "平台师资合作";
      }
      function validEcosystemEmployee(employee) {
        const account = employee && accounts.find(item => item.employeeCode === employee.code || (!item.employeeCode && item.name === employee.name));
        return Boolean(employee && employee.status === "在职" && employee.accountStatus === "启用" && account && !account.disabled &&
          employeeHasRole(employee, "生态合作员") && ecosystemDepartmentsAllowed(employeeDepartmentNames(employee)));
      }
      function currentEcosystemEmployee() {
        const employee = employees.find((item) => item.code === currentUser?.employeeCode ||
          (!currentUser?.employeeCode && item.name === currentUser?.name));
        return validEcosystemEmployee(employee) ? employee : null;
      }
      function ecosystemProjectOwnerCode(project) {
        return project.currentOwnerId || project.ownerSnapshotId || employees.find((item) => item.name === (project.currentOwner || project.ownerSnapshot))?.code || "";
      }
      function projectOwnedByCurrentUser(project) {
        if (isEcosystemProject(project)) {
          const employee = currentEcosystemEmployee();
          return Boolean(employee && ecosystemProjectOwnerCode(project) === employee.code);
        }
        return projectCurrentOwner(project) === currentUser?.name;
      }
      function ecosystemEmployeeProjectCandidates(employeeCode) {
        return projects.filter((project) => !isProjectDeleted(project) && isEcosystemProject(project) &&
          PROJECT_RESPONSIBILITY_TRANSFER_STAGES.has(project.stage) && ecosystemProjectOwnerCode(project) === employeeCode);
      }
      function ecosystemReceiverCandidates(employeeCode) {
        return employees.filter((employee) => employee.code !== employeeCode && validEcosystemEmployee(employee));
      }
      function prepareEcosystemProjectTransfer(employeeCode, receiverCode, expectedIds, expectedOpportunityIds) {
        const owned = ecosystemEmployeeProjectCandidates(employeeCode);
        const ids = owned.map(project => project.id).sort();
        if (expectedIds && JSON.stringify(ids) !== JSON.stringify([...expectedIds].sort()))
          return { ok: false, error: "项目责任已变化，请重新打开员工操作" };
        const ownedOpportunities = ecosystemEmployeeOpportunityCandidates(employeeCode);
        const opportunityIds = ownedOpportunities.map(item => item.id).sort();
        if (expectedOpportunityIds && JSON.stringify(opportunityIds) !== JSON.stringify([...expectedOpportunityIds].sort()))
          return {ok:false,error:"商机责任已变化，请重新打开员工操作"};
        const receiver = employees.find(employee => employee.code === receiverCode);
        if ((owned.length || ownedOpportunities.length) && (!receiver || receiver.code === employeeCode || !validEcosystemEmployee(receiver)))
          return { ok: false, error: "请选择另一名有效生态合作员接收项目及商机" };
        if (owned.some(project => project.responsibilityHistory != null && !Array.isArray(project.responsibilityHistory)))
          return { ok: false, error: "项目责任历史不可用，项目和员工保持不变" };
        if (ownedOpportunities.some(item => item.reassignments != null && !Array.isArray(item.reassignments)))
          return {ok:false,error:"商机责任历史不可用，项目、商机和员工保持不变"};
        return { ok: true, employeeCode, receiverCode, receiver, ids, owned, opportunityIds, ownedOpportunities };
      }
      function applyEcosystemProjectTransfer(plan, audit) {
        if (!canEmployeeAction("employees.edit_employee") && !canEmployeeAction("employees.suspend_employee"))
          return { ok: false, error: "当前角色无权处理项目交接" };
        if (!plan?.ok) return { ok: false, error: "项目交接方案无效" };
        const checked = prepareEcosystemProjectTransfer(plan.employeeCode, plan.receiverCode, plan.ids, plan.opportunityIds);
        if (!checked.ok) return checked;
        const snapshots = [...checked.owned, ...checked.ownedOpportunities].map(item => [item, JSON.parse(JSON.stringify(item))]);
        try {
        checked.owned.forEach(project => {
          const fromOwner = projectCurrentOwner(project);
          project.currentOwnerId = checked.receiver.code;
          project.currentOwner = checked.receiver.name;
          project.responsibilityHistory = [...(project.responsibilityHistory || []), {
            type: "ecosystem_project_transfer", fromOwner, toOwner: checked.receiver.name,
            fromOwnerCode: plan.employeeCode, toOwnerCode: checked.receiver.code,
            effectiveAt: audit.effectiveAt, operator: currentUser.name, reason: audit.reason,
          }];
        });
        checked.ownedOpportunities.forEach(item => {
          salesCapturePerformance(item);
          item.reassignments = [...(item.reassignments || []), {
            before:salesOpportunityOwnerName(item), after:checked.receiver.name, fromOwnerCode:plan.employeeCode,
            toOwnerCode:checked.receiver.code, reason:audit.reason, operator:currentUser.name,
            time:audit.effectiveAt, source:"生态员工交接",
          }];
          item.owner = checked.receiver.name;
          item.ownerCode = checked.receiver.code;
          item.updatedAt = audit.effectiveAt;
        });
        } catch (error) {
          snapshots.forEach(([project, snapshot]) => {
            Object.keys(project).forEach(key => delete project[key]);
            Object.assign(project, snapshot);
          });
          return { ok: false, error: "生态交接失败，原项目及商机保持不变" };
        }
        return { ok: true, projectIds: checked.ids, opportunityIds: checked.opportunityIds };
      }
      function ecosystemTransferFieldHtml(employeeCode, id) {
        return `<div class="form-group full"><label class="form-label" for="${id}"><span class="required-marker" aria-hidden="true">*</span>生态项目及商机接收人</label><select class="input" id="${id}" required><option value="">请选择另一名生态合作员</option>${ecosystemReceiverCandidates(employeeCode).map(employee => `<option value="${employee.code}">${escapeHtml(employee.name)} · ${employee.code}</option>`).join("")}</select></div>`;
      }
      function projectCurrentOwner(project) {
        if (project.stage === "已取消")
          return project.currentOwner || project.cancelledOwner || project.ownerSnapshot || "—";
        if (project.stage === "已中止")
          return project.currentOwner || project.terminatedOwner || project.ownerSnapshot || "—";
        if (isEcosystemProject(project))
          return employees.find(employee => employee.code === ecosystemProjectOwnerCode(project))?.name || project.currentOwner || project.ownerSnapshot || "待配置";
        const facts = projectCustomerFacts(project);
        const resolvedOwner = facts ? resolveProjectOwner(facts) : "";
        return resolvedOwner || project.currentOwner || "待配置";
      }
      function projectRegionScope(project) {
        if (isEcosystemProject(project)) return "";
        const facts = projectCustomerFacts(project);
        if (!facts) return "待配置区域";
        const region = regionForCompany(facts);
        return region ? regionScopeName(region) : facts.region || "待配置区域";
      }
      function projectArea(project) {
        const facts = projectCustomerFacts(project);
        return facts ? adminArea(facts) : "—";
      }
      function financeCanReadAllProjects() {
        const employee = employees.find(item => item.code === currentUser?.employeeCode || (!currentUser?.employeeCode && item.name === currentUser?.name));
        return Boolean(currentUser && !currentUser.disabled && employee?.status === "在职" && employee.accountStatus === "启用" && employeeHasRole(employee, "财务") &&
          currentRoleTemplateNames().includes("财务") && hasPermission("projects") && hasOperationPermission("projects.view"));
      }
      function marketVpProjectPermission(operation) {
        if (!currentUser || currentUser.disabled ||
            !currentRoleTemplateNames().includes("市场副总")) return false;
        return marketVpEmployeePermission(currentUser.employeeCode, operation);
      }
      function marketVpEmployeePermission(code, operation) {
        const actor = employees.find(employee => employee.code === code);
        const permissions = roleOperationPermissions["市场副总"];
        return actor?.status === "在职" && actor.accountStatus === "启用" && employeeHasRole(actor, "市场副总") &&
          systemRoleTemplates.some(role => role.name === "市场副总" && role.permissions.includes("projects")) &&
          permissions.includes("projects.view") && permissions.includes(operation);
      }
      function canCreateCompanyProjects() {
        return Boolean(currentUser?.fullAccess || marketVpProjectPermission("projects.create"));
      }
      function canStartProjectCreation() {
        return Boolean(currentUser && !currentUser.disabled && hasPermission("projects") &&
          hasOperationPermission("projects.create"));
      }
      function projectIsVisibleToCurrentUser(project) {
        if (!currentUser || currentUser.disabled || !project || isProjectDeleted(project) || !hasPermission("projects") || !hasOperationPermission("projects.view")) return false;
        const facts = projectCustomerFacts(project);
        if (!facts) return false;
        if (financeCanReadAllProjects() || currentUser.fullAccess || currentUser.role === "president" || marketVpProjectPermission("projects.view"))
          return true;
        if (isEcosystemProject(project)) return projectOwnedByCurrentUser(project);
        if (currentUser.role === "director")
          return companyInCurrentManagedRegion(facts);
        if (currentUser.role === "pm")
          return companyIsVisible(facts) && projectCurrentOwner(project) === currentUser.name;
        return false;
      }
      function scopedProjects() {
        if (!currentUser) return [];
        return projects.filter(projectIsVisibleToCurrentUser);
      }
      function projectById(id) {
        return projects.find((project) => project.id === id);
      }
      function projectEditMode(project) {
        if (!projectOperableByCurrentUser(project)) return null;
        if (project.stage === "已立项" && project.startTime > DEMO_NOW)
          return "pre-start";
        if (project.stage === "进行中") return "in-progress";
        if (project.stage === "已交付") return "delivered";
        return null;
      }
      function canEditProject(project) {
        return Boolean(projectEditMode(project));
      }
      function canDeleteProject(project) {
        return Boolean(project && !isProjectDeleted(project) && currentUser?.fullAccess && hasOperationPermission("projects.delete"));
      }
      function projectChangeHistory(project) {
        return Array.isArray(project?.changeHistory) ? project.changeHistory : [];
      }
      function projectResponsibilityHistory(project) {
        return Array.isArray(project?.responsibilityHistory)
          ? project.responsibilityHistory
          : [];
      }
      function normalizedProjectHistoryTime(value) {
        const time = String(value || "").trim();
        if (!time) return "未填写";
        return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(time)
          ? `${time}:00`
          : time;
      }
      function projectHistoryCategory(field) {
        if (["主阶段", "项目状态", "AI 确认交付"].includes(field))
          return "状态变更";
        if (field === "项目名称") return "基本信息";
        if (
          [
            "开始时间",
            "结束时间",
            "系统计算天数",
            "项目确认天数",
            "项目金额",
            "项目金额（含税，元）",
            "项目金额（含税，万元）",
            "结账金额",
            "结账金额（含税，元）",
            "结账金额（含税，万元）",
          ].includes(field)
        )
          return "时间与金额";
        if (
          ["资源类型", "采购包", "课程方向", "合作形式", "平台公司"].includes(
            field,
          )
        )
          return "商业资源";
        if (["主讲师", "辅训老师", "项目助教"].includes(field))
          return "项目人员";
        if (field === "项目资料") return "项目资料";
        if (["项目满意度", "人员满意度"].includes(field)) return "满意度";
        return "基本信息";
      }
      function projectHistoryTitle(entry, changes) {
        if (entry.title) return entry.title;
        const field = changes[0]?.field;
        if (["主阶段", "项目状态"].includes(field)) {
          const after = changes[0]?.after;
          if (after === "进行中") return "项目自动开始";
          if (after === "已交付")
            return entry.operator === "系统"
              ? "培训项目自动交付"
              : "确认项目交付";
          if (after === "已完成") return "项目自动完成";
          if (after === "已取消") return "取消项目";
          if (after === "已中止") return "中止项目";
        }
        if (field === "AI 确认交付") return "确认项目交付";
        if (field === "项目资料") return "维护项目资料";
        if (["项目满意度", "人员满意度"].includes(field))
          return "修改满意度";
        return "编辑项目";
      }
      function normalizeProjectChangeEntry(entry, index) {
        const changes = (Array.isArray(entry?.changes)
          ? entry.changes
          : entry?.field
            ? [
                {
                  category: projectHistoryCategory(entry.field),
                  field: entry.field === "主阶段" ? "项目状态" : entry.field,
                  before: entry.before,
                  after: entry.after,
                },
              ]
            : []
        )
          .map((change, changeIndex) => ({ ...change, changeIndex }))
          .sort(
            (left, right) =>
              PROJECT_HISTORY_CATEGORY_ORDER.indexOf(
                left.category || projectHistoryCategory(left.field),
              ) -
                PROJECT_HISTORY_CATEGORY_ORDER.indexOf(
                  right.category || projectHistoryCategory(right.field),
                ) ||
              left.changeIndex - right.changeIndex,
          );
        const categories = [
          ...new Set([
            ...(Array.isArray(entry?.categories) ? entry.categories : []),
            ...changes.map(
              (change) => change.category || projectHistoryCategory(change.field),
            ),
          ]),
        ].sort(
          (left, right) =>
            PROJECT_HISTORY_CATEGORY_ORDER.indexOf(left) -
            PROJECT_HISTORY_CATEGORY_ORDER.indexOf(right),
        );
        return {
          ...entry,
          index,
          changes,
          categories,
          title: projectHistoryTitle(entry || {}, changes),
          operator: entry?.operator || "未填写",
          time: normalizedProjectHistoryTime(entry?.time),
          summaries: Array.isArray(entry?.summaries) ? entry.summaries : [],
          facts: Array.isArray(entry?.facts) ? entry.facts : [],
        };
      }
      function sortedProjectHistory(items, timeField) {
        return items
          .map((item, index) => ({
            item,
            index,
            time:
              normalizedProjectHistoryTime(item?.[timeField]) === "未填写"
                ? ""
                : normalizedProjectHistoryTime(item?.[timeField]),
          }))
          .sort(
            (left, right) =>
              right.time.localeCompare(left.time) || right.index - left.index,
          )
          .map((entry) => ({ ...entry.item, _historyIndex: entry.index }));
      }
      function projectHistoryPage(kind, items) {
        ensureProjectHistoryPagination(selectedProjectId || "");
        const totalPages = Math.max(
          Math.ceil(items.length / PROJECT_HISTORY_PAGE_SIZE),
          1,
        );
        projectHistoryPagination[kind] = Math.min(
          Math.max(projectHistoryPagination[kind] || 1, 1),
          totalPages,
        );
        const currentPageNumber = projectHistoryPagination[kind];
        return {
          currentPageNumber,
          totalPages,
          items: items.slice(
            (currentPageNumber - 1) * PROJECT_HISTORY_PAGE_SIZE,
            currentPageNumber * PROJECT_HISTORY_PAGE_SIZE,
          ),
        };
      }
      function projectHistoryPaginationHtml(kind, page) {
        if (page.totalPages <= 1) return "";
        const pageButtons = Array.from(
          { length: page.totalPages },
          (_, index) => index + 1,
        )
          .map(
            (pageNumber) =>
              `<button class="project-history-page-number${pageNumber === page.currentPageNumber ? " active" : ""}" type="button" data-project-history-kind="${kind}" data-project-history-page="${pageNumber}" aria-label="第 ${pageNumber} 页"${pageNumber === page.currentPageNumber ? ' aria-current="page"' : ""}>${pageNumber}</button>`,
          )
          .join("");
        return `<nav class="project-history-pagination" aria-label="${kind === "responsibility" ? "责任历史" : "变更历史"}分页"><button class="icon-btn" type="button" data-project-history-kind="${kind}" data-project-history-direction="prev" title="上一页" aria-label="上一页"${page.currentPageNumber <= 1 ? " disabled" : ""}>‹</button>${pageButtons}<button class="icon-btn" type="button" data-project-history-kind="${kind}" data-project-history-direction="next" title="下一页" aria-label="下一页"${page.currentPageNumber >= page.totalPages ? " disabled" : ""}>›</button></nav>`;
      }
      const PROJECT_RESPONSIBILITY_TRANSFER_STAGES = new Set([
        "已立项",
        "进行中",
        "已交付",
        "已完成",
        "已取消",
        "已中止",
      ]);
      function projectResponsibilityTransferCandidates(spec) {
        const cityKeys = new Set(
          spec.kind === "city_pm"
            ? (spec.owners || []).map(
                (owner) => `${owner.province}\u0000${owner.city}`,
              )
            : [],
        );
        return projects.filter((project) => {
          if (isProjectDeleted(project) || isEcosystemProject(project) || !PROJECT_RESPONSIBILITY_TRANSFER_STAGES.has(project.stage))
            return false;
          const facts = projectCustomerFacts(project);
          if (!facts) return false;
          if (spec.kind === "region_director")
            return facts.level === "省公司" && !centerResponsibilityRuleForCustomer(facts) && regionForCompany(facts)?.id === spec.region?.id;
          return facts.level !== "省公司" && regionForCompany(facts)?.id === spec.region?.id &&
            !centerResponsibilityRuleForCustomer(facts) && cityKeys.has(`${facts.province}\u0000${facts.city}`);
        });
      }
      function prepareProjectResponsibilityTransfer(spec) {
        const candidates = projectResponsibilityTransferCandidates(spec);
        const target = employees.find(
          (employee) =>
            employee.name === spec.toOwner &&
            employee.status === "在职" &&
            employee.accountStatus !== "停用",
        );
        if (candidates.length && (!spec.fromOwner || !target))
          return {
            ok: false,
            error: "项目原负责人或目标负责人已失效，地区责任保持不变",
          };
        if (
          candidates.length &&
          spec.kind === "city_pm" &&
          !employeeHasRole(target, "PM")
        )
          return {
            ok: false,
            error: "目标员工不具备当前地区 PM 资格，地区责任保持不变",
          };
        if (candidates.length && spec.fromOwner === spec.toOwner)
          return {
            ok: false,
            error: "项目原负责人和目标负责人相同，地区责任未变更",
          };
        const invalidProject = candidates.find(
          (project) =>
            projectCurrentOwner(project) !== spec.fromOwner ||
            (project.responsibilityHistory != null &&
              !Array.isArray(project.responsibilityHistory)),
        );
        if (invalidProject)
          return {
            ok: false,
            error: `项目 ${invalidProject.id} 当前负责人或责任历史已变化，地区责任保持不变`,
          };
        return {
          ok: true,
          spec,
          projectIds: candidates.map((project) => project.id).sort(),
          projects: candidates,
        };
      }
      function applyProjectResponsibilityTransfer(plan, audit) {
        if (!plan?.ok) return plan || { ok: false, error: "项目责任迁移计划无效" };
        const refreshed = prepareProjectResponsibilityTransfer(plan.spec);
        if (!refreshed.ok) return refreshed;
        if (
          refreshed.projectIds.length !== plan.projectIds.length ||
          refreshed.projectIds.some((id, index) => id !== plan.projectIds[index])
        )
          return {
            ok: false,
            error: "适用项目集合已变化，地区责任保持不变",
          };
        const snapshots = refreshed.projects.map((project) => [
          project,
          JSON.parse(JSON.stringify(project)),
        ]);
        try {
          refreshed.projects.forEach((project) => {
            project.currentOwner = plan.spec.toOwner;
            project.responsibilityHistory = [
              ...(project.responsibilityHistory || []),
              {
                type:
                  plan.spec.kind === "region_director"
                    ? "region_director_transfer"
                    : "city_responsibility_transfer",
                fromOwner: plan.spec.fromOwner,
                toOwner: plan.spec.toOwner,
                area: projectArea(project),
                effectiveAt: audit.effectiveAt,
                operator: audit.operator,
                referenceId: audit.referenceId,
                referenceType: audit.referenceType,
                reason: audit.reason,
              },
            ];
          });
        } catch (error) {
          snapshots.forEach(([project, snapshot]) => {
            Object.keys(project).forEach((key) => delete project[key]);
            Object.assign(project, snapshot);
          });
          return {
            ok: false,
            error: "项目责任迁移失败，地区责任和项目负责人均保持不变",
          };
        }
        return {
          ok: true,
          projectIds: [...refreshed.projectIds],
          count: refreshed.projectIds.length,
        };
      }
      function staffSet(names) {
        return [...(names || [])].slice().sort((left, right) =>
          left.localeCompare(right, "zh-CN"),
        );
      }
      function staffSetsEqual(left, right) {
        const a = staffSet(left);
        const b = staffSet(right);
        return (
          a.length === b.length && a.every((name, index) => name === b[index])
        );
      }
      function staffDisplay(names) {
        return (names || []).join("、") || "无";
      }
      function escapeHtml(value) {
        return String(value ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }
      function projectPackageLabel(packageId) {
        if (!packageId) return "—";
        const pkg = projectPackages.find((item) => item.id === packageId);
        return pkg ? `${pkg.name}（${pkg.id}）` : packageId;
      }
      function projectCompanyLabel(companyId) {
        if (!companyId) return "—";
        const company = platformCompanies.find((item) => item.id === companyId);
        return company ? `${company.name}（${company.id}）` : companyId;
      }
      function projectMaterialCategories(project) {
        return PROJECT_MATERIAL_CATEGORIES[project?.type] || [];
      }
      function projectMaterials(project) {
        return Array.isArray(project?.materials) ? project.materials : [];
      }
      function projectSatisfaction(project) {
        return project?.satisfaction || null;
      }
      function projectMaterialRequiredCategories(project) {
        return projectMaterialCategories(project)
          .filter((category) => category.required)
          .map((category) => category.name);
      }
      function projectMaterialsComplete(project) {
        const materials = projectMaterials(project);
        return projectMaterialRequiredCategories(project).every((category) =>
          materials.some((material) => material.category === category),
        );
      }
      function projectSatisfactionStaffNames(project) {
        return [
          ...(project?.lecturers || []),
          ...(project?.assistantLecturers || []),
        ];
      }
      function validProjectScore(value) {
        if (value === null || value === undefined || value === "") return false;
        const n = Number(value);
        return Number.isFinite(n) && n >= 1 && n <= 100;
      }
      function projectSatisfactionComplete(project) {
        const satisfaction = projectSatisfaction(project);
        if (!satisfaction || !validProjectScore(satisfaction.projectScore)) return false;
        if (project.stage !== "已完成" && !projectSatisfactionAttachments(project).some(file => satisfaction.attachmentIds?.includes(file.id))) return false;
        if (project.type === "AI软件项目") return true;
        if (!(project.lecturers || []).length) return false;
        return projectSatisfactionStaffNames(project).every((name) =>
          validProjectScore(satisfaction.staffScores?.[name]),
        );
      }
      function projectTodosForStage(project, stage) {
        if (stage === "已交付") {
          const todos = [];
          if (!projectMaterialsComplete(project)) todos.push("资料待上传");
          if (!projectSatisfactionComplete(project)) todos.push("待评价");
          todos.push(projectAmountConfirmationRequired(project, stage) ? "金额确认" : "待回款");
          return todos;
        }
        if (stage === "已完成")
          return projectPaymentComplete(project) ? [] : ["待回款"];
        return [];
      }
      function projectManagementFeeRate(project) {
        const rate = Number(project?.snapshot?.managementFeeRate);
        return Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : null;
      }
      function projectSettlementAmountFromFinalProjectAmount(project, projectAmount) {
        const amount = Number(projectAmount);
        if (!Number.isFinite(amount) || amount < 0) return null;
        if (project?.cooperation !== "走账合作") return round2(amount);
        const managementFeeRate = projectManagementFeeRate(project);
        if (managementFeeRate == null) return null;
        return round2(amount * (1 - managementFeeRate / 100));
      }
      function projectAmountConfirmationReference(project) {
        if (!project) return { projectAmount: null, settlementAmount: null, cooperation: "", managementFeeRate: null };
        return {
          projectAmount: project.amount,
          settlementAmount: project.settlementAmount,
          cooperation: project.cooperation || "",
          managementFeeRate: projectManagementFeeRate(project),
        };
      }
      function projectFinalSettlementAmount(project) {
        return project?.finalSettlementAmount ?? project?.finalReceivableAmount ?? null;
      }
      function projectPaymentRecords(project) {
        return Array.isArray(project?.paymentRecords) ? project.paymentRecords : [];
      }
      function projectPaymentTargetAmount(project) {
        const amount = project?.finalProjectAmount;
        return amount != null && amount !== "" && Number.isFinite(Number(amount)) && Number(amount) >= 0 ? Number(amount) : null;
      }
      function projectPaymentReceivedAmount(project) {
        return projectPaymentRecords(project).reduce((sum, record) => sum + Number(record.amount || 0), 0);
      }
      function projectPaymentRemainingAmount(project) {
        const target = projectPaymentTargetAmount(project);
        if (target == null) return null;
        return Math.max(0, target - projectPaymentReceivedAmount(project));
      }
      function projectPaymentComplete(project) {
        const target = projectPaymentTargetAmount(project);
        return target != null && projectPaymentReceivedAmount(project) >= target;
      }
      function projectAmountConfirmationComplete(project) {
        const amount = projectFinalSettlementAmount(project);
        return amount !== null && amount !== undefined && Number.isFinite(Number(amount)) && Number(amount) >= 0;
      }
      function pendingProjectAmountApproval(project) {
        return approvals.find((approval) => approval.templateKey === "project-settlement" &&
          approval.targetId === project?.id && ["pending", "paused_invalid_handler", "processing_failed"].includes(approval.status));
      }
      function projectAmountConfirmationRequired(project, stage = project?.stage) {
        if (!project) return false;
        if (stage === "已交付")
          return !projectAmountConfirmationComplete(project);
        if (stage === "已中止" && project.terminationInvolvesSettlement)
          return !projectAmountConfirmationComplete(project);
        return false;
      }
      function computeProjectStageAndTodos(project) {
        if (project.stage === "已取消") return { stage: "已取消", todos: [] };
        if (project.stage === "已中止")
          return {
            stage: "已中止",
            todos: project.terminationInvolvesSettlement
              ? projectAmountConfirmationRequired(project)
                ? ["金额确认"]
                : projectPaymentComplete(project)
                  ? []
                  : ["待回款"]
              : [],
          };
        if (project.stage === "已完成")
          return {
            stage: "已完成",
            todos: projectPaymentComplete(project) ? [] : ["待回款"],
          };
        let stage;
        if (project.startTime > DEMO_NOW) {
          stage = "已立项";
        } else if (project.type === "培训项目") {
          stage = project.endTime > DEMO_NOW ? "进行中" : "已交付";
        } else {
          stage = project.deliveryConfirmed ? "已交付" : "进行中";
        }
        if (
          stage === "已交付" &&
          projectMaterialsComplete(project) &&
          projectSatisfactionComplete(project) &&
          projectAmountConfirmationComplete(project)
        ) {
          stage = "已完成";
        }
        return { stage, todos: projectTodosForStage(project, stage) };
      }
      function projectTodosEqual(left, right) {
        const a = left || [];
        const b = right || [];
        return a.length === b.length && a.every((item, index) => item === b[index]);
      }
      function normalizeProjectLifecycle(
        project,
        activeHistoryEvent = null,
        effectiveTime = "",
      ) {
        if (!project) return;
        if (project.finalReceivableAmount != null) {
          if (project.finalSettlementAmount == null) project.finalSettlementAmount = project.finalReceivableAmount;
        }
        const target = computeProjectStageAndTodos(project);
        const stageOrder = ["已立项", "进行中", "已交付", "已完成"];
        while (target.stage !== project.stage) {
          const currentIndex = stageOrder.indexOf(project.stage);
          const targetIndex = stageOrder.indexOf(target.stage);
          const nextStage =
            currentIndex >= 0 && targetIndex > currentIndex
              ? stageOrder[currentIndex + 1]
              : target.stage;
          if (nextStage === "已完成")
            project.completionPrerequisitesCompletedAt = effectiveTime || projectNow();
          recordProjectLifecycleChange(
            project,
            project.stage,
            nextStage,
            activeHistoryEvent,
            effectiveTime,
          );
          project.stage = nextStage;
          if (nextStage === "已交付") project.deliveredAt = effectiveTime || (project.type === "培训项目" ? project.endTime : DEMO_NOW);
        }
        if (!projectTodosEqual(project.todos, target.todos)) {
          project.todos = target.todos;
        }
      }
      function normalizeAllProjectLifecycles() {
        projects.filter((project) => !isProjectDeleted(project)).forEach((project) => normalizeProjectLifecycle(project));
      }
      function projectActionTodoLabels(project) {
        if (!project || project.stage === "已取消") return [];
        const labels = [];
        if (projectAmountConfirmationRequired(project)) labels.push("金额确认");
        if (
          project.type === "AI软件项目" &&
          project.stage === "进行中" &&
          project.endTime <= DEMO_NOW &&
          !project.deliveryConfirmed
        )
          labels.push("确认 AI 项目交付");
        if (project.stage === "已交付")
          labels.push(
            ...(project.todos || []).filter((todo) =>
              PROJECT_ACTION_TODO_LABELS.includes(todo),
            ),
          );
        return [...new Set(labels)];
      }
      function projectRegion(project) {
        if (isEcosystemProject(project)) return null;
        return regionForCompany(projectCustomerFacts(project));
      }
      function projectMomentValue(value) {
        const [datePart, timePart = "00:00"] = String(value).split(" ");
        const [year, month, day] = datePart.split("-").map(Number);
        const [hour, minute] = timePart.split(":").map(Number);
        return Date.UTC(year, month - 1, day, hour, minute);
      }
      function projectMomentAfterDays(value, days) {
        const moment = new Date(projectMomentValue(value) + days * 86400000);
        const pad = (number) => String(number).padStart(2, "0");
        return `${moment.getUTCFullYear()}-${pad(moment.getUTCMonth() + 1)}-${pad(moment.getUTCDate())} ${pad(moment.getUTCHours())}:${pad(moment.getUTCMinutes())}`;
      }
      function projectReminderTrigger(project, moment) {
        if (!project || ["已完成", "已取消", "已中止"].includes(project.stage))
          return null;
        if (
          project.type === "AI软件项目" &&
          !project.deliveryConfirmed &&
          project.endTime <= moment
        )
          return {
            kind: "ai-delivery",
            triggerAt: project.endTime,
            actionLabels: ["确认 AI 项目交付"],
          };
        if (
          project.type === "培训项目" &&
          project.endTime <= moment &&
          (!projectMaterialsComplete(project) ||
            !projectSatisfactionComplete(project))
        ) {
          const actionLabels = [];
          if (!projectMaterialsComplete(project)) actionLabels.push("资料待上传");
          if (!projectSatisfactionComplete(project)) actionLabels.push("待评价");
          return {
            kind: "training-completion",
            triggerAt: project.endTime,
            actionLabels,
          };
        }
        return null;
      }
      function projectReminderCandidatesForMoment(moment = DEMO_NOW) {
        return projects.flatMap((project) => {
          const trigger = projectReminderTrigger(project, moment);
          if (!trigger) return [];
          const elapsedDays = Math.floor(
            (projectMomentValue(moment) - projectMomentValue(trigger.triggerAt)) /
              86400000,
          );
          if (elapsedDays < 0) return [];
          const sentAt = projectMomentAfterDays(trigger.triggerAt, elapsedDays);
          const businessDate = sentAt.slice(0, 10);
          const owner = projectCurrentOwner(project);
          if (!owner || owner === "待配置") return [];
          const region = projectRegion(project);
          const missingText = trigger.actionLabels.join("、");
          const ownerTitle =
            trigger.kind === "ai-delivery"
              ? "AI 软件项目确认交付提醒"
              : "培训项目资料与评价提醒";
          const ownerContent =
            trigger.kind === "ai-delivery"
              ? `${project.id} · ${project.name}已到结束时间，待项目负责人确认交付。`
              : `${project.id} · ${project.name}当前${missingText}。`;
          const candidates = [
            {
              projectId: project.id,
              projectName: project.name,
              projectOwner: owner,
              projectRegion: region ? regionScopeName(region) : "待配置区域",
              reminderKind: trigger.kind,
              recipientKind: "owner",
              recipientName: owner,
              recipientRoles: isEcosystemProject(project) ? ["ecology"] : ["pm", "director"],
              title: ownerTitle,
              content: ownerContent,
              sentAt,
              businessDate,
              elapsedDays,
              actionLabels: [...trigger.actionLabels],
            },
          ];
          if (
            elapsedDays >= 3 &&
            region?.director &&
            region.director !== owner
          )
            candidates.push({
              projectId: project.id,
              projectName: project.name,
              projectOwner: owner,
              projectRegion: regionScopeName(region),
              reminderKind: trigger.kind,
              recipientKind: "director",
              recipientName: region.director,
              recipientRoles: ["director"],
              title: "区域项目逾期监督提醒",
              content:
                trigger.kind === "ai-delivery"
                  ? `${project.id} · ${project.name}仍待负责人${owner}确认交付。`
                  : `${project.id} · ${project.name}由${owner}负责，当前${missingText}。`,
              sentAt,
              businessDate,
              elapsedDays,
              actionLabels: [...trigger.actionLabels],
            });
          return candidates;
        });
      }
      function projectActionTodoItemsForCurrentUser() {
        const isFinance = currentUser?.role === "finance";
        if (!currentUser || ["president", "vp", "hr"].includes(currentUser.role) || !hasPermission("projects"))
          return [];
        if (isFinance && !financeCanReadAllProjects()) return [];
        if (!isFinance && !hasOperationPermission("projects.edit")) return [];
        normalizeAllProjectLifecycles();
        const visibleProjects = isFinance
          ? projects.filter(projectIsVisibleToCurrentUser)
          : currentUser.fullAccess
          ? projects
          : projects.filter(
              (project) =>
                projectIsVisibleToCurrentUser(project) &&
                (projectOwnedByCurrentUser(project) ||
                  (currentUser.role === "director" && projectOperableByCurrentUser(project))),
            );
        return visibleProjects.flatMap((project) => {
          const labels = projectActionTodoLabels(project);
          if (isFinance && (project.todos || []).includes("待回款")) labels.push("待回款");
          return labels
            .filter((label) => {
              if (label === "待回款") return isFinance;
              if (label === "确认 AI 项目交付")
                return canConfirmProjectDelivery(project);
              if (label === "资料待上传")
                return (
                  projectMaterialMaintenanceMode(project) === "full" &&
                  canUploadProjectMaterials()
                );
              if (label === "待评价")
                return canEditProjectSatisfaction(project);
              if (label === "金额确认")
                return canConfirmProjectAmount(project);
              return false;
            })
            .map((label) => ({
              icon: "项",
              title: label,
              detail: `${project.id} · ${project.name} · ${projectCurrentOwner(project)}`,
              tone: label === "确认 AI 项目交付" ? "red" : label === "待回款" ? "blue" : "yellow",
              projectId: project.id,
              command: isFinance ? "查看" : "处理",
            }));
        });
      }
      function projectReminderSummaryItemsForCurrentUser() {
        if (
          !currentUser ||
          currentUser.role === "hr" ||
          !hasPermission("projects")
        )
          return [];
        normalizeAllProjectLifecycles();
        const visibleProjects = projects.filter((project) => {
          if (currentUser.fullAccess) return true;
          if (["president", "vp"].includes(currentUser.role)) return true;
          return projectIsVisibleToCurrentUser(project);
        });
        const items = [];
        if (["president", "vp"].includes(currentUser.role))
          visibleProjects.forEach((project) => {
            projectActionTodoLabels(project).forEach((label) =>
              items.push({
                icon: "项",
                title: label,
                detail: `${project.id} · ${project.name} · 负责人 ${projectCurrentOwner(project)}`,
                tone: label === "确认 AI 项目交付" ? "red" : "yellow",
                projectId: project.id,
                command: "查看",
                order: 1,
              }),
            );
          });
        if (currentUser.role === "director")
          projectReminderCandidatesForMoment()
            .filter(
              (candidate) =>
                candidate.recipientKind === "director" &&
                candidate.recipientName === currentUser.name,
            )
            .forEach((candidate) =>
              items.push({
                icon: "监",
                title: candidate.title,
                detail: candidate.content,
                tone: "red",
                projectId: candidate.projectId,
                command: "查看",
                order: 0,
              }),
            );
        if (currentUser.role === "finance")
          visibleProjects
            .filter((project) => (project.todos || []).includes("待回款"))
            .forEach((project) =>
              items.push({
                icon: "款",
                title: "待回款提醒",
                detail: `${project.id} · ${project.name} · 负责人 ${projectCurrentOwner(project)}`,
                tone: "blue",
                projectId: project.id,
                command: "查看",
                order: 2,
              }),
            );
        return items.sort(
          (left, right) =>
            left.order - right.order ||
            String(left.projectId).localeCompare(String(right.projectId)),
        );
      }
      function projectOperableByCurrentUser(project) {
        if (!project || isProjectDeleted(project) || !projectIsVisibleToCurrentUser(project) || !hasOperationPermission("projects.edit")) return false;
        if (currentUser.fullAccess || marketVpProjectPermission("projects.edit") || projectOwnedByCurrentUser(project)) return true;
        if (currentUser.role !== "director" || isEcosystemProject(project) || !companyInCurrentManagedRegion(projectCustomerFacts(project))) return false;
        const actor = employees.find(employee => employee.code === currentUser.employeeCode);
        const owner = employees.find(employee => employee.name === projectCurrentOwner(project));
        return Boolean(actor?.status === "在职" && actor.accountStatus === "启用" && owner && owner.status === "在职" && owner.accountStatus === "启用" && employeeHasRole(owner, "PM"));
      }
      function canRegisterProjectPayment(project) {
        return Boolean(
          project &&
          !isProjectDeleted(project) &&
          projectPaymentTargetAmount(project) != null &&
          !projectPaymentComplete(project) &&
          project.todos?.includes("待回款") &&
          ["已完成", "已中止"].includes(project.stage) &&
          (project.stage !== "已中止" || project.terminationInvolvesSettlement) &&
          projectIsVisibleToCurrentUser(project) &&
          hasOperationPermission("projects.payment-record"),
        );
      }
      function projectPaymentRegistrationProjects(tab = projectPaymentTab) {
        if (!currentUser || (!currentUser.fullAccess && !currentRoleTemplateNames().includes("财务"))) return [];
        normalizeAllProjectLifecycles();
        return projects
          .filter((project) => {
            if (!projectIsVisibleToCurrentUser(project) || isProjectDeleted(project)) return false;
            if (!projectAmountConfirmationComplete(project)) return false;
            if (projectPaymentTargetAmount(project) == null) return false;
            if (!(project.stage === "已完成" || (project.stage === "已中止" && project.terminationInvolvesSettlement))) return false;
            return tab === "pending" ? !projectPaymentComplete(project) : projectPaymentComplete(project);
          })
          .sort((left, right) =>
            String(right.endTime || right.createdAt || "").localeCompare(String(left.endTime || left.createdAt || "")) ||
            String(right.id).localeCompare(String(left.id)),
          );
      }
      function projectPaymentListCustomer(project) {
        return projectCustomerFacts(project)?.name || "—";
      }
      function projectPaymentListRow(project, tab) {
        const fields = [projectPaymentTargetAmount(project), projectPaymentReceivedAmount(project), projectPaymentRemainingAmount(project),
          projectFinancePaid(project, "expense"), projectFinancePaid(project, "teacher"), projectFinancePaid(project, "management"), projectFinanceProfit(project)];
        return `<tr data-project-payment-row><td><strong>${escapeHtml(project.name)}</strong><div class="list-sub">${escapeHtml(project.id)} · ${escapeHtml(project.stage)}</div></td><td>${escapeHtml(projectPaymentListCustomer(project))}</td><td>${escapeHtml(projectCurrentOwner(project))}</td>${fields.map((value,index)=>`<td class="${index===6&&value<0 ? "finance-negative" : ""}">${formatProjectAmount(value)}</td>`).join("")}<td><button class="link" data-project-finance="${escapeHtml(project.id)}">财务明细</button>${tab === "pending" && canRegisterProjectPayment(project) ? `<button class="link" data-project-payment="${escapeHtml(project.id)}">登记回款</button>` : ""}</td></tr>`;
      }
      function renderProjectPayments() {
        if (!projectFinanceCanView()) return forbiddenPage("项目财务", "仅有项目财务权限的财务和系统管理员可访问。");
        if (projectFinanceDetailId) return renderProjectFinanceDetail(projectById(projectFinanceDetailId));
        if (projectFinanceWorkspaceView === "statistics") return renderProjectFinanceStatistics();
        const pendingProjects = projectPaymentRegistrationProjects("pending");
        const completedProjects = projectPaymentRegistrationProjects("completed");
        const projectsForTab = projectPaymentTab === "pending" ? pendingProjects : completedProjects;
        const rows = projectsForTab.length ? projectsForTab.map(project=>projectPaymentListRow(project, projectPaymentTab)).join("") : `<tr><td colspan="11"><div class="empty">${projectPaymentTab === "pending" ? "暂无待回款项目" : "暂无已全部回款项目"}</div></td></tr>`;
        const quickAction = hasOperationPermission("projects.payment-record") ? '<button class="btn btn-primary" id="projectPaymentQuickRegister" type="button">快捷登记回款</button>' : "";
        return `<div class="project-page project-payment-page">${pageHead("项目财务", "查看项目收支与毛利润，登记回款和实际支付。", quickAction)}${projectFinanceWorkspaceTabs()}<section class="panel project-payment-panel"><div class="tabs" role="tablist" aria-label="项目回款状态"><button class="tab ${projectPaymentTab === "pending" ? "active" : ""}" type="button" role="tab" aria-selected="${projectPaymentTab === "pending"}" data-project-payment-tab="pending">待回款（${pendingProjects.length}）</button><button class="tab ${projectPaymentTab === "completed" ? "active" : ""}" type="button" role="tab" aria-selected="${projectPaymentTab === "completed"}" data-project-payment-tab="completed">已全部回款（${completedProjects.length}）</button></div><div class="table-wrap project-table-wrap"><table class="project-table project-finance-table"><thead><tr><th>项目</th><th>客户公司</th><th>负责人</th><th>最终项目金额<br>（万元）</th><th>累计已回款<br>（万元）</th><th>剩余待回款<br>（万元）</th><th>已付报销<br>（万元）</th><th>已付课酬<br>（万元）</th><th>已付/扣管理费<br>（万元）</th><th>当前毛利润<br>（万元）</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table></div></section></div>`;
      }
      function canRequestProjectExpense(project) {
        return Boolean(project && !isProjectDeleted(project) && projectAmountConfirmationComplete(project) &&
          ["已交付", "已完成", "已中止"].includes(project.stage) && projectIsVisibleToCurrentUser(project) &&
          projectOperableByCurrentUser(project));
      }
      function canConfirmProjectAmount(project) {
        return Boolean(
          project &&
            projectAmountConfirmationRequired(project) &&
            projectOperableByCurrentUser(project),
        );
      }
      function canConfirmProjectDelivery(project) {
        if (!project || project.type !== "AI软件项目") return false;
        if (project.stage !== "进行中") return false;
        if (project.endTime > DEMO_NOW) return false;
        return projectOperableByCurrentUser(project);
      }
      function canCancelProject(project) {
        if (!project || project.stage !== "已立项" || approvals.some(approval =>
          approval.templateKey === "project-cancel" && approval.targetId === project.id &&
          ["pending", "paused_invalid_handler", "processing_failed"].includes(approval.status))) return false;
        return projectOperableByCurrentUser(project);
      }
      function canTerminateProject(project) {
        if (!project || project.stage !== "进行中") return false;
        return projectOperableByCurrentUser(project);
      }
      function canSupplementProjectMaterial(project) {
        if (!project || project.stage !== "已完成") return false;
        const hasMaterialCategory = projectMaterialCategories(project).length > 0;
        return (
          hasMaterialCategory &&
          projectOperableByCurrentUser(project) &&
          canUploadProjectMaterials()
        );
      }
      function projectMaterialMaintenanceMode(project) {
        if (!projectOperableByCurrentUser(project)) return "none";
        if (project.stage === "已交付") return "full";
        if (project.stage === "已完成") return "completed-add";
        return "none";
      }
      function canEditProjectSatisfaction(project) {
        return project.stage === "已交付" && projectOperableByCurrentUser(project);
      }
      function formatFileSize(bytes) {
        if (bytes == null) return "—";
        if (bytes >= 1024 * 1024 * 1024)
          return `${round2(bytes / (1024 * 1024 * 1024))} GB`;
        if (bytes >= 1024 * 1024) return `${round2(bytes / (1024 * 1024))} MB`;
        if (bytes >= 1024) return `${round2(bytes / 1024)} KB`;
        return `${bytes} B`;
      }
      function fileExtension(name) {
        const index = String(name || "").lastIndexOf(".");
        if (index <= 0) return "";
        return String(name).slice(index).toLowerCase();
      }
      function categoryAllowedExtensions(category) {
        return Object.keys(PROJECT_FILE_EXTENSION_RULES).filter((ext) =>
          category.kinds.includes(PROJECT_FILE_EXTENSION_RULES[ext].kind),
        );
      }
      function currentAccountKey() {
        const username = String(currentUser?.username || "").trim();
        if (username) return `username:${username}`;
        const phone = String(currentUser?.phone || "").trim();
        return phone ? `phone:${phone}` : "";
      }
      function setProjectMaterialResults(items, context = null) {
        projectMaterialResults = {
          accountKey: context?.accountKey || currentAccountKey(),
          projectId: context?.projectId || selectedProjectId || "",
          items: items || [],
        };
      }
      function currentProjectMaterialResults() {
        if (
          projectMaterialResults.accountKey !== currentAccountKey() ||
          projectMaterialResults.projectId !== (selectedProjectId || "")
        )
          return [];
        return projectMaterialResults.items || [];
      }
      function clearProjectMaterialResults() {
        projectMaterialResults = { accountKey: "", projectId: "", items: [] };
      }
      function fileHeaderMatches(ext, header) {
        const bytes = header || new Uint8Array(0);
        if (ext === ".pdf")
          return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 &&
            bytes[2] === 0x44 && bytes[3] === 0x46;
        if (ext === ".jpg" || ext === ".jpeg")
          return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 &&
            bytes[2] === 0xff;
        if (ext === ".png")
          return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 &&
            bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d &&
            bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
        if (ext === ".mp4" || ext === ".mov")
          return bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 &&
            bytes[6] === 0x79 && bytes[7] === 0x70;
        if (ext === ".docx" || ext === ".xlsx" || ext === ".pptx")
          return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b &&
            bytes[2] === 0x03 && bytes[3] === 0x04;
        if (ext === ".doc" || ext === ".xls" || ext === ".ppt")
          return bytes.length >= 8 && bytes[0] === 0xd0 && bytes[1] === 0xcf &&
            bytes[2] === 0x11 && bytes[3] === 0xe0 && bytes[4] === 0xa1 &&
            bytes[5] === 0xb1 && bytes[6] === 0x1a && bytes[7] === 0xe1;
        return false;
      }
      async function readFileHeader(file) {
        try {
          const buffer = await file.slice(0, 16).arrayBuffer();
          return new Uint8Array(buffer);
        } catch (error) {
          return new Uint8Array(0);
        }
      }
      function canViewProjectMaterials() {
        return hasAttachmentPermission("attachment_view");
      }
      function canUploadProjectMaterials() {
        return hasAttachmentPermission("attachment_upload");
      }
      function canDeleteProjectMaterials() {
        return (
          canViewProjectMaterials() &&
          canUploadProjectMaterials() &&
          hasAttachmentPermission("attachment_delete")
        );
      }
      function resolveProjectOwner(facts) {
        const region = regionForCompany(facts);
        const owner = responsibilityOwnerForCustomer(facts, region);
        return responsibilityReceiverIsValid(facts, region, owner) ? owner : "";
      }
      function projectListSettlementAmount(project) {
        return project.stage === "已中止"
          ? project.terminationInvolvesSettlement ? project.terminationSettlementAmount : null
          : project.settlementAmount;
      }
      function projectListConfirmedSettlementAmount(project) {
        if (project.stage === "已中止" && !project.terminationInvolvesSettlement) return null;
        return projectAmountConfirmationComplete(project)
          ? projectFinalSettlementAmount(project)
          : projectListSettlementAmount(project);
      }
      function formatProjectMoney(value) {
        if (value === null || value === undefined) return "—";
        return Number(value).toLocaleString("zh-CN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
      }
      function formatProjectAmount(value) {
        return value == null ? "—" : formatWanMoney(value);
      }
      function projectStageTone(stage) {
        if (stage === "已立项") return "blue";
        if (["进行中", "已交付"].includes(stage)) return "blue";
        if (stage === "已完成") return "green";
        return "";
      }
      function projectTodoTone(todo) {
        if (todo === "资料待上传") return "orange";
        if (todo === "待评价") return "blue";
        if (todo === "金额确认") return "red";
        return "yellow";
      }
      function projectStageTag(stage) {
        return `<span class="tag ${projectStageTone(stage)}">${stage}</span>`;
      }
      function projectTodoTags(todos) {
        if (!todos || !todos.length) return '<span class="panel-sub">—</span>';
        return todos
          .map((todo) => `<span class="tag ${projectTodoTone(todo)}">${todo}</span>`)
          .join(" ");
      }
      function projectEmptyState(message) {
        return `<tr data-empty-row><td colspan="14"><div class="empty"><div class="empty-icon">○</div><strong>暂无项目</strong><p class="panel-sub">${message}</p></div></td></tr>`;
      }
      function projectRowHtml(project) {
        const customerName = projectCustomerFacts(project)?.name || "—";
        const area = projectArea(project);
        const owner = projectCurrentOwner(project);
        const projectId = escapeHtml(project.id);
        const projectName = escapeHtml(project.name);
        const projectNameFilter = escapeHtml(project.name.toLowerCase());
        const customerNameText = escapeHtml(customerName);
        const areaText = escapeHtml(area);
        const ownerText = escapeHtml(owner);
        return (
          `<tr data-page-row data-project-row data-id="${projectId}" ` +
          `data-name="${projectNameFilter}" ` +
          `data-type="${project.type}" data-stage="${project.stage}" ` +
          `data-todos="${project.todos.join("|")}" data-project-customer="${customerNameText}" ` +
          `data-area="${areaText}" data-owner="${ownerText}" ` +
          `data-start="${project.startTime.slice(0, 10)}" ` +
          `data-end="${project.endTime.slice(0, 10)}">` +
          `<td>${projectId}</td>` +
          `<td>${projectName}</td>` +
          `<td>${project.type}</td><td>${customerNameText}</td><td>${areaText}</td><td>${ownerText}</td>` +
          `<td>${project.startTime}</td><td>${project.endTime}</td>` +
          `<td>${project.days}</td><td>${formatProjectAmount(project.amount)}</td><td>${formatProjectAmount(projectListConfirmedSettlementAmount(project))}</td>` +
          `<td>${projectStageTag(project.stage)}</td>` +
          `<td>${projectTodoTags(project.todos)}</td>` +
          `<td><button class="link" type="button" data-project-open="${projectId}">详情</button>${canRegisterProjectPayment(project) ? ` <button class="link" type="button" data-project-payment="${projectId}">登记回款</button>` : ""}${canDeleteProject(project) ? ` <button class="link danger-link" type="button" data-project-delete="${projectId}">删除</button>` : ""}</td></tr>`
        );
      }
      function renderProjects() {
        if (!currentUser) return "";
        normalizeAllProjectLifecycles();
        const isDirector = currentUser.role === "director";
        if (isDirector) ensureDirectorProjectListState();
        const scoped = scopedProjects()
          .slice()
          .sort(
            (left, right) =>
              String(right.createdAt || "").localeCompare(
                String(left.createdAt || ""),
              ) || right.id.localeCompare(left.id),
          );
        const visible =
          isDirector && projectListTab === "mine"
            ? scoped.filter(
                (project) => projectCurrentOwner(project) === currentUser.name,
              )
            : scoped;
        const draftFilters = isDirector
          ? activeDirectorProjectListFilters().draft
          : createProjectListFilters();
        const customerOptions = [
          ...new Set(
            visible.map((project) => projectCustomerFacts(project)?.name).filter(Boolean),
          ),
        ].sort((left, right) => left.localeCompare(right, "zh-CN"));
        const areaOptions = [...new Set(visible.map(projectArea))].sort((left, right) =>
          left.localeCompare(right, "zh-CN"),
        );
        const ownerOptions = [
          ...new Set(visible.map(projectCurrentOwner)),
        ].sort((left, right) => left.localeCompare(right, "zh-CN"));
        const selectOptions = (options, emptyLabel, selectedValue = "") =>
          `<option value=""${selectedValue ? "" : " selected"}>${emptyLabel}</option>${options
            .map(
              (option) =>
                `<option value="${escapeHtml(option)}"${option === selectedValue ? " selected" : ""}>${escapeHtml(option)}</option>`,
            )
            .join("")}`;
        const projectFilterField = (label, controlHtml) =>
          `<label class="project-filter-field"><span class="project-filter-label">${label}</span>${controlHtml}</label>`;
        const filterValue = (key) => escapeHtml(draftFilters[key] || "");
        const filterFields = [
          projectFilterField(
            "项目编号",
            `<input class="input" id="projectId" maxlength="100" placeholder="项目编号" value="${filterValue("id")}">`,
          ),
          projectFilterField(
            "项目名称",
            `<input class="input" id="projectName" maxlength="100" placeholder="项目名称" value="${filterValue("name")}">`,
          ),
          projectFilterField(
            "项目类型",
            `<select class="input" id="projectType">${selectOptions(PROJECT_TYPES, "全部", draftFilters.type)}</select>`,
          ),
          projectFilterField(
            "主阶段",
            `<select class="input" id="projectStage">${selectOptions(PROJECT_STAGES, "全部", draftFilters.stage)}</select>`,
          ),
          projectFilterField(
            "待办标识",
            `<select class="input" id="projectTodo">${selectOptions(PROJECT_TODO_LABELS, "全部", draftFilters.todo)}</select>`,
          ),
          projectFilterField(
            "客户",
            `<select class="input" id="projectCustomer">${selectOptions(customerOptions, "全部", draftFilters.customer)}</select>`,
          ),
          projectFilterField(
            "地区",
            `<select class="input" id="projectArea">${selectOptions(areaOptions, "全部", draftFilters.area)}</select>`,
          ),
          ...(!isDirector || projectListTab === "all"
            ? [
                projectFilterField(
                  "当前负责人",
                  `<select class="input" id="projectOwner">${selectOptions(ownerOptions, "全部", draftFilters.owner)}</select>`,
                ),
              ]
            : []),
          projectFilterField(
            "项目开始时间",
            `<input class="input" id="projectStartFrom" type="date" value="${filterValue("startFrom")}">`,
          ),
          projectFilterField(
            "项目结束时间",
            `<input class="input" id="projectEndTo" type="date" value="${filterValue("endTo")}">`,
          ),
        ].join("");
        const toolbar =
          '<div class="project-list-toolbar">' +
          `<div class="project-filter-grid">${filterFields}</div>` +
          '<div class="project-filter-footer"><div class="project-filter-actions">' +
          '<button class="btn btn-primary" id="queryProjectFilters" type="button">筛选</button>' +
          '<button class="btn" id="resetProjectFilters" type="button">重置</button>' +
          "</div></div></div>";
        const headerCells = [
          "项目编号",
          "项目名称",
          "项目类型",
          "客户公司",
          "地区",
          "当前负责人",
          "开始时间",
          "结束时间",
          "项目确认天数",
          "项目金额（含税，万元）",
          "结账金额（含税，万元）",
          "主阶段",
          "并行待办标识",
          "当前可用操作",
        ]
          .map((header) => `<th>${header}</th>`)
          .join("");
        const bodyRows = visible.length
          ? visible.map(projectRowHtml).join("")
          : projectEmptyState("当前账号数据范围内没有可查看的项目。");
        const filteredEmpty =
          '<tr data-filter-empty style="display:none">' +
          '<td colspan="14"><div class="empty">未找到符合条件的项目，请调整筛选条件或重置。</div></td></tr>';
        const table =
          '<div class="table-wrap project-table-wrap"><table class="project-table" data-paged-table="m11-projects">' +
          `<thead><tr>${headerCells}</tr></thead>` +
          `<tbody id="projectBody">${bodyRows}${filteredEmpty}</tbody></table></div>${tablePagination("m11-projects")}`;
        const createActions = canStartProjectCreation()
          ? '<button class="btn btn-primary" data-project-create>创建项目</button>'
          : "";
        const projectListTabs = isDirector
          ? '<div class="tabs" role="tablist" aria-label="项目范围">' +
            `<button class="tab ${projectListTab === "mine" ? "active" : ""}" type="button" role="tab" aria-selected="${projectListTab === "mine"}" data-project-list-tab="mine">我的项目</button>` +
            `<button class="tab ${projectListTab === "all" ? "active" : ""}" type="button" role="tab" aria-selected="${projectListTab === "all"}" data-project-list-tab="all">全部项目</button>` +
            "</div>"
          : "";
        return (
          '<div class="project-page project-list-page">' +
          pageHead(
            "项目管理",
            "查看项目进展，跟进执行与交付。",
            createActions,
          ) +
          `<section class="panel project-list-panel">${projectListTabs}${toolbar}${table}</section>` +
          "</div>"
        );
      }
      function projectBasicTab(project) {
        const facts = projectCustomerFacts(project);
        const packageName = project.packageId
          ? projectPackages.find((item) => item.id === project.packageId)?.name
          : "";
        const framework = project.resourceType === "框架服务" ? projectFrameworks.find(item => item.id === project.frameworkId) || project.frameworkSnapshot : null;
        const items = [
          ["项目编号", project.id],
          ["项目类型", project.type],
          ["所属商机编号", project.opportunityId ? `${project.opportunityId}${(() => { const opportunity = opportunities.find(item => item.id === project.opportunityId); return opportunity?.deletedAt ? "（已删除关联）" : ""; })()}` : "—"],
          ...(project.type === "AI软件项目" ? [["实际交付时间", project.actualDeliveryTime || "—"]] : []),
          ["客户编号", facts?.customerCode || "—"],
          ["客户公司", facts?.name || "—"],
          ...(!isEcosystemProject(project) || projectCustomerFacts(project)?.province ? [["地区", projectArea(project)]] : []),
          ["当前项目负责人", projectCurrentOwner(project)],
          ["创建负责人快照", project.ownerSnapshot],
          ["创建时间", project.createdAt],
          ["创建操作人", project.createdBy],
          ["开始时间", project.startTime],
          ["结束时间", project.endTime],
          ["系统计算天数", `${projectCalculatedDays(project)} 天`],
          ["项目确认天数", `${project.days} 天`],
          ["资源类型", project.resourceType],
          ["合作形式", projectCooperationLabel(project.cooperation)],
          ...(project.resourceType === "框架服务" ? [
            ["框架编号", framework?.code || "—"],
            ["框架名称", framework?.name || "—"],
            ["框架金额（含税，万元）", framework ? formatProjectAmount(framework.amount) : "—"],
            ["开始日期", framework?.validFrom || "—"],
            ["到期日期", framework?.validTo || "—"],
          ] : []),
          ...(project.resourceType === "采购包课程" && project.packageId
            ? [["采购包", `${packageName}（${project.packageId}）`]]
            : []),
          ...(project.resourceType === "采购包课程" && project.directionIntro
            ? [["课程", project.directionIntro]]
            : []),
          ...(project.resourceType === "独立项目" && project.type === "培训项目"
            ? [["课程与主讲老师", (project.courses || []).map(course => `${course.name || "未命名课程"}（${(course.teacherNames || []).join("、") || "未选择"}${course.startTime && course.endTime ? `；${course.startTime} ~ ${course.endTime}` : ""}）`).join("；") || "—"]]
            : []),
          ...(project.companyId
            ? [["平台公司", `${project.companyName}（${project.companyId}）`]]
            : []),
          ...(project.snapshot?.untaxedPrice != null
            ? [["课程不含税报价", `${formatProjectMoney(project.snapshot.untaxedPrice)} 元/天`]]
            : []),
          ...(project.snapshot?.taxedPrice != null
            ? [["课程含税报价", `${formatProjectMoney(project.snapshot.taxedPrice)} 元/天`]]
            : []),
          ...(project.snapshot?.taxRate != null
            ? [["税率", formatConfigPercent(project.snapshot.taxRate)]]
            : []),
          ...(project.snapshot?.cooperationPay != null
            ? [["平台合作课酬", `${formatProjectMoney(project.snapshot.cooperationPay)} 元/天`]]
            : []),
          ...(project.snapshot?.managementFeeRate != null
            ? [["管理费比例", formatConfigPercent(project.snapshot.managementFeeRate)]]
            : []),
          ...(["采购包课程", "平台师资合作"].includes(project.resourceType) ? [[
            "项目单价（含税，元/天）",
            project.type === "培训项目"
              ? formatProjectMoney(project.unitPrice)
              : "—",
          ]] : []),
          [
            "项目金额（含税，万元）",
            formatProjectAmount(project.amount),
            projectAmountFormulaText(project.type, project.resourceType),
          ],
          ...(["已交付", "已完成", "已中止"].includes(project.stage) && (project.stage !== "已中止" || project.terminationInvolvesSettlement)
            ? [
                ...(project.finalProjectAmount != null
                  ? [["最终项目金额（含税，万元）", formatProjectAmount(project.finalProjectAmount)]]
                  : []),
                [
                  "最终结账金额（含税，万元）",
                  projectFinalSettlementAmount(project) == null
                    ? (pendingProjectAmountApproval(project) ? approvalStatusName(pendingProjectAmountApproval(project).status) : "待确认")
                    : formatProjectAmount(projectFinalSettlementAmount(project)),
                ],
                ...(project.amountConfirmationReason
                  ? [["金额差异说明", project.amountConfirmationReason]]
                  : []),
                ...(project.amountConfirmationAttachments?.length
                  ? [["金额确认附件", project.amountConfirmationAttachments.map((file) => file.name).join("、")]]
                  : []),
                ...(project.amountConfirmedBy
                  ? [["金额确认人", project.amountConfirmedBy]]
                  : []),
                ...(project.amountConfirmedAt
                  ? [["金额确认时间", project.amountConfirmedAt]]
                  : []),
              ]
            : []),
          [
            "结账金额（含税，万元）",
            formatProjectAmount(projectListConfirmedSettlementAmount(project)),
            projectSettlementFormulaText(project.cooperation),
          ],
          ...(project.stage === "已中止"
            ? [
                [
                  "是否涉及金额结算",
                  project.terminationInvolvesSettlement ? "是" : "否",
                ],
                ...(project.terminationInvolvesSettlement
                  ? [
                      [
                        "应结算金额（含税，万元）",
                        formatProjectAmount(project.terminationSettlementAmount),
                      ],
                    ]
                  : []),
                ["中止原因", project.terminationReason || "—"],
                ["中止操作人", project.terminatedBy || "—"],
                ["中止时间", project.terminatedAt || "—"],
              ]
            : []),
        ];
        const paymentRecords = projectPaymentRecords(project);
        const paymentTarget = projectPaymentTargetAmount(project);
        const paymentReceived = projectPaymentReceivedAmount(project);
        const paymentRemaining = projectPaymentRemainingAmount(project);
        const paymentSection = ["已完成", "已中止"].includes(project.stage) && projectAmountConfirmationComplete(project) && paymentTarget != null
          ? `<div class="project-detail-section"><div class="section-title">回款登记</div><div class="detail-grid"><div class="detail-item"><label>待回款总额（含税，万元）</label><div>${formatProjectAmount(paymentTarget)}</div></div><div class="detail-item"><label>累计已回款（含税，万元）</label><div>${formatProjectAmount(paymentReceived)}</div></div><div class="detail-item"><label>剩余待回款（含税，万元）</label><div>${formatProjectAmount(paymentRemaining)}</div></div><div class="detail-item"><label>回款状态</label><div>${paymentRemaining <= 0 ? "已完成" : "待回款"}</div></div></div>${paymentRecords.length ? `<div class="table-wrap project-payment-table"><table><thead><tr><th>登记时间</th><th>登记人</th><th>回款金额（万元）</th><th>凭证文件</th><th>备注</th></tr></thead><tbody>${paymentRecords.map(record => `<tr><td>${escapeHtml(record.recordedAt || "—")}</td><td>${escapeHtml(record.recordedBy || "—")}</td><td>${formatProjectAmount(record.amount)}</td><td>${(record.vouchers || []).map(file => escapeHtml(file.name)).join("、") || "—"}</td><td>${escapeHtml(record.note || "—")}</td></tr>`).join("")}</tbody></table></div>` : '<div class="panel-sub">暂无回款登记</div>'}</div>`
          : "";
        return `<div class="project-detail-section"><div class="section-title">项目基本信息</div><div class="detail-grid">${items
          .map(
            ([label, value, formula]) =>
              `<div class="detail-item"><label${label === "所属商机编号" ? ' class="project-opportunity-label"' : formula ? ' class="project-money-label"' : ""}>${escapeHtml(label)}${formula ? `<span class="project-money-formula">${escapeHtml(formula)}</span>` : ""}</label><div>${escapeHtml(value)}</div></div>`,
          )
          .join("")}</div></div>${paymentSection}`;
      }
      function projectStaffTab(project) {
        if (project.type === "AI软件项目") return "";
        const items = [
          ["主讲师", project.lecturers.join("、") || "—"],
          ["辅训老师", project.assistantLecturers.join("、") || "—"],
          ["项目助教", project.teachingAssistants.join("、") || "—"],
        ];
        return `<div class="project-detail-section"><div class="section-title">项目人员安排</div><div class="detail-grid">${items
          .map(
            ([label, value]) =>
              `<div class="detail-item"><label>${escapeHtml(label)}</label><div>${escapeHtml(value)}</div></div>`,
          )
          .join("")}</div></div>`;
      }
      const SATISFACTION_EXTENSIONS = [".jpg", ".jpeg", ".png", ".pdf", ".doc", ".docx", ".xls", ".xlsx"];
      function projectSatisfactionAttachments(project) {
        return Array.isArray(project?.satisfactionAttachments) ? project.satisfactionAttachments : [];
      }
      function projectSatisfactionFilesHtml(project) {
        const canView = canViewProjectMaterials();
        const editable = canEditProjectSatisfaction(project) && projectIsVisibleToCurrentUser(project);
        const files = canView ? projectSatisfactionAttachments(project) : [];
        return `<div class="section-title">满意度附件${editable ? ' <span class="required-marker">*</span>' : ''}</div>` +
          (canView ? files.map(file => `<div class="material-file"><div class="material-file-main">${hasAttachmentPermission("attachment_download") ? `<button type="button" class="link" data-satisfaction-download="${escapeHtml(file.id)}">${escapeHtml(file.name)}</button>` : `<span>${escapeHtml(file.name)}</span>`}<span class="list-sub">${formatFileSize(file.size)}</span></div>${editable && canDeleteProjectMaterials() ? `<button class="link" type="button" data-satisfaction-delete="${escapeHtml(file.id)}">删除</button>` : ''}</div>`).join('') || '<div class="panel-sub">暂无附件</div>' : '<div class="panel-sub">—</div>') +
          (editable && canUploadProjectMaterials() ? `<label class="form-label" for="satisfactionFileInput">上传满意度附件（至少一份）</label><input id="satisfactionFileInput" type="file" multiple accept="${SATISFACTION_EXTENSIONS.join(',')}"><div class="list-sub">图片不超过20MB，最多100份；PDF、Word、Excel不超过100MB，最多20份。</div>` : '') +
          '<div class="field-error" id="satisfactionFileErrors" role="status"></div>';
      }
      function projectSatisfactionHtml(project) {
        const satisfaction = projectSatisfaction(project);
        const isTraining = project.type === "培训项目";
        const editSatisfaction = canEditProjectSatisfaction(project);
        const staffNames = isTraining ? projectSatisfactionStaffNames(project) : [];
        const staffLabel = (name) =>
          project.lecturers.includes(name)
            ? "主讲师满意度"
            : "辅训老师满意度";
        if (editSatisfaction) {
          const staffInputs = staffNames
            .map((name, index) => {
              const value = satisfaction?.staffScores?.[name];
              return `<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>${staffLabel(name)}（${escapeHtml(name)}）</label><input class="input" type="number" min="1" max="100" step="0.01" id="sat-staff-${index}" value="${value ?? ""}"></div>`;
            })
            .join("");
          return (
            `<div class="form-grid">` +
            `<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>项目满意度</label><input class="input" type="number" min="1" max="100" step="0.01" id="satProjectScore" value="${satisfaction?.projectScore ?? ""}"></div>` +
            staffInputs +
            `</div>` +
            `<div id="satisfactionFiles">${projectSatisfactionFilesHtml(project)}</div>` +
            `<div class="field-error" id="satErrors"></div>` +
            '<div class="project-satisfaction-actions"><button class="btn btn-primary" type="button" data-satisfaction-save>保存满意度</button></div>'
          );
        }
        const rows = [
          ["项目满意度", satisfaction?.projectScore ?? "—"],
          ...(isTraining
            ? staffNames.map((name) => [
                `${staffLabel(name)}（${name}）`,
                satisfaction?.staffScores?.[name] ?? "—",
              ])
            : []),
        ];
        if (rows.every(([, value]) => value === "—"))
          return `<div class="empty">暂无满意度评分</div><div id="satisfactionFiles">${projectSatisfactionFilesHtml(project)}</div>`;
        return `<div class="table-wrap"><table><thead><tr><th>满意度对象</th><th>评分</th></tr></thead><tbody>${rows
          .map(
            ([label, value]) =>
              `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`,
          )
          .join("")}</tbody></table></div><div id="satisfactionFiles">${projectSatisfactionFilesHtml(project)}</div>`;
      }
      function projectMaterialsTab(project) {
        const categories = projectMaterialCategories(project);
        const materials = projectMaterials(project);
        const maintenanceMode = projectMaterialMaintenanceMode(project);
        const canView = canViewProjectMaterials();
        const canUpload = canUploadProjectMaterials();
        const canDelete = canDeleteProjectMaterials();
        const materialGroups = categories
          .map((category) => {
            const files = materials.filter(
              (material) => material.category === category.name,
            );
            const filesHtml = !canView
              ? '<span class="panel-sub">—</span>'
              : files.length
                ? files
                    .map((file) => {
                      const deleteBtn =
                        maintenanceMode === "full" && canDelete
                          ? `<button class="link" data-material-delete="${file.id}">删除</button>`
                          : "";
                      const replaceBtn =
                        maintenanceMode === "full" && canUpload && canDelete
                          ? `<button class="link" data-material-replace="${file.id}">替换</button>`
                          : "";
                      return `<div class="material-file"><div class="material-file-main"><span class="material-file-name">${escapeHtml(file.name)}</span><span class="list-sub">${formatFileSize(file.size)} · ${escapeHtml(file.addedBy)} · ${escapeHtml(file.addedAt)}</span></div><div class="material-file-actions">${deleteBtn}${replaceBtn}</div></div>`;
                    })
                    .join("")
                : '<span class="panel-sub">暂无</span>';
            const canAdd =
              canUpload &&
              (maintenanceMode === "full" ||
                maintenanceMode === "completed-add");
            const addBtn = canAdd
              ? `<button class="btn" type="button" data-material-add="${category.name}">${
                  maintenanceMode === "completed-add" ? "补充文件" : "添加文件"
                }</button>`
              : "";
            const target =
              maintenanceMode === "completed-add" && canAdd
                ? ' data-material-supplement-target tabindex="-1"'
                : "";
            const countText = canView ? `${files.length} 个文件` : "—";
            return (
              `<section class="project-material-group"${target}>` +
              `<div class="project-material-group-head"><div><div class="project-material-group-title">${escapeHtml(category.name)}</div><div class="project-material-group-meta">${category.required ? "必填" : "可选"} · ${countText}</div></div>${addBtn}</div>` +
              `<div class="project-material-files">${filesHtml}</div>` +
              `</section>`
            );
          })
          .join("");
        const results = currentProjectMaterialResults();
        const resultsHtml = results.length
          ? `<div class="project-detail-section project-material-results"><div class="section-title">文件处理结果</div><div>${results
              .map(
                (result) =>
                  `<div class="material-result ${result.ok ? "ok" : "fail"}">${escapeHtml(result.name)}：${result.ok ? "已建立关联" : escapeHtml(result.reason)}</div>`,
              )
              .join("")}</div></div>`
          : "";
        return (
          `<div class="project-detail-section"><div class="section-title">项目资料</div><div class="project-material-groups">${materialGroups || '<div class="empty">暂无资料分类</div>'}</div></div>` +
          '<input type="file" id="materialAddInput" multiple style="display:none">' +
          '<input type="file" id="materialReplaceInput" style="display:none">' +
          resultsHtml
        );
      }
      function projectSatisfactionTab(project) {
        return `<div class="project-detail-section"><div class="section-title">满意度（1-100 分）</div>${projectSatisfactionHtml(project)}</div>`;
      }
      function projectResponsibilitySummary(item) {
        if (item.referenceSummary) return item.referenceSummary;
        if (!item.referenceId) return "";
        return `${item.area || "未填写"}责任由${item.fromOwner || "未填写"}交接给${item.toOwner || "未填写"}（${item.referenceType || "责任变更"}）`;
      }
      function projectResponsibilityItemHtml(item) {
        if (item.isCreation) {
          return `<div class="timeline-item project-history-item"><div class="timeline-title">创建立项，项目负责人 ${escapeHtml(item.owner)}</div><div class="project-history-meta">实际操作人 ${escapeHtml(item.operator)} · 生效时间 ${escapeHtml(item.effectiveAt)}</div></div>`;
        }
        const facts = [
          item.type === "ecosystem_project_transfer" ? "" : `<div><span>责任地区</span>${escapeHtml(item.area || "未填写")}</div>`,
          item.referenceId
            ? `<div><span>关联业务编号</span>${escapeHtml(item.referenceId)}</div>`
            : "",
          item.referenceId
            ? `<div><span>关联业务摘要</span>${escapeHtml(projectResponsibilitySummary(item))}</div>`
            : "",
          item.reason
            ? `<div><span>变更原因</span>${escapeHtml(item.reason)}</div>`
            : "",
        ].join("");
        return `<div class="timeline-item project-history-item"><div class="timeline-title">项目负责人：${escapeHtml(item.fromOwner || "未填写")} → ${escapeHtml(item.toOwner || "未填写")}</div><div class="project-history-facts">${facts}</div><div class="project-history-meta">实际操作人 ${escapeHtml(item.operator || "未填写")} · 生效时间 ${escapeHtml(normalizedProjectHistoryTime(item.effectiveAt))}</div></div>`;
      }
      function projectChangeItemHtml(entry) {
        const displayHistoryValue = (change, value) => {
          if (["开始时间", "结束时间"].includes(change.field))
            return normalizedProjectHistoryTime(value);
          return value === null || value === undefined || value === "" || value === "—"
            ? "未填写"
            : amountHistoryValue(change.field, value);
        };
        const categories = entry.categories
          .map(
            (category) =>
              `<span class="project-history-category" data-history-category="${escapeHtml(category)}">${escapeHtml(category)}</span>`,
          )
          .join("");
        const changes = entry.changes
          .map(
            (change) =>
              `<div class="project-history-change"><span>${escapeHtml(amountHistoryField(change.field))}</span>：${escapeHtml(displayHistoryValue(change, change.before))} <b aria-label="变更为">→</b> ${escapeHtml(displayHistoryValue(change, change.after))}</div>`,
          )
          .join("");
        const summaries = entry.summaries
          .map(
            (summary) =>
              `<div class="project-history-summary">${escapeHtml(summary)}</div>`,
          )
          .join("");
        const facts = [
          entry.reason
            ? { label: "变更原因", value: entry.reason }
            : null,
          ...entry.facts,
        ]
          .filter(Boolean)
          .map(
            (fact) =>
              `<div><span>${escapeHtml(amountHistoryField(fact.label))}</span>${escapeHtml(amountHistoryValue(fact.label, fact.value))}</div>`,
          )
          .join("");
        return `<div class="timeline-item project-history-item"><div class="project-history-head"><div class="project-history-categories">${categories}</div><div class="timeline-title">${escapeHtml(entry.title)}</div></div>${changes || summaries ? `<div class="project-history-body">${changes}${summaries}</div>` : ""}<div class="project-history-meta">实际操作人 ${escapeHtml(entry.operator)} · 操作/生效时间 ${escapeHtml(entry.time)}</div>${facts ? `<div class="project-history-facts">${facts}</div>` : ""}</div>`;
      }
      function projectHistoryTab(project) {
        const currentOwner = projectCurrentOwner(project);
        const responsibilityRecords = sortedProjectHistory(
          [
            {
              isCreation: true,
              owner: project.ownerSnapshot,
              operator: project.createdBy || project.ownerSnapshot,
              effectiveAt: normalizedProjectHistoryTime(project.createdAt),
            },
            ...projectResponsibilityHistory(project),
          ],
          "effectiveAt",
        );
        const responsibilityPage = projectHistoryPage(
          "responsibility",
          responsibilityRecords,
        );
        const responsibilityHtml = responsibilityPage.items
          .map(projectResponsibilityItemHtml)
          .join("");
        const changes = sortedProjectHistory(
          projectChangeHistory(project),
          "time",
        ).map((entry) =>
          normalizeProjectChangeEntry(entry, entry._historyIndex),
        );
        const changePage = projectHistoryPage("change", changes);
        const changeHtml = changePage.items.length
          ? `<div class="timeline project-history-timeline">${changePage.items.map(projectChangeItemHtml).join("")}</div>${projectHistoryPaginationHtml("change", changePage)}`
          : '<div class="empty">暂无变更记录</div>';
        return `<div class="project-detail-section"><div class="section-title">项目责任</div><div class="detail-grid"><div class="detail-item"><label>创建负责人快照</label><div>${escapeHtml(project.ownerSnapshot)}</div></div><div class="detail-item"><label>当前项目负责人</label><div>${escapeHtml(currentOwner)}</div></div></div></div><div class="project-detail-section"><div class="section-title">责任历史</div><div class="timeline project-history-timeline">${responsibilityHtml}</div>${projectHistoryPaginationHtml("responsibility", responsibilityPage)}</div><div class="project-detail-section"><div class="section-title">变更历史</div>${changeHtml}</div>`;
      }
      function renderProjectDetail() {
        if (!currentUser) return "";
        const project = projectById(selectedProjectId);
        normalizeProjectLifecycle(project);
        if (!project || !projectIsVisibleToCurrentUser(project)) {
          return (
            '<div class="project-page project-detail-page">' +
            pageHead("项目详情", "当前账号没有查看该项目的权限。") +
            `<section class="panel project-detail-panel"><div class="empty"><div class="empty-icon">403</div><strong>无权访问</strong><p class="panel-sub">该账号无权查看此项目，未返回项目是否存在或任何项目信息。</p></div></section>` +
            "</div>"
          );
        }
        const tabs = [
          ["basic", "基本信息"],
          ["staff", "人员安排"],
          ["materials", "资料"],
          ["satisfaction", "满意度"],
          ["history", "变更与责任历史"],
        ];
        const tabContent = {
          basic: projectBasicTab(project),
          staff: projectStaffTab(project),
          materials: projectMaterialsTab(project),
          satisfaction: projectSatisfactionTab(project),
          history: projectHistoryTab(project),
        }[projectDetailTab];
        const detailActions = [
          canEditProject(project)
            ? `<button class="btn btn-primary" data-project-edit>编辑</button>`
            : "",
          canConfirmProjectDelivery(project)
            ? `<button class="btn btn-primary" data-project-confirm-delivery>确认 AI 软件项目交付</button>`
            : "",
          canConfirmProjectAmount(project)
            ? `<button class="btn btn-primary" data-project-amount-confirm>${pendingProjectAmountApproval(project) ? "查看金额审批" : "确认项目金额"}</button>`
            : "",
          canRequestProjectExpense(project)
            ? `<button class="btn" data-project-expense="${escapeHtml(project.id)}">发起项目报销</button>`
            : "",
          canRegisterProjectPayment(project)
            ? `<button class="btn btn-primary" data-project-payment="${escapeHtml(project.id)}">登记回款</button>`
            : "",
          projectFinanceCanView(project)
            ? `<button class="btn" data-project-finance="${escapeHtml(project.id)}">项目财务</button>`
            : "",
          canCancelProject(project)
            ? `<button class="btn" data-project-cancel-open>取消项目</button>`
            : "",
          canTerminateProject(project)
            ? `<button class="btn" data-project-terminate-open>中止项目</button>`
            : "",
          canSupplementProjectMaterial(project)
            ? `<button class="btn" data-project-supplement>补充资料</button>`
            : "",
          canDeleteProject(project)
            ? `<button class="btn btn-danger" data-project-delete="${escapeHtml(project.id)}">删除项目</button>`
            : "",
          '<button class="btn" id="backToProjects">返回项目列表</button>',
        ].join(" ");
        return (
          '<div class="project-page project-detail-page">' +
          pageHead(
            "项目详情",
            "查看项目资料与执行进展。",
            detailActions,
          ) +
          `<section class="panel project-detail-panel"><div class="detail-hero project-detail-hero"><div class="avatar">项</div><div class="project-detail-identity"><div class="detail-name">${escapeHtml(project.name)}</div></div><div class="spacer"></div>${projectStageTag(project.stage)}</div><div class="tabs detail-tabs">${tabs
            .map(
              ([key, label]) =>
                `<button class="tab ${projectDetailTab === key ? "active" : ""}" data-project-tab="${key}">${label}</button>`,
            )
            .join("")}</div><div class="panel-body project-detail-body">${tabContent}</div></section>` +
          "</div>"
        );
      }
      function projectDirectionTaxRate(direction) {
        if (
          direction?.taxRate !== null &&
          direction?.taxRate !== undefined &&
          direction?.taxRate !== "" &&
          Number.isFinite(Number(direction.taxRate))
        )
          return Number(direction.taxRate);
        const untaxed = Number(direction?.untaxedPrice);
        const taxed = Number(direction?.taxedPrice);
        if (!untaxed) return null;
        return ((taxed - untaxed) / untaxed) * 100;
      }
      function formatConfigPercent(value) {
        if (value === null || value === undefined) return "—";
        return `${Number(value).toFixed(2)}%`;
      }
      function configStatusTag(status) {
        return `<span class="tag ${status === "正常" ? "green" : ""}">${status}</span>`;
      }
      function projectPackageStatus(pkg) {
        if (pkg && pkg.status !== "已到期" && pkg.validTo && pkg.validTo < DEMO_TODAY)
          pkg.status = "已到期";
        return pkg?.status || "";
      }
      function isProjectPackageValid(pkg) {
        return (
          projectPackageStatus(pkg) === "正常" &&
          pkg.validFrom <= DEMO_TODAY &&
          pkg.validTo >= DEMO_TODAY
        );
      }
      function scopedProjectPackages() {
        if (!currentUser || !hasOperationPermission("packages.view")) return [];
        if (hasOperationPermission("packages.manage")) { projectPackages.forEach(projectPackageStatus); return projectPackages; }
        return projectPackages.filter(isProjectPackageValid);
      }
      function scopedPlatformCompanies() {
        if (!currentUser || !hasOperationPermission("platform-companies.view"))
          return [];
        if (hasOperationPermission("platform-companies.manage"))
          return platformCompanies;
        return platformCompanies.filter((company) => company.status === "正常");
      }
      function projectPackageDetailHtml(pkg) {
        projectPackageStatus(pkg);
        const directionRows = pkg.directions
          .map((direction) => {
            const rate = projectDirectionTaxRate(direction);
            return (
              `<tr><td>${escapeHtml(direction.intro)}</td>` +
              `<td>${formatProjectMoney(direction.untaxedPrice)}</td>` +
              `<td>${rate === null ? "—" : formatConfigPercent(rate)}</td>` +
              `<td>${formatProjectMoney(direction.taxedPrice)}</td></tr>`
            );
          })
          .join("");
        return (
          '<div class="drawer-head"><div class="modal-title">采购包详情</div><button class="icon-btn close" data-close title="关闭" aria-label="关闭">×</button></div>' +
          '<div class="drawer-body project-package-detail-drawer">' +
          `<div class="detail-hero project-package-detail-hero"><div class="avatar">采</div><div><div class="detail-name">${escapeHtml(pkg.name)}</div></div><div class="spacer"></div>${configStatusTag(pkg.status)}</div>` +
          '<div class="project-detail-section"><div class="section-title">基本信息</div><div class="detail-grid">' +
          `<div class="detail-item"><label>采购包编号</label><div>${escapeHtml(pkg.id)}</div></div>` +
          `<div class="detail-item"><label>有效期起</label><div>${escapeHtml(pkg.validFrom)}</div></div>` +
          `<div class="detail-item"><label>有效期止</label><div>${escapeHtml(pkg.validTo)}</div></div>` +
          `<div class="detail-item"><label>创建时间</label><div>${escapeHtml(pkg.createdAt || "—")}</div></div>` +
          `<div class="detail-item"><label>最近编辑时间</label><div>${escapeHtml(pkg.lastEditedAt || "—")}</div></div>` +
          "</div></div>" +
          '<div class="project-detail-section"><div class="section-title">课程方向</div><div class="table-wrap"><table class="project-package-detail-table"><thead><tr><th>课程方向</th><th>不含税报价（元/天）</th><th>税率（%）</th><th>含税报价（元/天）</th></tr></thead>' +
          `<tbody>${directionRows}</tbody></table></div></div></div>`
        );
      }
      function renderProjectPackages() {
        if (!currentUser) return "";
        if (!hasOperationPermission("packages.view"))
          return forbiddenPage("采购包管理", "当前账号无采购包查看权限。");
        const canManage = hasOperationPermission("packages.manage");
        const visible = scopedProjectPackages()
          .slice()
          .sort((left, right) => left.id.localeCompare(right.id));
        const actions = canManage
          ? '<button class="btn btn-primary" data-config-action="add-package">新增采购包</button>'
          : "";
        const filters =
          '<div class="toolbar filter-toolbar">' +
          filterField(
            "采购包编号",
            '<input class="input" id="projectPackageIdFilter" maxlength="13" placeholder="采购包编号">',
          ) +
          filterField(
            "采购包名称",
            '<input class="input" id="projectPackageNameFilter" maxlength="100" placeholder="采购包名称">',
          ) +
          (canManage
            ? filterField(
                "状态",
                '<select class="input" id="projectPackageStatusFilter"><option value="">全部状态</option><option value="正常">正常</option><option value="停用">停用</option><option value="已到期">已到期</option></select>',
              )
            : "") +
          filterField(
            "创建时间起",
            '<input class="input" id="projectPackageCreatedFromFilter" type="date">',
          ) +
          filterField(
            "创建时间止",
            '<input class="input" id="projectPackageCreatedToFilter" type="date">',
          ) +
          filterField(
            "最近编辑时间起",
            '<input class="input" id="projectPackageEditedFromFilter" type="date">',
          ) +
          filterField(
            "最近编辑时间止",
            '<input class="input" id="projectPackageEditedToFilter" type="date">',
          ) +
          filterActions(
            '<button class="btn btn-primary" id="applyProjectPackageFilters" type="button">筛选</button><button class="btn" id="resetProjectPackageFilters" type="button">重置</button>',
          ) +
          "</div>";
        const rows = visible
          .map((pkg) => {
            const packageId = escapeHtml(pkg.id);
            const packageName = escapeHtml(pkg.name);
            const packageNameFilter = escapeHtml(pkg.name.toLowerCase());
            const packageStatus = escapeHtml(pkg.status);
            const createdAt = escapeHtml(pkg.createdAt || "");
            const lastEditedAt = escapeHtml(pkg.lastEditedAt || "");
            const manageOps = canManage && projectPackageStatus(pkg) !== "已到期"
              ? `<button class="link" data-config-action="edit-package" data-config-id="${pkg.id}">编辑</button><button class="link" data-config-action="${pkg.status === "正常" ? "stop-package" : "restore-package"}" data-config-id="${pkg.id}">${pkg.status === "正常" ? "停用" : "恢复"}</button>`
              : "";
            const ops = `<span class="project-config-actions"><button class="link" data-config-action="view-package" data-config-id="${pkg.id}">详情</button>${manageOps}</span>`;
            return `<tr data-page-row data-project-package-row data-package-id="${packageId}" data-package-name="${packageNameFilter}" data-package-status="${packageStatus}" data-package-created-date="${createdAt.slice(0, 10)}" data-package-edited-date="${lastEditedAt.slice(0, 10)}"><td>${packageId}</td><td>${packageName}</td><td>${configStatusTag(pkg.status)}</td><td>${pkg.validFrom} ~ ${pkg.validTo}</td><td>${createdAt || "—"}</td><td>${lastEditedAt || "—"}</td><td>${pkg.directions.length} 个</td><td>${ops}</td></tr>`;
          })
          .join("");
        return (
          '<div class="project-page project-config-page">' +
          pageHead(
            "采购包管理",
            "查看采购包与课程配置。",
            actions,
          ) +
          `<section class="panel project-config-panel">${filters}<div class="table-wrap project-config-table-wrap"><table class="project-config-table project-package-table" data-paged-table="m11-packages"><thead><tr><th>采购包编号</th><th>采购包名称</th><th>状态</th><th>有效期</th><th>创建时间</th><th>最近编辑时间</th><th>课程方向</th><th>操作</th></tr></thead><tbody>${rows || '<tr data-empty-row id="projectPackageDefaultEmpty"><td colspan="8"><div class="empty">暂无采购包</div></td></tr>'}<tr data-filter-empty id="projectPackageFilterEmpty" style="display:none"><td colspan="8"><div class="empty">未找到符合条件的采购包，请调整条件或重置筛选</div></td></tr></tbody></table></div>${tablePagination("m11-packages")}</section>` +
          "</div>"
        );
      }
      const PROJECT_RESOURCE_COOPERATION = {
        "采购包课程": ["独立交付", "走账合作"],
        "平台师资合作": ["师资合作"],
        "框架服务": ["独立交付", "走账合作"],
        "独立项目": ["独立交付", "走账合作"],
      };
      function projectCooperationOptions(resource) {
        return PROJECT_RESOURCE_COOPERATION[resource] || [];
      }
      // 兼容存量项目的走账合作存储值。
      function projectCooperationLabel(value, option = false) {
        if (value === "走账合作") return option ? "平台合作（选平台公司）" : "平台合作";
        if (value === "独立交付" && option) return "独立交付（不涉及平台公司）";
        return value;
      }
      function projectCompanyOptionLabel(company, cooperation) {
        return escapeHtml(cooperation === "走账合作"
          ? [company.name, formatConfigPercent(company.managementFeeRate), company.remarks || "—"].join(" ｜ ")
          : company.name + "（" + company.id + "）");
      }
      function projectResourceTypes(type) {
        if (type === "培训项目") return ["采购包课程", "平台师资合作", "框架服务", "独立项目"];
        if (type === "AI软件项目") return ["框架服务", "独立项目"];
        return [];
      }
      function projectAvailableResourceTypes(type, project = null) {
        const types = projectResourceTypes(type);
        if (project) return types.filter(resource => (resource === "平台师资合作") === isEcosystemProject(project));
        if (canCreateCompanyProjects()) return types;
        return types.filter(resource => resource === "平台师资合作" ? Boolean(currentEcosystemEmployee()) : ["pm", "director"].includes(currentUser?.role));
      }
      function projectOwnerFieldHtml(project, resource = project?.resourceType || "", selectedCode = "") {
        if (!project && projectCreateCustomerIsPlatform($("#pfCustomer")?.value) && canCreateCompanyProjects())
          return projectFormFieldHtml("pfOwner", "项目负责人", `<select class="input" id="pfOwner"><option value="">请选择生态合作员</option>${employees.filter(validEcosystemEmployee).map(employee => `<option value="${employee.code}" ${employee.code === selectedCode ? "selected" : ""}>${escapeHtml(employee.name)} · ${employee.code}</option>`).join("")}</select>`, true);
        const customer = customers.find(item => item.id === Number($("#pfCustomer")?.value));
        const owner = project ? projectCurrentOwner(project) : projectCreateCustomerIsPlatform($("#pfCustomer")?.value) ? currentEcosystemEmployee()?.name : customer ? resolveProjectOwner(customer) : "";
        return `<div class="form-group"><label class="form-label">项目负责人</label><div class="input" id="pfOwner">${escapeHtml(owner || "—")}</div></div>`;
      }
      function refreshProjectOwnerField() {
        const project = currentPage === "project-edit" ? projectById(selectedProjectId) : null;
        const host = $("#pfOwnerHost");
        if (host) host.innerHTML = projectOwnerFieldHtml(project, $("#pfResource")?.value, $("#pfOwner")?.value || "");
        if (!project && $("#pfOwner")) $("#pfOwner").onchange = refreshProjectFormDynamics;
      }
      function projectUsesPlatformCustomer(resource = "") {
        return resource === "平台师资合作" || (!resource && currentUser?.role === "ecology");
      }
      function platformCompanyFeeValid(value, field) {
        if (value === null || value === undefined || String(value).trim() === "") return false;
        const number = Number(value);
        return (field !== "cooperationPay" || Number.isFinite(parseYuanMoney(value))) && Number.isFinite(number) && number >= 0 &&
          (field !== "managementFeeRate" || number <= 100) &&
          number === Number(number.toFixed(2));
      }
      function platformCompanySupports(company, cooperation) {
        if (!company || company.status !== "正常") return false;
        const field = cooperation === "走账合作" ? "managementFeeRate" : cooperation === "师资合作" ? "cooperationPay" : "";
        return Boolean(field && platformCompanyFeeValid(company[field], field));
      }
      function projectCreatableCustomers(resource = $("#pfResource")?.value || "") {
        if (!canStartProjectCreation()) return [];
        if (projectUsesPlatformCustomer(resource))
          return canCreateCompanyProjects() || currentEcosystemEmployee() ? platformCompanies.filter(company => platformCompanySupports(company, "师资合作")) : [];
        if (canCreateCompanyProjects())
          return customers.filter((customer) => !customer.archived);
        if (currentUser.role === "pm") {
          return customers.filter(
            (customer) =>
              !customer.archived &&
              companyIsVisible(customer),
          );
        }
        if (currentUser.role === "director") {
          return customers.filter(
            (customer) =>
              !customer.archived &&
              companyInCurrentManagedRegion(customer),
          );
        }
        return [];
      }
      function projectClockParts(time) {
        const [hour, minute] = time.split(":").map(Number);
        return { hour, minute };
      }
      function projectTimeNotAfterNoon(time) {
        const { hour, minute } = projectClockParts(time);
        return hour < 12 || (hour === 12 && minute === 0);
      }
      function projectTimeAtOrAfterNoon(time) {
        return projectClockParts(time).hour >= 12;
      }
      function naturalDayCount(startTime, endTime) {
        const startDate = startTime.slice(0, 10);
        const endDate = endTime.slice(0, 10);
        const startClock = startTime.slice(11);
        const endClock = endTime.slice(11);
        if (startDate === endDate) {
          if (projectTimeAtOrAfterNoon(startClock)) return 0.5;
          return projectTimeNotAfterNoon(endClock) ? 0.5 : 1;
        }
        const start = new Date(`${startDate}T00:00:00`);
        const end = new Date(`${endDate}T00:00:00`);
        const middleDays = Math.round((end - start) / 86400000) - 1;
        const startPart = projectTimeAtOrAfterNoon(startClock) ? 0.5 : 1;
        const endPart = projectTimeNotAfterNoon(endClock) ? 0.5 : 1;
        return startPart + middleDays + endPart;
      }
      function projectCalculatedDays(project) {
        if (!project?.startTime || !project?.endTime) return project?.days || "";
        return naturalDayCount(project.startTime, project.endTime);
      }
      function round2(value) {
        return Math.round(value * 100) / 100;
      }
      function projectAmountFormulaText(type, resourceType = "") {
        if (["框架服务", "独立项目"].includes(resourceType)) return "由项目负责人填写，不按天数计算";
        if (type === "培训项目")
          return "项目金额（万元） = 项目单价（元/天） × 项目确认天数 ÷ 10000";
        if (type === "AI软件项目") return "由项目负责人填写，不按天数计算";
        return "";
      }
      function projectSettlementFormulaText(cooperation) {
        if (["独立交付", "师资合作"].includes(cooperation))
          return "结账金额 = 项目金额";
        if (cooperation === "走账合作")
          return "结账金额 = 项目金额 ×（1 - 管理费比例）";
        return "";
      }
      function projectFormFieldHtml(
        id,
        label,
        innerHtml,
        requiredLabel,
        formulaText,
        formulaId,
      ) {
        const hasFormula = Boolean(formulaId);
        const formula = hasFormula
          ? `<span class="project-money-formula" id="${formulaId}"${formulaText ? "" : ' style="display:none"'}>${escapeHtml(formulaText || "")}</span>`
          : "";
        return `<div class="form-group"><label class="form-label${hasFormula ? " project-money-label" : ""}">${requiredLabel ? '<span class="required-marker" aria-hidden="true">*</span>' : ""}${label}${formula}</label>${innerHtml}<div class="field-error" id="err-${id}"></div></div>`;
      }
      function projectStaffRole(id) { return /Helpers$/.test(id) ? "teachingAssistants" : /Assistants$/.test(id) ? "assistantLecturers" : "lecturers"; }
      function projectSelectedTokens(project, role, names) { return project?.teacherAssignments?.[role] || []; }
      function projectTeacherTokenName(token) { return teacherById(token) ? teacherName(teacherById(token)) : ""; }
      function projectTeacherOptionHtml(tokens, context, role) {
        const candidates = teacherSelectionCandidates(context.directionId, context.start, context.end, role, context.excludeId, context.resourceType);
        const ids = [...new Set([...candidates.filter(t=>!context.filterDirection || t.directions.includes(context.filterDirection)).map(t=>t.id), ...tokens])];
        return ids.map(id => {
          const teacher = teacherById(id), selected = tokens.includes(id);
          const reason = teacher ? teacherEligibility(id, context.directionId, context.start, context.end, role, context.excludeId, context.resourceType) : "老师档案不可用，请重新选择";
          return `<article class="project-teacher-card ${selected ? "is-selected" : ""}" data-instructor-option data-instructor-name="${escapeHtml(projectTeacherTokenName(id))}"><label class="project-teacher-card-choice">${teacher ? teacherPortraitHtml(teacher, "project-teacher-portrait") : ""}<span class="project-teacher-card-info"><span class="project-teacher-card-heading"><span class="project-teacher-card-name">${escapeHtml(projectTeacherTokenName(id))}</span>${teacher ? teacher.directions.map(direction=>`<span class="tag">${escapeHtml(teacherDirectionName(direction))}</span>`).join("") : ""}</span>${teacher ? `<span class="list-sub">${escapeHtml(teacher.teachingTypes.join("、"))} · ${escapeHtml(teacherResidence(teacher))}</span><span class="project-teacher-card-intro">${escapeHtml(teacher.intro || "—")}</span>` : ""}</span><input type="checkbox" data-instructor value="${escapeHtml(id)}" ${selected ? "checked" : ""} ${reason ? "disabled" : ""}></label>${reason ? `<div class="project-teacher-card-foot list-sub">${escapeHtml(reason)}</div>` : `<div class="project-teacher-card-foot"><button type="button" class="link" data-project-teacher-profile="${teacher.id}">资料</button></div>`}</article>`;
        }).join("") + `<div class="empty" data-instructor-empty${ids.length ? " hidden" : ""}>暂无符合当前筛选条件的老师，请检查日期及筛选。</div>`;
      }
      function instructorSelectHtml(id, roleLabel, selectedNames, project = null) {
        const tokens = projectSelectedTokens(project, projectStaffRole(id), selectedNames);
        return `<div class="instructor-picker" id="${id}" data-instructor-picker data-instructor-label="${escapeHtml(roleLabel)}"><button class="multi-select-trigger" type="button" data-instructor-trigger aria-haspopup="dialog"><span>选择${escapeHtml(roleLabel)}</span><span aria-hidden="true">＋</span></button><div hidden data-instructor-values>${tokens.map(token=>`<input type="checkbox" data-instructor value="${escapeHtml(token)}" checked>`).join("")}</div><div class="instructor-selected-list" data-instructor-selected aria-live="polite">${tokens.map(token=>`<span class="instructor-selected-item"><span>${escapeHtml(projectTeacherTokenName(token))}</span><button type="button" class="instructor-selected-remove" data-instructor-remove="${escapeHtml(token)}" aria-label="移除${escapeHtml(projectTeacherTokenName(token))}">×</button></span>`).join("")}</div></div>`;
      }
      function projectCreateCustomerIsPlatform(customerId) {
        return platformCompanies.some(item => item.id === customerId);
      }
      function projectCreateCustomerOptions() {
        return [["客户公司", projectCreatableCustomers("采购包课程")], ["平台公司", projectCreatableCustomers("平台师资合作")]]
          .filter(([, items]) => items.length)
          .map(([label, items]) => `<optgroup label="${label}">${items.map(item => `<option value="${escapeHtml(String(item.id))}">${escapeHtml(item.name)}${item.level ? `（${escapeHtml(item.level)}）` : ""}</option>`).join("")}</optgroup>`).join("");
      }
      function projectCustomerOpportunityCandidates(customerId, ecosystemOwnerCode = "") {
        const platform = projectCreateCustomerIsPlatform(customerId);
        const customer = projectCreatableCustomers(platform ? "平台师资合作" : "采购包课程").find(item => String(item.id) === String(customerId));
        if (!customer) return [];
        const employee = platform ? (canCreateCompanyProjects() ? employees.find(item => item.code === ecosystemOwnerCode) : currentEcosystemEmployee()) : null;
        if (platform && !validEcosystemEmployee(employee)) return [];
        if (!platform && !canCreateCompanyProjects() && currentUser.role === "pm" && resolveProjectOwner(customer) !== currentUser.name) return [];
        const types = platform ? [SALES_ECOSYSTEM_TYPE] : ["培训商机", "AI 项目商机"];
        const customerCode = platform ? customer.id : `CU-${String(customer.id).padStart(4, "0")}`;
        return opportunities.filter(item => !item.deletedAt && item.stage === "中选" && types.includes(item.type) &&
          item.customerCode === customerCode && (!platform || salesEcosystemOwnerCode(item) === employee.code) &&
          !projects.some(project => !isProjectDeleted(project) && project.opportunityId === item.id));
      }
      function projectOpportunityCandidates(type, customerId, resourceType, ecosystemOwnerCode = "") {
        if (!type || !customerId || !resourceType || !projectAvailableResourceTypes(type).includes(resourceType)) return [];
        const platform = resourceType === "平台师资合作";
        if (platform !== projectCreateCustomerIsPlatform(customerId)) return [];
        const expectedType = platform ? SALES_ECOSYSTEM_TYPE : type === "培训项目" ? "培训商机" : "AI 项目商机";
        return projectCustomerOpportunityCandidates(customerId, ecosystemOwnerCode).filter(item => item.type === expectedType);
      }
      function projectCreateResourceTypes(type, customerId) {
        const platform = projectCreateCustomerIsPlatform(customerId);
        return projectAvailableResourceTypes(type).filter(resource =>
          (resource === "平台师资合作") === platform &&
          (resource !== "框架服务" || projectFrameworks.some(item => String(item.customerId) === String(customerId) && projectFrameworkCanView(item) && projectFrameworkStatus(item) === "启用")));
      }
      function projectOpportunityFieldHtml(project) {
        if (project) return `<div class="form-group"><label class="form-label" for="pfOpportunity">所属商机编号</label><input class="input" id="pfOpportunity" value="${escapeHtml(project.opportunityId || "—")}" readonly></div>`;
        return projectFormFieldHtml("pfOpportunity", "所属商机", '<select class="input" id="pfOpportunity" aria-required="true" disabled><option value="">请先选择客户公司</option></select>', true);
      }
      function independentProjectCoursePickerHtml(index, course = {}, totalCourses = 1) {
        const tokens = Array.isArray(course.teacherAssignments?.lecturers) ? course.teacherAssignments.lecturers : [];
        const showCourseSchedule = totalCourses > 1;
        const courseStart = course.startTime ? course.startTime.replace(" ", "T") : "";
        const courseEnd = course.endTime ? course.endTime.replace(" ", "T") : "";
        const scheduleHtml = showCourseSchedule
          ? `<div class="independent-course-schedule"><label class="form-group"><span class="form-label">开始时间</span><input class="input" type="datetime-local" data-independent-course-start value="${escapeHtml(courseStart)}"></label><label class="form-group"><span class="form-label">结束时间</span><input class="input" type="datetime-local" data-independent-course-end value="${escapeHtml(courseEnd)}"></label></div>`
          : "";
        return `<div class="independent-course-row" data-independent-course-row data-course-index="${index}"><div class="independent-course-fields"><input class="input" data-independent-course-name value="${escapeHtml(course.name || "")}" placeholder="填写课程名称">${scheduleHtml}<div class="field-error" data-independent-course-error></div></div><div class="independent-course-teacher"><div class="instructor-picker" id="pfCourseTeacher_${index}" data-instructor-picker data-instructor-label="主讲老师"><button class="multi-select-trigger" type="button" data-instructor-trigger aria-haspopup="dialog"><span>选择主讲老师</span><span aria-hidden="true">＋</span></button><div hidden data-instructor-values>${tokens.map(token => `<input type="checkbox" data-instructor value="${escapeHtml(token)}" checked>`).join("")}</div><div class="instructor-selected-list" data-instructor-selected aria-live="polite">${tokens.map(token => `<span class="instructor-selected-item"><span>${escapeHtml(projectTeacherTokenName(token))}</span><button type="button" class="instructor-selected-remove" data-instructor-remove="${escapeHtml(token)}" aria-label="移除${escapeHtml(projectTeacherTokenName(token))}">×</button></span>`).join("")}</div></div></div><button type="button" class="link independent-course-remove" data-remove-independent-course="${index}">删除</button></div>`;
      }
      function independentProjectCoursesHtml(project) {
        const courses = Array.isArray(project?.courses) && project.courses.length ? project.courses : [{}];
        return `<div id="pfIndependentCourses" class="independent-course-list">${courses.map((course, index) => independentProjectCoursePickerHtml(index, course, courses.length)).join("")}</div><button type="button" class="btn" id="addIndependentCourse">新增课程</button><div class="field-error" id="err-pfIndependentCourses"></div>`;
      }
      function projectFormHtml(project) {
        const editing = Boolean(project);
        const type = project?.type || "";
        const daysHelpText =
          type === "培训项目" && ["采购包课程", "平台师资合作"].includes(project?.resourceType)
            ? "项目费用按此天数计算"
            : type === "AI软件项目" || ["框架服务", "独立项目"].includes(project?.resourceType)
              ? "仅用于记录项目周期，不参与项目金额计算"
              : "";
        const calculatedDays = project ? projectCalculatedDays(project) : "";
        const confirmationDaysEdited = Boolean(
          project && project.days !== calculatedDays,
        );
        const resourceType = project?.resourceType || "";
        const cooperation = project?.cooperation || "";
        const validPackages = projectPackages.filter(isProjectPackageValid);
        const validCompanies = platformCompanies.filter(
          (company) => platformCompanySupports(company, cooperation),
        );
        const referencedPackage = project?.packageId
          ? projectPackages.find((pkg) => pkg.id === project.packageId)
          : null;
        const referencedCompany = project?.companyId
          ? platformCompanies.find((company) => company.id === project.companyId)
          : null;
        const packageCandidates = [];
        if (referencedPackage) packageCandidates.push(referencedPackage);
        validPackages.forEach((pkg) => {
          if (!packageCandidates.some((item) => item.id === pkg.id))
            packageCandidates.push(pkg);
        });
        const companyCandidates = [];
        if (referencedCompany) companyCandidates.push(referencedCompany);
        validCompanies.forEach((company) => {
          if (!companyCandidates.some((item) => item.id === company.id))
            companyCandidates.push(company);
        });
        const customerOptions = editing
          ? `<option value="${project.customerId}" selected>${escapeHtml(project.customerSnapshot?.name || "—")}${project.customerSnapshot?.level ? `（${escapeHtml(project.customerSnapshot.level)}）` : ""}</option>`
          : projectCreateCustomerOptions();
        const resourceOptions = `<option value="">请选择资源类型</option>${projectAvailableResourceTypes(type, project)
          .map(
            (item) =>
              `<option value="${item}" ${resourceType === item ? "selected" : ""}>${item}</option>`,
          )
          .join("")}`;
        const cooperationOptions = `<option value="">请选择合作形式</option>${projectCooperationOptions(resourceType, project)
          .map(
            (item) =>
              `<option value="${item}" ${cooperation === item ? "selected" : ""}>${projectCooperationLabel(item, true)}</option>`,
          )
          .join("")}`;
        const packageOptions = `<option value="">请选择采购包</option>${packageCandidates
          .map(
            (pkg) =>
              `<option value="${pkg.id}" ${project?.packageId === pkg.id ? "selected" : ""}>${pkg.name}（${pkg.id}）</option>`,
          )
          .join("")}`;
        const referencedDirections =
          packageCandidates.find((pkg) => pkg.id === (project?.packageId || ""))
            ?.directions || [];
        const directionList = [...referencedDirections];
        if (
          editing &&
          project?.directionIntro &&
          !directionList.some((direction) => direction.intro === project.directionIntro)
        ) {
          directionList.push({ intro: project.directionIntro });
        }
        const directionOptions = `<option value="">请选择课程</option>${directionList
          .map(
            (direction) =>
              `<option value="${direction.intro}" ${project?.directionIntro === direction.intro ? "selected" : ""}>${escapeHtml(direction.label || direction.intro)}</option>`,
          )
          .join("")}`;
        const companyOptions = `<option value="">请选择平台公司</option>${companyCandidates
          .map(
            (company) =>
              `<option value="${company.id}" ${project?.companyId === company.id ? "selected" : ""}>${projectCompanyOptionLabel(company, cooperation)}</option>`,
          )
          .join("")}`;
        const initialManagementFeeRate =
          cooperation === "走账合作"
            ? project?.snapshot?.managementFeeRate ??
              referencedCompany?.managementFeeRate ??
              null
            : null;
        const isTraining = type === "培训项目";
        const calculatedTrainingAmount = isTraining && ["采购包课程", "平台师资合作"].includes(resourceType);
        const amountField = calculatedTrainingAmount
          ? `<input class="input" id="pfAmount" value="${project ? wanMoneyInput(project.amount) : ""}" disabled>`
          : `<input class="input" id="pfAmount" type="number" min="0.000001" step="0.000001" value="${project ? wanMoneyInput(project.amount) : ""}">`;
        const personnelHtml =
          (resourceType === "独立项目" ? "" : `<div class="form-group full" id="pfProjectLecturerField"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>主讲师</label>${instructorSelectHtml("pfLecturers", "主讲师", project?.lecturers || [], project)}<div class="field-error" id="err-pfLecturers"></div></div>`) +
          `<div class="form-group full"><label class="form-label">辅训老师</label>${instructorSelectHtml("pfAssistants", "辅训老师", project?.assistantLecturers || [], project)}</div>` +
          `<div class="form-group full"><label class="form-label">项目助教</label>${instructorSelectHtml("pfHelpers", "项目助教", project?.teachingAssistants || [], project)}</div>`;
        return (
          `<div class="form-grid">` +
          projectFormFieldHtml(
            "pfName",
            "项目名称",
            `<input class="input" id="pfName" value="${escapeHtml(project?.name || "")}">`,
            true,
          ) +
          projectFormFieldHtml(
            "pfCustomer",
            "客户公司",
            `<select class="input" id="pfCustomer" ${editing ? "disabled" : ""}><option value="">请选择客户公司</option>${customerOptions}</select>`,
            true,
          ) +
          `<div class="form-group"><label class="form-label">客户编号</label><div class="input" id="pfCustomerCode">${project ? project.customerSnapshot?.customerCode || "—" : "—"}</div></div>` +
          `<div id="pfOwnerHost" style="display:contents">${projectOwnerFieldHtml(project, resourceType)}</div>` +
          projectOpportunityFieldHtml(project) +
          projectFormFieldHtml("pfType", "项目类型", `<input class="input" id="pfType" value="${escapeHtml(type)}" readonly>`, true) +
          `<div class="form-group"><label class="form-label">地区</label><div class="input" id="pfArea">${project ? projectArea(project) : "—"}</div></div>` +
          `</div>` +
          `<div class="section-title">时间与天数</div><div class="form-grid">` +
          projectFormFieldHtml(
            "pfStart",
            "开始时间",
            `<input class="input" id="pfStart" type="datetime-local" value="${project ? project.startTime.replace(" ", "T") : ""}">`,
            true,
          ) +
          projectFormFieldHtml(
            "pfEnd",
            "结束时间",
            `<input class="input" id="pfEnd" type="datetime-local" value="${project ? project.endTime.replace(" ", "T") : ""}">`,
            true,
          ) +
          projectFormFieldHtml(
            "pfCalculatedDays",
            "系统计算天数",
            `<input class="input" id="pfCalculatedDays" value="${calculatedDays}" disabled>`,
          ) +
          projectFormFieldHtml(
            "pfDays",
            "项目确认天数",
            `<input class="input" id="pfDays" type="number" step="0.5" min="0.5" value="${project ? project.days : ""}" data-user-edited="${confirmationDaysEdited}"><div class="list-sub" id="pfDaysHelp" ${daysHelpText ? "" : 'style="display:none"'}>${daysHelpText}</div>`,
          ) +
          `</div>` +
          `<div class="section-title">资源与金额</div><div class="form-grid">` +
          projectFormFieldHtml(
            "pfResource",
            "资源类型",
            `<select class="input" id="pfResource">${resourceOptions}</select>`,
            true,
          ) +
          projectFormFieldHtml(
            "pfCooperation",
            "合作形式",
            `<select class="input" id="pfCooperation">${cooperationOptions}</select>`,
            true,
          ) +
          projectFormFieldHtml("pfFramework", "框架", `<select class="input" id="pfFramework">${projectFrameworkOptions(project?.customerId, project?.frameworkId, project?.id)}</select>`, true) +
          projectFormFieldHtml(
            "pfPackage",
            "采购包",
            `<select class="input" id="pfPackage">${packageOptions}</select>`,
          ) +
          projectFormFieldHtml(
            "pfDirection",
            "课程",
            `<select class="input" id="pfDirection">${directionOptions}</select>`,
          ) +
          projectFormFieldHtml(
            "pfCompany",
            "平台公司",
            `<select class="input" id="pfCompany">${companyOptions}</select>`, true,
          ) +
          projectFormFieldHtml(
            "pfManagementFeeRate",
            "管理费比例（%）",
            `<input class="input" id="pfManagementFeeRate" type="number" min="0" max="100" step="0.01" placeholder="请先选择平台公司" value="${initialManagementFeeRate === null ? "" : Number(initialManagementFeeRate).toFixed(2)}">`, true,
          ) +
          projectFormFieldHtml(
            "pfUnitPrice",
            "项目单价（含税，元/天）",
            `<input class="input" id="pfUnitPrice" value="${project?.unitPrice != null ? formatProjectMoney(project.unitPrice) : "—"}" disabled>`,
          ) +
          projectFormFieldHtml(
            "pfAmount",
            "项目金额（含税，万元）",
            amountField + (!project ? '<div class="list-sub" id="pfOpportunityAmountReference" aria-live="polite" hidden></div>' : ""),
            !isTraining || resourceType === "框架服务",
            projectAmountFormulaText(type, resourceType),
            "pfAmountFormula",
          ) +
          projectFormFieldHtml(
            "pfSettlement",
            "结账金额（含税，万元）",
            `<input class="input" id="pfSettlement" value="${project ? formatProjectAmount(project.settlementAmount) : "—"}" disabled>`,
            false,
            projectSettlementFormulaText(cooperation),
            "pfSettlementFormula",
          ) +
          `</div>` +
          `<div id="pfIndependentCourseSection" ${isTraining && resourceType === "独立项目" ? "" : 'style="display:none"'}>` +
          `<div class="section-title">课程与主讲老师</div>${independentProjectCoursesHtml(project)}` +
          `</div>` +
          `<div id="pfPersonnelSection" ${isTraining ? "" : 'style="display:none"'}>` +
          `<div class="section-title">项目人员</div>${personnelHtml}` +
          `</div>` +
          `<div class="field-error" id="err-pfConflicts"></div>`
        );
      }
      function projectStageEditFormHtml(project, mode) {
        const isTraining = project.type === "培训项目";
        const calculatedDays = projectCalculatedDays(project);
        const confirmationDaysEdited = project.days !== calculatedDays;
        const endField =
          mode === "in-progress"
            ? projectFormFieldHtml(
                "pfStageEnd",
                "结束时间",
                `<input class="input" id="pfStageEnd" type="datetime-local" value="${project.endTime.replace(" ", "T")}">`,
                true,
              )
            : `<div class="form-group"><label class="form-label">结束时间</label><div class="input">${project.endTime}</div></div>`;
        const personnelHtml = isTraining
          ? `<div class="section-title">项目人员</div>` +
            (project.resourceType === "独立项目" ? "" : `<div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>主讲师</label>${instructorSelectHtml("pfStageLecturers", "主讲师", project.lecturers, project)}<div class="field-error" id="err-pfStageLecturers"></div></div>`) +
            `<div class="form-group full"><label class="form-label">辅训老师</label>${instructorSelectHtml("pfStageAssistants", "辅训老师", project.assistantLecturers, project)}</div>` +
            `<div class="form-group full"><label class="form-label">项目助教</label>${instructorSelectHtml("pfStageHelpers", "项目助教", project.teachingAssistants, project)}</div>` +
            projectFormFieldHtml(
              "pfChangeReason",
              "人员调整原因",
              '<input class="input" id="pfChangeReason">',
            ) +
            `<div class="field-error" id="err-pfConflicts"></div>`
          : "";
        return (
          `<div class="form-grid">` +
          projectFormFieldHtml(
            "pfStageName",
            "项目名称",
            `<input class="input" id="pfStageName" value="${escapeHtml(project.name)}">`,
            true,
          ) +
          `<div class="form-group"><label class="form-label">项目类型</label><div class="input">${project.type}</div></div>` +
          projectOpportunityFieldHtml(project) +
          `<div class="form-group"><label class="form-label">开始时间</label><div class="input">${project.startTime}</div></div>` +
          endField +
          (mode === "in-progress"
            ? projectFormFieldHtml(
                "pfCalculatedDays",
                "系统计算天数",
                `<input class="input" id="pfCalculatedDays" value="${calculatedDays}" disabled>`,
              ) +
              projectFormFieldHtml(
                "pfDays",
                "项目确认天数",
                `<input class="input" id="pfDays" type="number" step="0.5" min="0.5" value="${project.days}" data-user-edited="${confirmationDaysEdited}"><div class="list-sub" id="pfDaysHelp">${isTraining && ["采购包课程", "平台师资合作"].includes(project.resourceType) ? "项目费用按此天数计算" : "仅用于记录项目周期，不参与项目金额计算"}</div>`,
              ) +
              projectFormFieldHtml(
                "pfAmount",
                "项目金额（含税，万元）",
                `<input class="input" id="pfAmount" value="${formatProjectAmount(project.amount)}" disabled>`,
                false,
                projectAmountFormulaText(project.type, project.resourceType),
                "pfAmountFormula",
              ) +
              projectFormFieldHtml(
                "pfSettlement",
                "结账金额（含税，万元）",
                `<input class="input" id="pfSettlement" value="${formatProjectAmount(project.settlementAmount)}" disabled>`,
                false,
                projectSettlementFormulaText(project.cooperation),
                "pfSettlementFormula",
              )
            : "") +
          `</div>` +
          personnelHtml
        );
      }
      function renderProjectFormPage(mode) {
        if (!currentUser) return "";
        const editing = mode === "edit";
        const project = editing ? projectById(selectedProjectId) : null;
        if (editing) {
          normalizeProjectLifecycle(project);
          if (!project || !canEditProject(project))
            return forbiddenPage("编辑项目", "当前账号无编辑该项目的权限。");
        } else if (!canStartProjectCreation()) {
          return forbiddenPage("创建项目", "当前账号无创建项目权限。");
        }
        const editMode = editing ? projectEditMode(project) : null;
        const stageEdit =
          editMode === "in-progress" || editMode === "delivered";
        const title = editing ? "编辑项目" : "创建项目";
        const submitLabel = editing ? "保存" : "创建项目";
        const formBody = stageEdit
          ? projectStageEditFormHtml(project, editMode)
          : projectFormHtml(project);
        return (
          '<div class="project-page project-form-page">' +
          pageHead(
            title,
            editing ? "更新项目信息。" : "填写项目信息，建立项目档案。",
          ) +
          `<section class="panel project-form-panel"><form id="projectForm" class="project-form"><div class="panel-body project-form-body">${formBody}</div><div class="panel-foot project-form-footer"><button class="btn" type="button" data-project-cancel>取消</button><button class="btn btn-primary" type="submit" id="pfSubmit">${submitLabel}</button></div></form></section>` +
          "</div>"
        );
      }
      function renderProjectCreate() {
        return renderProjectFormPage("create");
      }
      function renderProjectEdit() {
        return renderProjectFormPage("edit");
      }
      function renderPlatformCompanies() {
        if (!currentUser) return "";
        if (!hasOperationPermission("platform-companies.view"))
          return forbiddenPage("平台公司管理", "当前账号无平台公司查看权限。");
        const canManage = hasOperationPermission("platform-companies.manage");
        const visible = scopedPlatformCompanies()
          .slice()
          .sort((left, right) => left.id.localeCompare(right.id));
        const actions = canManage
          ? '<button class="btn btn-primary" data-config-action="add-company">新增平台公司</button>'
          : "";
        const filters =
          '<div class="toolbar filter-toolbar">' +
          filterField(
            "平台公司编号",
            '<input class="input" id="platformCompanyIdFilter" maxlength="8" placeholder="平台公司编号">',
          ) +
          filterField(
            "平台公司名称",
            '<input class="input" id="platformCompanyNameFilter" maxlength="100" placeholder="平台公司名称">',
          ) +
          filterField(
            "统一社会信用代码",
            '<input class="input" id="platformCompanyCreditFilter" maxlength="18" placeholder="统一社会信用代码">',
          ) +
          (canManage
            ? filterField(
                "状态",
                '<select class="input" id="platformCompanyStatusFilter"><option value="">全部状态</option><option value="正常">正常</option><option value="停用">停用</option></select>',
              )
            : "") +
          filterActions(
            '<button class="btn btn-primary" id="applyPlatformCompanyFilters" type="button">筛选</button><button class="btn" id="resetPlatformCompanyFilters" type="button">重置</button>',
          ) +
          "</div>";
        const rows = visible
          .map((company) => {
            const companyId = escapeHtml(company.id);
            const companyName = escapeHtml(company.name);
            const companyNameFilter = escapeHtml(company.name.toLowerCase());
            const creditCode = escapeHtml(company.creditCode || "");
            const status = escapeHtml(company.status);
            const ops = canManage
              ? `<span class="project-config-actions"><button class="link" data-config-action="edit-company" data-config-id="${company.id}">编辑</button><button class="link" data-config-action="${company.status === "正常" ? "stop-company" : "restore-company"}" data-config-id="${company.id}">${company.status === "正常" ? "停用" : "恢复"}</button></span>`
              : "—";
            return `<tr data-page-row data-platform-company-row data-company-id="${companyId}" data-company-name="${companyNameFilter}" data-company-credit="${creditCode}" data-company-status="${status}"><td>${companyId}</td><td>${companyName}</td><td>${creditCode || "—"}</td><td>${formatConfigPercent(company.managementFeeRate)}</td><td>${company.cooperationPay == null ? "—" : `${formatProjectMoney(company.cooperationPay)} 元/天`}</td><td style="min-width:160px;max-width:260px;white-space:normal;overflow-wrap:anywhere">${escapeHtml(company.remarks || "—")}</td><td>${configStatusTag(company.status)}</td><td>${ops}</td></tr>`;
          })
          .join("");
        return (
          '<div class="project-page project-config-page">' +
          pageHead(
            "平台公司管理",
            "查看平台公司资料与合作信息。",
            actions,
          ) +
          `<section class="panel project-config-panel">${filters}<div class="table-wrap project-config-table-wrap"><table class="project-config-table project-company-table" style="min-width:1120px" data-paged-table="m11-platform-companies"><thead><tr><th>平台公司编号</th><th>平台公司名称</th><th>统一社会信用代码</th><th>管理费比例</th><th>合作课酬</th><th>备注</th><th>状态</th><th>操作</th></tr></thead><tbody>${rows || '<tr data-empty-row id="platformCompanyDefaultEmpty"><td colspan="8"><div class="empty">暂无平台公司</div></td></tr>'}<tr data-filter-empty id="platformCompanyFilterEmpty" style="display:none"><td colspan="8"><div class="empty">未找到符合条件的平台公司，请调整条件或重置筛选</div></td></tr></tbody></table></div>${tablePagination("m11-platform-companies")}</section>` +
          "</div>"
        );
      }

      function nextProjectFrameworkCode(year = DEMO_TODAY.slice(0, 4)) {
        const prefix = "KJ" + year;
        const sequence = Math.max(0, ...projectFrameworks.filter(item => item.code?.startsWith(prefix)).map(item => Number(item.code.slice(prefix.length)))) + 1;
        return prefix + String(sequence).padStart(6, "0");
      }
      function projectFrameworkLabel(framework) {
        if (!framework) return "—";
        const customer = customers.find(item => String(item.id) === String(framework.customerId));
        return `${framework.code || "—"} · ${framework.name} · ${framework.customerName || customer?.name || "—"} · ${framework.validFrom} ~ ${framework.validTo} · ${formatProjectAmount(framework.amount)}万元`;
      }
      function projectFrameworkCanView(framework) {
        if (!hasPermission("frameworks")) return false;
        const roles = currentRoleTemplateNames();
        if (isProjectConfigAdmin() || roles.some(role => ["总裁", "市场副总"].includes(role))) return true;
        const customer = customers.find(item => String(item.id) === String(framework.customerId));
        return Boolean(customer && ((roles.includes("区域总监") && companyInCurrentManagedRegion(customer)) || (roles.includes("PM") && companyIsVisible(customer))));
      }
      function projectFrameworkProjects(frameworkId) {
        return projects.filter(project => !isProjectDeleted(project) && project.resourceType === "框架服务" && project.frameworkId === frameworkId);
      }
      function projectFrameworkUsage(frameworkId, excludeId = "") {
        let frozen = 0, delivered = 0;
        projectFrameworkProjects(frameworkId).filter(project => project.id !== excludeId).forEach(project => {
          const stage = computeProjectStageAndTodos(project).stage;
          if (["已立项", "进行中"].includes(stage)) frozen += Math.round(Number(project.amount) * 100);
          if (["已交付", "已完成"].includes(stage)) delivered += Math.round(Number(project.amount) * 100);
          if (stage === "已中止" && project.terminationInvolvesSettlement) delivered += Math.round(Number(project.terminationSettlementAmount) * 100);
        });
        const total = Math.round(Number(projectFrameworks.find(item => item.id === frameworkId)?.amount || 0) * 100);
        return { frozen: frozen / 100, delivered: delivered / 100, used: (frozen + delivered) / 100, available: (total - frozen - delivered) / 100 };
      }
      function projectFrameworkStatus(framework, businessDate = DEMO_TODAY) {
        if (framework && framework.status !== "已到期" && framework.validTo < businessDate)
          framework.status = "已到期";
        return framework?.status || "";
      }
      function projectRetainsFramework(projectId, frameworkId) {
        const original = projects.find(item => item.id === projectId);
        return original?.resourceType === "框架服务" && original.frameworkId === frameworkId;
      }
      function projectFrameworkOptions(customerId, selectedId = "", originalProjectId = "") {
        return '<option value="">请选择框架</option>' + projectFrameworks.filter(item => String(item.customerId) === String(customerId) && projectFrameworkCanView(item) && (projectFrameworkStatus(item) === "启用" || projectRetainsFramework(originalProjectId, item.id))).map(item => `<option value="${escapeHtml(item.id)}" ${item.id === selectedId ? "selected" : ""}>${escapeHtml(projectFrameworkLabel(item))}</option>`).join("");
      }
      function projectFrameworkValidation(project, excludeId = "", amountOverride = null) {
        if (project.resourceType !== "框架服务") return "";
        const framework = projectFrameworks.find(item => item.id === project.frameworkId);
        if (!framework) return "请选择框架";
        if (String(framework.customerId) !== String(project.customerId)) return "所选框架不属于当前客户公司";
        const status = projectFrameworkStatus(framework);
        if (!projectRetainsFramework(excludeId, framework.id) && status !== "启用")
          return status === "已到期" ? "框架已到期，不可新增关联项目" : "框架已停用，不可新增关联项目";
        if (!project.startTime || !project.endTime || project.startTime.slice(0, 10) < framework.validFrom || project.endTime.slice(0, 10) > framework.validTo) return "项目执行时间必须在框架有效期内";
        const amount = amountOverride === null ? project.amount : amountOverride;
        if (!Number.isFinite(amount) || amount <= 0) return "请填写大于 0 且最多6位小数的项目金额（含税，万元）";
        if (Math.round(amount * 100) > Math.round(projectFrameworkUsage(framework.id, excludeId).available * 100)) return "框架待使用金额不足";
        return "";
      }
      let frameworkListFilterState={actor:null,filters:{}};
      function frameworkListFilters(){
        if(frameworkListFilterState.actor!==currentUser)frameworkListFilterState={actor:currentUser,filters:{}};
        return frameworkListFilterState.filters;
      }
      function frameworkMatchesListFilters(item,f){
        return (!f.code || item.code===f.code) && listFilterContains(item.name,f.name) && (!f.customer || String(item.customerId)===f.customer) &&
          (!f.status || projectFrameworkStatus(item)===f.status) && (!f.from || Boolean(item.validTo && item.validTo>=f.from)) && (!f.to || Boolean(item.validTo && item.validTo<=f.to));
      }
      function renderProjectFrameworks() {
        if (!hasPermission("frameworks")) return '<div class="empty">无权查看框架</div>';
        const canManage = isProjectConfigAdmin();
        const all=projectFrameworks.filter(projectFrameworkCanView),f=frameworkListFilters();
        const filters=listFilterFormHtml('frameworkListFilters',f,[['code','框架编号'],['name','框架名称'],
          ['customer','客户公司',[...new Map(all.map(item=>[String(item.customerId),customers.find(c=>String(c.id)===String(item.customerId))?.name || '—'])).entries()]],
          ['status','状态',listFilterOptions(['启用','停用','已到期'])],['from','到期日期起','date'],['to','到期日期止','date']]);
        const rows = all.filter(item=>frameworkMatchesListFilters(item,f)).map(item => {
          const customer = customers.find(customer => String(customer.id) === String(item.customerId));
          const usage = projectFrameworkUsage(item.id);
          const status = projectFrameworkStatus(item);
          return `<tr data-page-row><td>${escapeHtml(item.code)}</td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(customer?.name || "—")}</td><td>${formatProjectAmount(item.amount)}</td><td>${item.validFrom}</td><td>${item.validTo}</td><td>${formatProjectAmount(usage.used)}<div class="list-sub">已交付/结算 ${formatProjectAmount(usage.delivered)}；冻结 ${formatProjectAmount(usage.frozen)}</div></td><td>${formatProjectAmount(usage.available)}</td><td><button class="link" type="button" data-framework-projects="${escapeHtml(item.id)}">${projectFrameworkProjects(item.id).length}</button></td><td>${configStatusTag(status)}</td><td>${canManage && status !== "已到期" ? `<div class="actions project-config-actions"><button class="link" type="button" data-framework-edit="${escapeHtml(item.id)}">编辑</button><button class="link" type="button" data-framework-toggle="${escapeHtml(item.id)}" data-framework-next="${status === "启用" ? "停用" : "启用"}">${status === "启用" ? "停用" : "启用"}</button></div>` : "—"}</td></tr>`;
        }).join("");
        return '<div class="project-page project-config-page">' +
          pageHead("框架管理", "查看客户框架与额度使用情况。", canManage ? '<button class="btn btn-primary" id="addProjectFramework">新增框架</button>' : "") +
          `<section class="panel project-config-panel">${filters}<div class="table-wrap project-config-table-wrap"><table class="project-config-table project-framework-table" data-paged-table="m11-frameworks"><thead><tr><th>框架编号</th><th>框架名称</th><th>客户公司</th><th>框架金额（含税，万元）</th><th>开始日期</th><th>到期日期</th><th>已使用（含冻结，万元）</th><th>待使用金额（含税，万元）</th><th>关联项目数</th><th>状态</th><th>操作</th></tr></thead><tbody>${rows || `<tr data-empty-row><td colspan="11"><div class="empty">${all.length?'未找到符合条件的框架':'暂无框架'}</div></td></tr>`}</tbody></table></div>${tablePagination("m11-frameworks")}</section></div>`;
      }
