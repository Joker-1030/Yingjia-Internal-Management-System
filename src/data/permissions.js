      let selectedPermissionRole = "总裁";
      const permissionCatalog = [
        ["dashboard", "经营工作台"],
        ["customers", "客户经营"],
        ["tasks", "维系管理"],
        ["employees", "组织与员工"],
        ["regions", "区域中心与地市配置"],
        ["city-management", "地市管理"],
        ["settings", "客户基础配置"],
        ["imports", "数据导入"],
        ["projects", "项目管理"],
        ["teachers", "培训老师管理"],
        ["teacher-schedule", "内部老师排期（只读）"],
        ["teacher-work", "授课复盘"],
        ["teacher-recommendations", "我的推荐"],
        ["support-results", "方案支撑概览与已立项成果"],
        ["packages", "采购包管理"],
        ["platform-companies", "平台公司管理"],
        ["opportunities", "商机列表"],
        ["sales-supports", "方案支撑"],
        ["sales-targets", "销售指标"],
      ];
      const adminOnlyPermission = ["permissions", "权限授权"];
      const allPermissionCatalog = [...permissionCatalog, adminOnlyPermission];
      const systemRoleTemplates = [
        {
          name: "总裁",
          jobs: ["总裁"],
          scopeType: "company",
          scopeSource: "公司组织",
          objects: [
            "客户单位",
            "关键人",
            "维系任务",
            "维系记录",
            "经营看板",
            "项目",
            "采购包",
            "平台公司",
            "销售指标版本",
            "商机",
            "商机跟进记录",
            "方案支撑请求",
            "老师",
            "渠道",
            "排期",
          ],
          permissions: [
            "dashboard",
            "customers",
            "tasks",
            "employees",
            "regions",
            "settings",
            "projects",
            "teachers",
            "packages",
            "platform-companies",
            "opportunities",
            "sales-targets",
          ],
        },
        {
          name: "市场副总",
          jobs: ["市场副总"],
          scopeType: "market",
          scopeSource: "全国市场业务",
          objects: [
            "客户单位",
            "关键人",
            "维系任务",
            "维系记录",
            "经营看板",
            "项目",
            "采购包",
            "平台公司",
            "销售指标版本",
            "商机",
            "商机跟进记录",
            "方案支撑请求",
            "老师",
            "渠道",
            "排期",
          ],
          permissions: [
            "dashboard",
            "customers",
            "tasks",
            "employees",
            "regions",
            "settings",
            "projects",
            "teachers",
            "packages",
            "platform-companies",
            "opportunities",
            "sales-targets",
          ],
        },
        {
          name: "区域总监",
          jobs: ["区域总监"],
          scopeType: "regions",
          scopeSource: "员工所属区域中心",
          objects: [
            "客户单位",
            "关键人",
            "维系任务",
            "维系记录",
            "经营看板",
            "项目",
            "采购包",
            "平台公司",
            "销售指标版本",
            "商机",
            "商机跟进记录",
            "方案支撑请求",
          ],
          permissions: [
            "dashboard",
            "customers",
            "tasks",
            "employees",
            "regions",
            "imports",
            "projects",
            "packages",
            "platform-companies",
            "opportunities",
            "sales-targets",
          ],
        },
        {
          name: "PM",
          jobs: ["项目经理"],
          scopeType: "cities",
          scopeSource: "地市负责人配置",
          objects: ["客户单位", "关键人", "维系任务", "维系记录", "项目", "采购包", "平台公司", "方案支撑请求", "销售指标版本", "商机", "商机跟进记录"],
          permissions: [
            "dashboard",
            "customers",
            "tasks",
            "employees",
            "city-management",
            "imports",
            "projects",
            "packages",
            "platform-companies",
            "opportunities",
            "sales-targets",
          ],
        },
        {
          name: "HR/人事",
          jobs: ["HR/人事"],
          scopeType: "organization",
          scopeSource: "公司组织",
          objects: ["内部组织", "员工账号"],
          permissions: ["employees"],
        },
        {
          name: "商机支撑",
          jobs: [],
          scopeType: "assigned-supports",
          scopeSource: "方案支撑指派关系",
          objects: ["方案支撑请求"],
          permissions: ["sales-supports"],
        },
        {
          name: "商机支撑主管", jobs: [], scopeType: "company-supports",
          scopeSource: "公司组织", objects: ["方案支撑请求"], permissions: ["sales-supports"],
        },
        {
          name: "生态合作员", jobs: [], scopeType: "owned-ecosystem-projects",
          scopeSource: "项目及商机当前负责人", objects: ["项目", "商机"],
          permissions: ["dashboard", "projects", "opportunities"],
        },
        { name: "老师", jobs: [], scopeType: "own-teacher", scopeSource: "员工关联老师档案", objects: ["老师", "排期"], permissions: ["teachers"] },
        { name: "教学管理人员", jobs: [], scopeType: "teaching-scopes", scopeSource: "admin分配教学管理范围", objects: ["老师", "渠道", "排期"], permissions: ["teachers"] },
        { name: "财务", jobs: [], scopeType: "company", scopeSource: "公司全部项目", objects: ["项目"], permissions: ["dashboard", "projects"] },
        {
          name: "系统管理员",
          jobs: ["内置 admin 账号"],
          scopeType: "company",
          scopeSource: "公司组织",
          objects: [
            "客户单位",
            "关键人",
            "维系任务",
            "维系记录",
            "经营看板",
            "项目",
            "采购包",
            "平台公司",
            "销售指标版本",
            "商机",
            "商机跟进记录",
            "方案支撑请求",
            "账号",
            "平台参数",
            "运行日志",
          ],
          permissions: allPermissionCatalog.map((item) => item[0]),
        },
      ];
      // DEC-256: the live supervisor relationship is the sole director authority.
      const employeeRegionDirectorDepartments = (employee) => employee?.status === "在职"
        ? organizationDepartments.filter(department => department.type === "region" &&
            department.status === "启用" && department.supervisorCode === employee.code)
        : [];
      const employeeRoleNames = (employee) => [
        ...(employee?.manualRoles || employee?.roles || []).filter(role => role !== "区域总监"),
        ...Object.keys(employee?.automaticRoleSources || {}).filter(role => role !== "区域总监"),
        ...(employeeRegionDirectorDepartments(employee).length ? ["区域总监"] : []),
      ].filter((role, index, all) => role && all.indexOf(role) === index);
      const employeeHasRole = (employee, role) =>
        (role !== "区域总监" && employee?.role === role) || employeeRoleNames(employee).includes(role);
      const employeeRoleDisplay = (employee) =>
        employeeRoleNames(employee).join("、") || "未关联业务角色";

      function roleTemplateScopeText(template) {
        return {
          company: "公司全局",
          market: "全国市场",
          regions: "员工所属区域",
          cities: "负责地市",
          organization: "公司组织",
          "company-supports": "公司全部方案支撑",
          "assigned-supports": "本人被指派方案支撑",
          "owned-ecosystem-projects": "本人平台师资合作项目及商机",
          "own-teacher": "本人老师档案与排期",
          "teaching-scopes": "分配的教学管理范围",
        }[template?.scopeType];
      }

      const permissionTreeGroups = [
        { name: "经营概览", items: [["dashboard", "经营工作台", "页面访问"]] },
        { name: "客户经营", items: [["customers", "客户经营", "三栏查看 / 新增 / 维护"], ["tasks", "维系管理", "任务与记录"]] },
        { name: "项目管理", items: [["projects", "项目管理", "查看项目列表与详情"], ["packages", "采购包管理", "查看与维护"], ["platform-companies", "平台公司管理", "查看与维护"]] },
        { name: "培训老师", items: [["teachers", "培训老师管理", "老师档案与排期"]] },
        { name: "销售管理", items: [["opportunities", "商机列表", "查看与推进商机"], ["sales-supports", "方案支撑", "处理本人方案支撑请求"], ["sales-targets", "销售指标", "查看与分配成交金额目标"]] },
        { name: "组织与配置", items: [["employees", "组织与员工", "组织、员工与异动"], ["regions", "区域中心与地市配置", "区域与地市责任"], ["city-management", "地市管理", "PM 本人地市责任"], ["settings", "客户基础配置", "配置项维护"], ["imports", "数据导入", "上传、确认与结果"]] },
      ];
      const operationPermissionCatalog = [
        ["teachers.schedule.read", "teacher-schedule", "只读查看内部老师排期"],
        ["teachers.view", "teachers", "查看老师资料与排期"],
        ["teachers.manage", "teachers", "维护负责范围内老师档案"],
        ["teachers.unavailable", "teachers", "维护有权人工不可用日期"],
        ["teachers.status", "teachers", "停用与恢复老师"],
        ["dashboard.view", "dashboard", "查看经营工作台"],
        ["customers.view", "customers", "查看客户与关键人"],
        ["customers.create_group", "settings", "新增集团公司（仅 F005）"],
        ["customers.create_unit", "settings", "新增客户单位（仅 F005）"],
        ["customers.create_contact", "customers", "新增关键人"],
        ["customers.edit_contact", "customers", "编辑关键人身份"],
        ["customers.transfer_contact", "customers", "发起关键人调岗"],
        ["tasks.view", "tasks", "查看任务与记录"],
        ["tasks.publish_campaign", "tasks", "发布或编辑专项"],
        ["tasks.create_record", "tasks", "新增本人维系记录"],
        ["tasks.complete", "tasks", "完成本人执行任务"],
        ["tasks.adjust", "tasks", "发起本人任务异常申请"],
        ["employees.view", "employees", "查看组织与员工目录"],
        ["employees.view_changes", "employees", "查看人员/组织变动记录"],
        ["employees.create_department", "employees", "新增部门"],
        ["employees.set_supervisor", "employees", "设置部门主管"],
        ["employees.create_employee", "employees", "新增员工与账号"],
        ["employees.edit_employee", "employees", "编辑员工档案"],
        ["employees.change_employee", "employees", "维护员工部门与系统角色"],
        ["employees.suspend_employee", "employees", "直接停用员工"],
        ["employees.restore_employee", "employees", "直接恢复员工"],
        ["employees.reset_password", "employees", "重置他人密码（仅 admin）"],
        ["regions.view", "regions", "查看区域配置"],
        ["regions.edit", "regions", "编辑区域业务映射"],
        ["regions.batch_assign", "regions", "批量分配地市"],
        ["regions.handover", "city-management", "发起负责人交接"],
        ["settings.view", "settings", "查看基础配置"],
        ["settings.edit", "settings", "维护基础配置"],
        ["imports.view", "imports", "查看导入批次"],
        ["imports.upload", "imports", "上传并预校验"],
        ["imports.confirm", "imports", "确认写入"],
        ["imports.download", "imports", "下载模板与报告"],
        ["projects.view", "projects", "查看项目列表与详情"],
        ["projects.create", "projects", "创建项目"],
        ["projects.edit", "projects", "按项目阶段编辑项目"],
        ["projects.payment-record", "projects", "登记项目回款"],
        ["projects.finance-view", "projects", "查看项目收支与毛利润"],
        ["projects.finance-record", "projects", "确认项目课酬与登记实际支出"],
        ["projects.delete", "projects", "删除项目（仅 admin）"],
        ["packages.view", "packages", "查看采购包"],
        ["packages.manage", "packages", "维护采购包（新增/编辑/停用/恢复）"],
        ["platform-companies.view", "platform-companies", "查看平台公司"],
        ["platform-companies.manage", "platform-companies", "维护平台公司（新增/编辑/停用/恢复）"],
        ["sales.view", "dashboard", "查看销售统计"],
        ["opportunities.view", "opportunities", "查看商机列表与详情"],
        ["opportunities.create", "opportunities", "创建商机"],
        ["opportunities.progress", "opportunities", "推进本人负责商机并新增跟进"],
        ["opportunities.delete", "opportunities", "删除商机（仅 admin）"],
        ["opportunities.assign", "sales-supports", "分配、退回与改派方案支撑"],
        ["opportunities.support", "sales-supports", "处理本人方案支撑请求"],
        ["sales-targets.manage", "sales-targets", "维护有权层级成交金额目标"],
      ];
      const FINANCE_OPERATIONS = ["dashboard.view", "projects.view", "projects.payment-record", "projects.finance-view", "projects.finance-record"];
      const FINANCE_ATTACHMENTS = ["attachment_view", "attachment_download"];
      const roleOperationPermissions = {
        财务: [...FINANCE_OPERATIONS],
        老师: ["teachers.view", "teachers.unavailable"],
        教学管理人员: ["teachers.view", "teachers.manage", "teachers.unavailable", "teachers.status"],
        总裁: [
          "dashboard.view", "customers.view",
          "tasks.view", "tasks.publish_campaign", "tasks.create_record",
          "employees.view", "employees.view_changes", "regions.view", "settings.view", "projects.view",
          "packages.view", "platform-companies.view", "teachers.view", "teachers.manage", "teachers.unavailable", "teachers.status",
          "sales.view", "opportunities.view", "opportunities.create", "sales-targets.manage",
        ],
        市场副总: [
          "projects.create", "projects.edit",
          "dashboard.view", "customers.view", "customers.create_contact", "customers.edit_contact",
          "customers.transfer_contact", "tasks.view", "tasks.publish_campaign", "tasks.create_record", "tasks.complete", "tasks.adjust",
          "employees.view", "employees.view_changes", "regions.view", "regions.edit", "regions.batch_assign", "settings.view", "projects.view",
          "imports.view", "imports.upload", "imports.confirm", "imports.download",
          "packages.view", "platform-companies.view", "teachers.view", "teachers.manage", "teachers.unavailable", "teachers.status",
          "sales.view", "opportunities.view", "opportunities.create", "opportunities.progress", "sales-targets.manage",
        ],
        区域总监: [
          "dashboard.view", "customers.view", "customers.create_contact", "customers.edit_contact",
          "customers.transfer_contact", "tasks.view", "tasks.create_record", "tasks.complete", "tasks.adjust",
          "employees.view", "employees.view_changes", "regions.view", "regions.batch_assign",
          "imports.view", "imports.upload", "imports.confirm", "imports.download",
          "projects.view", "projects.create", "projects.edit", "packages.view", "platform-companies.view",
          "sales.view", "opportunities.view", "opportunities.create", "opportunities.progress", "sales-targets.manage",
        ],
        PM: [
          "dashboard.view", "customers.view", "customers.create_contact",
          "customers.edit_contact", "customers.transfer_contact",
          "tasks.view", "tasks.create_record", "tasks.complete", "tasks.adjust",
          "employees.view", "employees.view_changes", "regions.handover",
          "imports.view", "imports.upload", "imports.confirm", "imports.download",
          "projects.view", "projects.create", "projects.edit", "packages.view", "platform-companies.view",
          "sales.view", "opportunities.view", "opportunities.create",
          "opportunities.progress",
        ],
        "HR/人事": [
          "employees.view", "employees.view_changes", "employees.create_department",
          "employees.set_supervisor", "employees.create_employee", "employees.edit_employee",
          "employees.change_employee", "employees.suspend_employee", "employees.restore_employee",
        ],
        生态合作员: ["dashboard.view", "projects.view", "projects.create", "projects.edit", "opportunities.view", "opportunities.create", "opportunities.progress"],
        商机支撑: ["opportunities.support"],
        商机支撑主管: ["opportunities.assign"],
        系统管理员: operationPermissionCatalog.filter((item) => item[0] !== "regions.handover").map((item) => item[0]),
      };
      const fieldPermissionCatalog = [
        ["teacher_contact_view", "老师有权联系方式明文查看", "view"],
        ["teacher_standard_fee_view", "内部老师对外标准课酬查看", "view"],
        ["teacher_fee_view", "老师有权课酬查看", "view"],
        ["customer_base_view", "客户基础字段查看", "view"],
        ["customer_base_edit", "客户基础字段编辑", "edit", "customer_base_view"],
        ["contact_sensitive_view", "关键人敏感字段明文查看", "view"],
        ["contact_sensitive_edit", "关键人敏感字段编辑", "edit", "contact_sensitive_view"],
        ["record_view", "维系记录正文查看", "view"],
        ["record_edit", "本人维系记录编辑", "edit", "record_view"],
        ["employee_sensitive_view", "员工手机号明文查看", "view"],
        ["employee_sensitive_edit", "员工敏感字段编辑", "edit", "employee_sensitive_view"],
      ];
      const roleFieldPermissions = {
        财务: [],
        老师: ["teacher_contact_view"],
        教学管理人员: ["teacher_contact_view", "teacher_fee_view"],
        总裁: ["teacher_contact_view", "teacher_fee_view", "customer_base_view", "customer_base_edit", "contact_sensitive_view", "record_view", "record_edit"],
        市场副总: ["teacher_contact_view", "teacher_fee_view", "customer_base_view", "customer_base_edit", "contact_sensitive_view", "record_view", "record_edit"],
        区域总监: ["customer_base_view", "contact_sensitive_view", "record_view", "record_edit"],
        PM: ["customer_base_view", "customer_base_edit", "contact_sensitive_view", "record_view", "record_edit"],
        "HR/人事": ["employee_sensitive_view", "employee_sensitive_edit"],
        生态合作员: [],
        商机支撑: [],
        商机支撑主管: [],
        系统管理员: fieldPermissionCatalog.map((item) => item[0]),
      };
      const attachmentPermissionCatalog = [
        ["teacher_resume_view", "老师有权简历查看 / 预览"],
        ["teacher_resume_download", "老师有权简历下载", "teacher_resume_view"],
        ["teacher_resume_upload", "老师有权简历上传", "teacher_resume_view"],
        ["teacher_resume_delete", "老师有权简历删除", "teacher_resume_view|teacher_resume_upload"],
        ["attachment_view", "附件查看 / 在线预览"],
        ["attachment_download", "附件下载", "attachment_view"],
        ["attachment_upload", "附件上传"],
        ["attachment_delete", "附件删除", "attachment_view|attachment_upload"],
      ];
      const roleAttachmentPermissions = {
        财务: [...FINANCE_ATTACHMENTS],
        老师: [],
        教学管理人员: ["teacher_resume_view", "teacher_resume_download", "teacher_resume_upload", "teacher_resume_delete"],
        总裁: ["teacher_resume_view", "teacher_resume_download", "teacher_resume_upload", "teacher_resume_delete", "attachment_view", "attachment_download", "attachment_upload", "attachment_delete"],
        市场副总: ["teacher_resume_view", "teacher_resume_download", "teacher_resume_upload", "teacher_resume_delete", "attachment_view", "attachment_download", "attachment_upload", "attachment_delete"],
        区域总监: ["attachment_view", "attachment_download", "attachment_upload", "attachment_delete"],
        PM: ["attachment_view", "attachment_download", "attachment_upload", "attachment_delete"],
        "HR/人事": ["attachment_view", "attachment_upload"],
        生态合作员: ["attachment_view", "attachment_download", "attachment_upload", "attachment_delete"],
        商机支撑主管: ["attachment_view", "attachment_download"],
        商机支撑: ["attachment_view", "attachment_download", "attachment_upload"],
        系统管理员: attachmentPermissionCatalog.map((item) => item[0]),
      };
      const permissionRoleCodes = {
        财务: "FINANCE",
        老师: "TEACHER",
        教学管理人员: "TEACHING_MANAGER",
        总裁: "PRESIDENT",
        市场副总: "MARKET_VP",
        区域总监: "REGIONAL_DIRECTOR",
        PM: "PM",
        "HR/人事": "HR",
        生态合作员: "ECOSYSTEM_COORDINATOR",
        商机支撑: "OPPORTUNITY_SUPPORT",
        商机支撑主管: "OPPORTUNITY_SUPPORT_LEAD",
        系统管理员: "ADMIN",
      };
      for (const name of ["PM", "区域总监"]) {
        systemRoleTemplates.find(t => t.name === name).permissions.push("teacher-schedule");
        roleOperationPermissions[name].push("teachers.schedule.read");
      }
      for (const template of systemRoleTemplates) {
        if (["系统管理员","总裁","老师","教学管理人员"].includes(template.name)) template.permissions.push("teacher-work");
        if (template.name === "老师") template.permissions.push("teacher-recommendations");
        if (!["老师", "财务", "HR/人事"].includes(template.name)) template.permissions.push("support-results"); // DEC-250 excludes these roles; other eligible identities retain their original scope.
      }
      const permissionVersions = Object.fromEntries(
        systemRoleTemplates.map((template, position) => {
          const index = template.name === "系统管理员" ? 5 : position;
          const code = permissionRoleCodes[template.name];
          if (template.name === "财务") return [template.name, [{
            id: "PERM-FINANCE-000002", type: "调整", operator: "系统管理员", time: "2026-12-11 09:00", reason: "增加项目财务查看、课酬确认和实际支出登记",
            permissions: [...template.permissions], operations: [...FINANCE_OPERATIONS], fields: [], attachments: [...FINANCE_ATTACHMENTS],
          }, {
            id: "PERM-FINANCE-000001", type: "初始化", operator: "系统管理员", time: "2026-11-10 09:00", reason: "建立财务项目只读权限",
            permissions: [...template.permissions], operations: ["dashboard.view", "projects.view", "projects.payment-record"], fields: [], attachments: [...FINANCE_ATTACHMENTS],
          }]];
          if (["老师", "教学管理人员"].includes(template.name)) return [template.name, [{ id: `PERM-${code}-000001`, type: "初始化", operator: "系统管理员", time: "2026-10-21 09:00", reason: "建立老师管理权限", permissions: [...template.permissions], operations: [...roleOperationPermissions[template.name]], fields: [...roleFieldPermissions[template.name]], attachments: [...roleAttachmentPermissions[template.name]] }]];
          if (template.name === "生态合作员") return [template.name, [
            { id: `PERM-${code}-000002`, type: "调整", operator: "系统管理员", time: "2026-10-19 09:00", reason: "增加本人平台师资合作商机权限", permissions: [...template.permissions], operations: [...roleOperationPermissions[template.name]], fields: [], attachments: [...roleAttachmentPermissions[template.name]] },
            { id: `PERM-${code}-000001`, type: "初始化", operator: "系统管理员", time: "2026-10-10 09:00", reason: "建立生态合作员项目权限", permissions: ["dashboard", "projects"], operations: ["dashboard.view", "projects.view", "projects.create", "projects.edit"], fields: [], attachments: [...roleAttachmentPermissions[template.name]] },
          ]];
          if (template.name === "商机支撑主管") return [template.name,[{id:"PERM-OPPORTUNITY_SUPPORT_LEAD-000001",type:"初始化",operator:"系统管理员",time:"2026-12-23 09:00",reason:"建立方案支撑分配权限",permissions:[...template.permissions],operations:["opportunities.assign"],fields:[],attachments:[...roleAttachmentPermissions[template.name]]}]];
          if (template.name === "商机支撑") return [template.name, [{
            id: `PERM-${code}-000001`, type: "初始化", operator: "系统管理员",
            time: "2026-09-11 09:00", reason: "建立商机支撑角色权限",
            permissions: [...template.permissions], operations: [...roleOperationPermissions[template.name]],
            fields: [], attachments: [...roleAttachmentPermissions[template.name]],
          }]];
          const isAdmin = template.name === "系统管理员";
          const receivesM11ReadonlyConfig = ["总裁", "市场副总"].includes(
            template.name,
          );
          const configPageKeys = ["packages", "platform-companies"];
          const configOperationKeys = [
            "packages.view",
            "packages.manage",
            "platform-companies.view",
            "platform-companies.manage",
          ];
          const projectActionOperationKeys = ["projects.create", "projects.edit"];
          const historicalFields = roleFieldPermissions[template.name].filter(key => !receivesM11ReadonlyConfig || !key.startsWith("teacher_"));
          const historicalAttachments = roleAttachmentPermissions[template.name].filter(key => !receivesM11ReadonlyConfig || !key.startsWith("teacher_"));
          const m11CreatePermissions = template.permissions.filter((key) => !receivesM11ReadonlyConfig || key !== "teachers");
          const m11CreateOperations = roleOperationPermissions[template.name].filter((key) =>
            (!receivesM11ReadonlyConfig || !key.startsWith("teachers.")) &&
            (template.name !== "市场副总" || !projectActionOperationKeys.includes(key)));
          const priorM11Permissions = receivesM11ReadonlyConfig
            ? m11CreatePermissions.filter(
                (permission) => !configPageKeys.includes(permission),
              )
            : [...m11CreatePermissions];
          const priorM11Operations = receivesM11ReadonlyConfig
            ? m11CreateOperations.filter(
                (operation) => !configOperationKeys.includes(operation),
              )
            : [...m11CreateOperations];
          const m11ConfigPermissions = [...priorM11Permissions];
          const m11ConfigOperations = priorM11Operations.filter(
            (operation) => !projectActionOperationKeys.includes(operation),
          );
          const m11ProjectPermissions = m11CreatePermissions.filter(
            (permission) => !configPageKeys.includes(permission),
          );
          const m11ProjectOperations = m11CreateOperations.filter(
            (operation) =>
              ![...configOperationKeys, ...projectActionOperationKeys].includes(
                operation,
              ),
          );
          const baselinePermissions = m11CreatePermissions.filter(
            (permission) => !["projects", ...configPageKeys].includes(permission),
          );
          const baselineOperations = m11CreateOperations.filter(
            (operation) =>
              !["projects.view", ...configOperationKeys, ...projectActionOperationKeys].includes(
                operation,
              ),
          );
          const legacyPermissions = isAdmin
            ? [...baselinePermissions]
            : baselinePermissions.filter((permission) => permission !== "imports");
          return [
            template.name,
            [
              ...(receivesM11ReadonlyConfig
                ? [
                    {
                      id: `PERM-${code}-00000${index + 6}`,
                      type: "变更",
                      operator: "系统管理员",
                      time: "2026-09-01 10:00",
                      reason: "开放 M11 采购包与平台公司有效配置只读查看",
                      permissions: m11CreatePermissions,
                      operations: m11CreateOperations,
                      fields: [...historicalFields],
                      attachments: [...historicalAttachments],
                    },
                  ]
                : []),
              {
                id: `PERM-${code}-00000${index + 5}`,
                type: "初始化",
                operator: "系统管理员",
                time: "2026-08-27 11:00",
                reason: "同步 M11 项目创建与开始前编辑权限基线",
                permissions: priorM11Permissions,
                operations: priorM11Operations,
                fields: [...historicalFields],
                attachments: [...historicalAttachments],
              },
              {
                id: `PERM-${code}-00000${index + 4}`,
                type: "初始化",
                operator: "系统管理员",
                time: "2026-08-27 10:00",
                reason: "同步 M11 采购包与平台公司配置权限基线",
                permissions: m11ConfigPermissions,
                operations: m11ConfigOperations,
                fields: [...historicalFields],
                attachments: [...historicalAttachments],
              },
              {
                id: `PERM-${code}-00000${index + 3}`,
                type: "初始化",
                operator: "系统管理员",
                time: "2026-08-27 09:00",
                reason: "同步 M11 项目管理权限基线",
                permissions: m11ProjectPermissions,
                operations: m11ProjectOperations,
                fields: [...historicalFields],
                attachments: [...historicalAttachments],
              },
              {
                id: `PERM-${code}-00000${index + 2}`,
                type: "初始化",
                operator: "系统管理员",
                time: "2026-08-17 09:30",
                reason: "同步 V1.2.0 客户经营权限基线",
                permissions: baselinePermissions,
                operations: baselineOperations,
                fields: [...historicalFields],
                attachments: [...historicalAttachments],
              },
              {
                id: `PERM-${code}-00000${index + 1}`,
                type: "历史版本",
                operator: "系统管理员",
                time: "2026-08-14 16:20",
                reason: "保留版本升级前权限快照",
                permissions: legacyPermissions,
                operations: baselineOperations,
                fields: [...historicalFields],
                attachments: [...historicalAttachments],
              },
            ],
          ];
        }),
      );
      let permissionDraft = null;
      let permissionChangeReason = "";

      // Current capability only: do not insert the new node into older permission snapshots.
      permissionTreeGroups.find(group => group.name === "组织与配置").items.splice(1, 0, ["employee-usage", "员工使用统计", "领导资格内只读查看"]);
      permissionCatalog.push(["employee-usage", "员工使用统计（只读）"]);
      allPermissionCatalog.push(["employee-usage", "员工使用统计（只读）"]);
      systemRoleTemplates.forEach(template => { if (!template.permissions.includes("employee-usage")) template.permissions.push("employee-usage"); });
