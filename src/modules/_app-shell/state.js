      const navGroups = [
        {
          title: "经营概览",
          items: [{ id: "dashboard", icon: "▦", label: "工作台" }],
        },
        {
          title: "客户经营",
          items: [
            { id: "operations", icon: "◉", label: "客户经营" },
            { id: "tasks", icon: "✓", label: "维系管理" },
          ],
        },
        {
          title: "项目管理",
          items: [
            { id: "projects", icon: "▤", label: "项目列表" },
            { id: "project-payments", icon: "¥", label: "项目财务" },
            { id: "frameworks", icon: "▥", label: "框架管理" },
            { id: "packages", icon: "▥", label: "采购包管理" },
            { id: "platform-companies", icon: "▧", label: "平台公司管理" },
          ],
        },
        {
          title: "培训老师",
          items: [{ id: "teacher-prices", icon: "¥", label: "老师管理" }, { id: "teachers", icon: "♧", label: "老师管理" }, { id: "teacher-schedule", icon: "▦", label: "老师排期" }, { id: "teacher-work", icon: "▤", label: "授课复盘" }, { id: "teacher-recommendations", icon: "◎", label: "我的推荐" }],
        },
        {
          title: "销售管理",
          items: [
            { id: "opportunities", icon: "◎", label: "商机列表" },
            { id: "sales-supports", icon: "◇", label: "方案支撑" },
            { id: "sales-targets", icon: "▥", label: "销售指标" },
          ],
        },
        {
          title: "审批中心",
          items: [{ id: "approvals", icon: "▣", label: "审批中心" }],
        },
        {
          title: "系统管理",
          items: [
            { id: "employees", icon: "♧", label: "组织与员工" },
            { id: "employee-usage", icon: "▥", label: "员工使用统计" },
            { id: "permissions", icon: "⌘", label: "权限授权" },
            { id: "regions", icon: "⌖", label: "区域中心与地市配置" },
            { id: "city-management", icon: "⌖", label: "地市管理" },
            { id: "settings", icon: "⚙", label: "客户基础配置" },
            { id: "imports", icon: "⇧", label: "数据导入" },
          ],
        },
      ];

      let currentUser = null;
      let currentPage = "dashboard";
      let adminDashboardView = "system";
      let selectedOperationCustomerId = null;
      let selectedOperationContactId = null;
      let lastRenderedPage = "";
      let taskView = "summary";
      let approvalView = "pending";
      let employeeView = "directory";
      let employeeBindingStatusFilter = "";
      let employeeBindingKeyword = "";
      let dashboardTaskFilter = null;
      let dashboardEmployeeStatusFilter = "在职";
      let dashboardComparisonPeriod = "month";
      let regionAssignmentView = "city";
      let selectedCustomerGroup = "";
      let customerTreeDimension = "group";
      let selectedOperationRegion = "";
      let selectedOperationProvince = "";
      let selectedOperationRegionGroup = "";
      let selectedCustomerId = null;
      let selectedRegionId = 701;
      let selectedOrganizationDepartmentId = null;
      let settingsSection = "maintenance";
      let selectedCustomerOrgNode = "";
      let selectedCustomerOrgInternalNode = "";
      let customerOrgCompanyTab = "organization";
      const customerOrgNavFilters = {
        industryName: "",
        groupNumber: "",
        groupName: "",
        companyName: "",
        industryCode: "",
        creditCode: "",
        industry: "",
        group: "",
        levels: new Set(),
        statuses: new Set(),
      };
      const customerOrgInternalFilters = {
        departmentName: "",
        departmentCode: "",
        positionName: "",
        positionCode: "",
        statuses: new Set(),
      };
      let selectedProjectId = null;
      let projectDetailTab = "basic";
      let selectedOpportunityId = null;
      let opportunityDetailTab = "overview";
      let opportunityDetailContext = "sales";
      let selectedOpportunitySupportId = null;
      let salesPeriodDraft = "2026-11";
      let salesPeriodApplied = "2026-11";
      let salesTargetMonth = "2026-11";
      let salesTrendMode = "count";
      let appliedOpportunityFilters = {
        code: "",
        name: "",
        type: "",
        source: "",
        stage: "",
        customer: "",
        region: "",
        owner: "",
        priority: "",
        expectedFrom: "",
        expectedTo: "",
        createdFrom: "",
        createdTo: "",
        overdue: "",
      };
      let appliedSupportFilters = { name: "", customer: "", status: "", deadlineFrom: "", deadlineTo: "", requestCode: "", opportunityCode: "", employee: "" };
      let supportRemainingTimer = null;
      const expandedCustomerOrgNodes = new Set([
        "industry:通信",
        "industry:能源",
        "industry:制造",
      ]);
      const customerOrgLoadLimits = new Map();
      let taskDataUpdatedAt = formatTaskUpdateTime(new Date());
      const executionTableStates = {};

      let teacherListState = { actor: null, filters: null };
      let teacherScheduleState = { actor: null, month: "", view: "calendar", selected: null };
