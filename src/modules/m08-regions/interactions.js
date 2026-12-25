      const cityResponsibilityChanges = [];

      function regionCityRows(region) {
        const provinces = region?.type === "industry" ? Object.keys(administrativeDivisions) : regionProvinceList(region);
        return provinces.flatMap(province => Object.keys(administrativeDivisions[province] || {}).map(city => {
          const owner = cityDefaultOwner(province, city, region);
          const cityCustomers = centerCustomers(region).filter(customer => customer.level !== "省公司" && customerBusinessProvince(customer) === province && customerBusinessCity(customer) === city);
          const names = new Set(cityCustomers.map(customer => customer.name));
          return { id: owner?.id || "", province, city, pm: owner?.pm || "", effective: owner?.effective || "", customers: cityCustomers.length, contacts: contacts.filter(person => contactIsActive(person) && names.has(person.company)).length };
        }));
      }

      function cityResponsibilityOpportunities(owners) {
        return opportunities.filter((opportunity) => {
          if (isOpportunityDeleted(opportunity) || opportunity.stage === "落选" || isEcosystemOpportunity(opportunity)) return false;
          const customer = salesOpportunityCustomer(opportunity);
          return customer && customer.level !== "省公司" && owners.some(
            (owner) => customerUsesCityOwner(customer, owner),
          );
        });
      }

      const cityIdsForHandover = (handover) =>
        (handover?.targetCityIds?.length
          ? handover.targetCityIds
          : handover?.targetCityId
            ? [handover.targetCityId]
            : []
        ).map(Number);

      const pendingCityHandover = (cityId) =>
        [...cityResponsibilityChanges, ...approvals].find(
          (handover) =>
            (handover.type === "地市交接" || handover.templateKey === "city-handover") &&
            ["pending", "paused_invalid_handler", "approved_pending_effective", "pending_effective", "processing_failed"].includes(
              handover.status,
            ) &&
            cityIdsForHandover(handover).includes(Number(cityId)),
        );

      function cityHandoverProgress(handover) {
        return ({ pending: "审批中", paused_invalid_handler: "处理人失效",
          approved_pending_effective: "已通过待生效", pending_effective: "待生效",
          processing_failed: "业务处理失败" })[handover?.status] || "";
      }

      function responsibilityHandoverItems(companies) {
        const ids = new Set(companies.map(customer => String(customer.id)));
        const names = new Set(companies.map(customer => customer.name));
        const openTasks = tasks.filter(task => names.has(task.company) && !["done", "cancelled", "expired"].includes(task.status));
        return {
          customers: companies,
          people: contacts.filter(person => contactIsActive(person) && names.has(person.company)),
          tasks: openTasks.filter(task => task.type !== "关键人覆盖 KPI"),
          coverageKpis: openTasks.filter(task => task.type === "关键人覆盖 KPI"),
          projects: projects.filter(project => !isProjectDeleted(project) && !isEcosystemProject(project) && ids.has(String(project.customerId)) && PROJECT_RESPONSIBILITY_TRANSFER_STAGES.has(project.stage)),
          opportunities: opportunities.filter(opportunity => !isOpportunityDeleted(opportunity) && !isEcosystemOpportunity(opportunity) && opportunity.stage !== "落选" && ids.has(String(salesOpportunityCustomer(opportunity)?.id))),
        };
      }
      function cityHandoverItems(cityIds) {
        const owners = cityOwners.filter(owner => cityIds.map(Number).includes(Number(owner.id)));
        return responsibilityHandoverItems(customers.filter(customer => owners.some(owner => customerUsesCityOwner(customer, owner))));
      }
      function cityHandoverImpact(cityIds) {
        return Object.fromEntries(Object.entries(cityHandoverItems(cityIds)).map(([key, list]) => [key, list.length]));
      }
      function renderResponsibilityHandoverItems(items, summaryOnly = false) {
        const sections = [
          ["customers", "客户公司", item => [item.name, item.level, customerOwnerName(item)]],
          ["people", "关键人", item => [item.name, item.company]],
          ["tasks", "未完成任务", item => [item.title || item.name || item.type, item.company, taskStatusName(item.status, item)]],
          ["coverageKpis", "覆盖 KPI 待办", item => [item.title || item.name || item.type, item.company, taskStatusName(item.status, item)]],
          ["projects", "普通项目（全部六阶段）", item => [item.name || item.title || item.id, item.stage, `负责人：${projectCurrentOwner(item) || "未分配"}`]],
          ["opportunities", "未落选普通商机", item => [item.name || item.title || item.id, item.stage, item.owner]],
        ];
        if (summaryOnly)
          return `<div class="region-handover-items">${sections.map(([key, label]) => `<section class="region-handover-section"><h3>${label}<strong>${items[key].length}</strong></h3></section>`).join("")}</div>`;
        return `<div class="region-handover-items">${sections.map(([key, label, describe]) => `<section class="region-handover-section"><h3>${label}<strong>${items[key].length}</strong></h3><div class="region-handover-list" tabindex="0" role="region" aria-label="${label}明细">${items[key].map(item => `<div class="region-handover-row">${describe(item).filter(Boolean).map(text => `<span>${escapeHtml(text)}</span>`).join("")}</div>`).join("") || '<div class="empty">无交接事项</div>'}</div></section>`).join("")}</div>`;
      }

      function pushCityTransferNotice(handover, owners) {
        const cityNames = owners.map((owner) => owner.city).join("、");
        notificationMessages.unshift({
          id: Date.now(),
          roles: ["pm", "director", "vp"],
          users: [handover.originalPm, handover.targetPm, handover.regionDirector, "王静"].filter(
            Boolean,
          ),
          category: "地市责任",
          title: `${cityNames}责任已交接给${handover.targetPm}`,
          content: `原负责人${handover.originalPm}；${handover.effectiveAt}生效；迁移待办 ${
            (handover.impactSnapshot?.tasks || 0) +
            (handover.impactSnapshot?.coverageKpis || 0)
          } 条。`,
          date: handover.effectiveAt,
          read: false,
        });
      }

      function captureResponsibilityMutationState(lists) {
        const listSnapshots = lists.map((list) => [list, [...list]]);
        const objectSnapshots = [...new Set(lists.flat())]
          .filter(Boolean)
          .map((item) => [item, JSON.parse(JSON.stringify(item))]);
        return { listSnapshots, objectSnapshots };
      }

      function restoreResponsibilityMutationState(state) {
        state.objectSnapshots.forEach(([item, snapshot]) => {
          Object.keys(item).forEach((key) => delete item[key]);
          Object.assign(item, snapshot);
        });
        state.listSnapshots.forEach(([list, snapshot]) => {
          list.splice(0, list.length, ...snapshot);
        });
      }

      function applyCityResponsibilityTransfer(handover) {
        const cityIds = cityIdsForHandover(handover);
        const owners = cityOwners.filter((owner) => cityIds.includes(Number(owner.id)));
        const region = handover.sourceRegionId
          ? regionsData.find((item) => Number(item.id) === Number(handover.sourceRegionId))
          : regionForName(handover.region);
        const targetRegion = handover.targetRegionId
          ? regionsData.find((item) => Number(item.id) === Number(handover.targetRegionId))
          : region;
        const targetValid = targetRegion && targetRegion.status !== "停用" && regionPmEmployees(targetRegion).some(
          (employee) => employee.name === handover.targetPm && employee.accountStatus !== "停用",
        );
        if (
          !region ||
          !owners.length ||
          owners.length !== cityIds.length ||
          !targetValid ||
          owners.some((owner) => owner.pm !== handover.originalPm)
        ) {
          handover.status = "processing_failed";
          handover.businessError =
            "地市当前负责人、目标 PM 任职或区域映射已变化，原责任保持不变";
          return false;
        }
        const projectPlan = prepareProjectResponsibilityTransfer({
          kind: "city_pm",
          region,
          owners,
          fromOwner: handover.originalPm,
          toOwner: handover.targetPm,
        });
        if (!projectPlan.ok) {
          handover.status = "processing_failed";
          handover.businessError = projectPlan.error;
          return false;
        }
        const allocationBefore=allocationSnapshot();
        const affectedOpportunities = cityResponsibilityOpportunities(owners);
        const mutationState = captureResponsibilityMutationState([
          cityOwners,
          customers,
          contacts,
          tasks,
          projects,
          opportunities,
          employees,
          accounts,
          ...salesTargetMutationLists(),
        ]);
        const effectiveAt = salesSupportNow();
        try {
          const originalEmployee=employees.find(person=>person.name===handover.originalPm);
          const receiver=employees.find(person=>person.name===handover.targetPm);
          const targetPlan=originalEmployee && !salesRetainsRegionResponsibility(originalEmployee,region,owners) ? prepareSalesTargetHandoff(originalEmployee,regionScopeName(region),receiver) : null;
          if(targetPlan && !targetPlan.ok)throw new Error(targetPlan.error);
          const projectResult = applyProjectResponsibilityTransfer(projectPlan, {
            effectiveAt,
            operator: handover.operator || currentUser.name,
            referenceId: handover.code,
            referenceType: handover.type,
            reason: handover.reason,
          });
          if (!projectResult.ok) throw new Error(projectResult.error);
          owners.forEach((owner) => {
            const companyNames = new Set(
              customers
                .filter(
                  (company) =>
                    !company.archived &&
                    customerUsesCityOwner(company, owner),
                )
                .map((company) => company.name),
            );
            owner.pm = handover.targetPm;
            if (owner.regionId || region.id !== targetRegion.id) owner.regionId = targetRegion.id;
            owner.effective = handover.plannedEffectiveDate || DEMO_TODAY;
            customers
              .filter((company) => companyNames.has(company.name))
              .forEach((company) => {
                company.pm = handover.targetPm;
                if (company.level !== "省公司") company.owner = handover.targetPm;
                if (targetRegion !== region) company.region = regionScopeName(targetRegion);
              });
            contacts
              .filter((person) => companyNames.has(person.company))
              .forEach((person) => (person.pm = handover.targetPm));
            tasks
              .filter(
                (task) =>
                  companyNames.has(task.company) &&
                  task.pm === handover.originalPm &&
                  !["done", "cancelled", "expired"].includes(task.status),
              )
              .forEach((task) => (task.pm = handover.targetPm));
          });
          affectedOpportunities.forEach((opportunity) => {
            const previousOwner = opportunity.owner;
            if (previousOwner === handover.targetPm) return;
            salesCapturePerformance(opportunity);
            opportunity.owner = handover.targetPm;
            opportunity.updatedAt = effectiveAt;
            opportunity.reassignments ||= [];
            opportunity.reassignments.push({
              before: previousOwner,
              after: handover.targetPm,
              reason: `PM 地市责任交接：${handover.reason}`,
              operator: handover.operator || currentUser.name,
              time: effectiveAt,
              sourceResponsibilityChangeCode: handover.code,
            });
          });
          normalizeCustomerResponsibilities();
          syncPmEmployeeScopes();
          handover.migratedProjectIds = projectResult.projectIds;
          if(targetPlan)applySalesTargetHandoff(targetPlan,`PM地市责任交接：${handover.reason}`,effectiveAt,handover.operator || currentUser.name);
          if(handover.source!=="province_transfer") {
            handover.allocation={kind:handover.type==="地市直接调整"?"地市分配":"地市责任交接",rows:allocationRows(allocationBefore)};
          }
        } catch (error) {
          restoreResponsibilityMutationState(mutationState);
          handover.status = "processing_failed";
          handover.businessError = error?.message || "地区责任、项目、商机或目标迁移失败，全部业务对象保持原值";
          return false;
        }
        handover.status = "effective";
        handover.effectiveAt = effectiveAt;
        handover.updatedAt = handover.effectiveAt;
        handover.businessError = "";
        try {
          pushCityTransferNotice(handover, owners);
          handover.notificationStatus = "sent";
        } catch (error) {
          handover.notificationStatus = "retry_pending";
          handover.notificationError = "责任已生效，交接消息待重试";
        }
        return true;
      }

      function applyProvinceResponsibilityTransfer(sourceRegion, targetRegion, province, cityTransfers, reason) {
        if (
          !sourceRegion ||
          !targetRegion ||
          sourceRegion.id === targetRegion.id ||
          sourceRegion.status === "停用" ||
          targetRegion.status === "停用" ||
          !regionProvinceList(sourceRegion).includes(province) ||
          regionProvinceList(targetRegion).includes(province)
        ) {
          return { ok: false, error: `${province} 的区域归属已变化，请刷新后重试` };
        }
        const owners = cityOwners.filter(owner => owner.province === province && owner.pm && centerForCityOwner(owner)?.id === sourceRegion.id);
        if (!owners.length) return { ok: true, handovers: [] };
        const assignments = (cityTransfers || []).map((transfer) => ({ cityId: Number(transfer.cityId), targetPm: transfer.targetPm }));
        const assignmentIds = assignments.map((assignment) => assignment.cityId);
        if (assignmentIds.length !== owners.length || new Set(assignmentIds).size !== owners.length || owners.some((owner) => !assignmentIds.includes(Number(owner.id))) || assignments.some((assignment) => !assignment.targetPm)) {
          return { ok: false, error: `${province} 的地市交接信息不完整，请重新选择` };
        }
        const groups = [...new Set(assignments.map((assignment) => {
          const owner = owners.find((item) => Number(item.id) === assignment.cityId);
          return `${owner.pm}::${assignment.targetPm}`;
        }))].map((groupKey) => {
          const [originalPm, targetPm] = groupKey.split("::");
          return {
            originalPm,
            targetPm,
            owners: assignments.filter((assignment) => {
              const owner = owners.find((item) => Number(item.id) === assignment.cityId);
              return owner?.pm === originalPm && assignment.targetPm === targetPm;
            }).map((assignment) => owners.find((item) => Number(item.id) === assignment.cityId)),
          };
        });
        const mutationState = captureResponsibilityMutationState([
          cityResponsibilityChanges,
          notificationMessages,
          cityOwners,
          customers,
          contacts,
          tasks,
          projects,
          opportunities,
          employees,
          accounts,
          ...salesTargetMutationLists(),
        ]);
        const handovers = [];
        try {
          groups.forEach((group) => {
            const handover = {
              id: Date.now() + handovers.length,
              code: nextBusinessCode("RC"),
              source: "province_transfer",
              type: "省份迁移地市交接",
              title: `${province}地市由${group.originalPm}转交${group.targetPm}`,
              operator: currentUser.name,
              region: regionScopeName(sourceRegion),
              regionDirector: sourceRegion.director,
              sourceRegionId: sourceRegion.id,
              targetRegionId: targetRegion.id,
              status: "effective",
              createdAt: recordCreatedAt(),
              updatedAt: recordCreatedAt(),
              reason,
              originalPm: group.originalPm,
              targetPm: group.targetPm,
              targetCityIds: group.owners.map((owner) => owner.id),
              targetCitySnapshots: group.owners.map((owner) => ({ id: owner.id, province: owner.province, city: owner.city, originalPm: owner.pm })),
              plannedEffectiveDate: DEMO_TODAY,
              impactSnapshot: cityHandoverImpact(group.owners.map((owner) => owner.id)),
            };
            if (!applyCityResponsibilityTransfer(handover)) throw new Error(handover.businessError || "地市责任迁移失败");
            cityResponsibilityChanges.unshift(handover);
            handovers.push(handover);
          });
        } catch (error) {
          restoreResponsibilityMutationState(mutationState);
          return { ok: false, error: error?.message || "省份地市交接失败，原责任保持不变" };
        }
        return { ok: true, handovers };
      }

      function createDirectCityAssignment(region, cities, pm, remark) {
        const previous=cityResponsibilityChanges[0];
        const assigned = assignCitiesToPm(region, cities, pm, DEMO_TODAY);
        if (!assigned) return toast("所选地市已被分配，请刷新后重试");
        const change=cityResponsibilityChanges[0];
        if(change?.type==="地市分配" && change!==previous) {
          Object.assign(change,{source:"manual",targetPm:pm,originalPm:"未分配",
            reason:remark||"首次分配地市",title:cities.join("、")+"分配给"+pm,
            targetCityIds:cityOwners.filter(o=>o.pm===pm&&cities.includes(o.city)&&centerForCityOwner(o)?.id===region.id).map(o=>o.id)});
        }
        closeAllOverlays();
        renderPage();
        toast(
          `已为${pm}分配 ${assigned} 个地市`,
        );
      }

      function openDirectAdjust(cityId) {
        if (!hasOperationPermission("regions.batch_assign"))
          return toast("当前角色无权调整地市负责人");
        const c = cityOwners.find((x) => x.id === cityId);
        if (!c || !c.pm) return toast("该地市当前没有负责人，请使用分配");
        const region = centerForCityOwner(c);
        if (!canEditCityResponsibilityRules(region)) return toast("当前账号无权调整该中心负责人");
        const invalidPriorResponsibility = Boolean(
          c.effective &&
            !regionPmEmployees(region).some((employee) => employee.name === c.pm),
        );
        const pending = pendingCityHandover(c.id);
        if (pending) return toast("该地市存在未结束交接，请先处理");
        const pms = regionPmEmployees(region).filter((item) => item.name !== c.pm);
        if (!pms.length) return toast("该区域中心没有其他在职 PM 可接任");
        openModal(
          `<div class="modal-head"><div class="modal-title">直接调整地市负责人</div><button class="icon-btn close" data-close>×</button></div><form id="directAdjustForm"><div class="modal-body"><div class="role-note">${c.province} · <strong>${c.city}</strong> · ${invalidPriorResponsibility ? `原负责人 ${c.pm} 的责任已失效，负责起始时间：${c.effective}。` : `当前负责人 ${c.pm}。`}确认后立即生效，并通知原任和新任 PM。</div><div class="form-group full"><label class="form-label">交接事项</label>${renderResponsibilityHandoverItems(cityHandoverItems([c.id]))}</div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>目标 PM</label><select class="input" id="daPm" required>${pms.map((item) => `<option value="${item.name}">${item.name} · ${item.code}</option>`).join("")}</select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>调整原因</label><textarea class="input" id="daReason" minlength="5" maxlength="500" required placeholder="说明直接调整原因"></textarea></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">确认调整</button></div></form>`,
        );
        $("#directAdjustForm").onsubmit = (event) => {
          event.preventDefault();
          const targetPm = $("#daPm").value;
          const reason = $("#daReason").value.trim();
          if (reason.length < 5 || reason.length > 500)
            return toast("调整原因须为 5-500 字");
          const previousPm = c.pm;
          const change = {
            id: Date.now(),
            code: nextBusinessCode("RC"),
            source: "manual",
            type: "地市直接调整",
            title: `${c.city}负责人由${previousPm}调整为${targetPm}`,
            operator: currentUser.name,
            region: regionScopeName(region),
            status: "effective",
            createdAt: recordCreatedAt(),
            updatedAt: recordCreatedAt(),
            reason: reason,
            targetPm,
            targetCityIds: [c.id],
            originalPm: previousPm,
            ...(invalidPriorResponsibility
              ? {
                  targetCitySnapshots: [
                    {
                      id: c.id,
                      province: c.province,
                      city: c.city,
                      originalPm: previousPm,
                      effective: c.effective,
                    },
                  ],
                }
              : {}),
            plannedEffectiveDate: DEMO_TODAY,
            impactSnapshot: cityHandoverImpact([c.id]),
          };
          const applied = applyCityResponsibilityTransfer(change);
          cityResponsibilityChanges.unshift(change);
          closeAllOverlays();
          renderPage();
          toast(
            applied
              ? `${c.city}负责人已调整为${targetPm}`
              : "直接调整业务迁移失败，原负责人和项目责任保持不变",
          );
        };
      }

      function assignCitiesToPm(region, cities, pm, effective = DEMO_TODAY) {
        if (!canEditCityResponsibilityRules(region) || !regionPmEmployees(region).some(employee => employee.name === pm && employee.accountStatus !== "停用")) return false;
        const rows = regionCityRows(region);
        const selected = cities.map(city => rows.find(row => row.city === city));
        if (!cities.length || cities.length > 50 || selected.some(row => !row || row.pm || row.effective)) return false;
        const result = applyCenterResponsibilityMutation(region, () => selected.forEach(row => {
          let owner = cityDefaultOwner(row.province, row.city, region);
          if (!owner) { owner = { id: Date.now() + cityOwners.length, regionId: region.id, province: row.province, city: row.city }; cityOwners.push(owner); }
          Object.assign(owner, { pm, effective });
        }), "地市分配");
        return result.ok ? selected.length : false;
      }

      function syncPmEmployeeScopes() {
        employees
          .filter((employee) => employeeHasRole(employee, "PM"))
          .forEach((employee) => syncEmployeeAccount(employee));
      }

      function openCityForm(pmName = "", preferredCity = "") {
        if (regionsData.find(region => region.id === selectedRegionId)?.type === "industry") return openCenterCityAssignment();
        if (!hasOperationPermission("regions.batch_assign"))
          return toast("当前角色无权分配地市负责人");
        const region =
          regionsData.find((x) => x.id === selectedRegionId) || regionsData[0];
        const pms = regionPmEmployees(region);
        const validPmNames = new Set(pms.map((employee) => employee.name));
        const available = regionCityRows(region).filter(
          (city) => !(city.pm && validPmNames.has(city.pm)) && !city.effective,
        );
        if (!pms.length) return toast("该区域中心暂无在职 PM，请先在组织中配置");
        const defaultProvince =
          available.find((item) => item.city === preferredCity)?.province ||
          available[0]?.province ||
          regionProvinceList(region)[0] ||
          "";
        openModal(
          `<div class="modal-head"><div class="modal-title">地市分配</div><button class="icon-btn close" data-close>×</button></div><form id="cityForm"><div class="modal-body"><div class="role-note">区域：${escapeHtml(region.name)}</div><div class="form-grid"><div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>省份 <span class="panel-sub">可多选</span></label><div class="choice-grid" id="cityAssignProvinceGrid">${regionProvinceList(region).map((province) => `<label class="choice-item"><input type="checkbox" data-assign-province value="${province}" ${province === defaultProvince ? "checked" : ""}><span>${province}</span></label>`).join("")}</div></div><div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>未分配城市</label><div class="choice-grid" id="cityChoices"></div><div class="list-sub">最多选择 50 个地市</div></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>目标 PM</label><select class="input" id="cityPm">${pms.map((employee) => `<option ${employee.name === pmName ? "selected" : ""} value="${employee.name}">${employee.name} · ${employee.code}</option>`).join("")}</select></div><div class="form-group full"><label class="form-label">备注</label><textarea class="input" id="cityAssignRemark" maxlength="500" placeholder="选填，最多 500 字"></textarea></div></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit" ${available.length ? "" : "disabled"}>下一步：二次确认</button></div></form>`,
        );
        const renderChoices = () => {
          const provinces = [...document.querySelectorAll("[data-assign-province]:checked")].map((input) => input.value);
          const rows = available.filter((item) => provinces.includes(item.province));
          $("#cityChoices").innerHTML =
            rows
              .map(
                (item) =>
                  `<label class="choice-item"><input class="assignment-check" type="checkbox" name="cityAssignment" value="${item.city}" ${item.city === preferredCity ? "checked" : ""}><span>${item.city}</span></label>`,
              )
              .join("") || '<div class="role-note">所选省份当前没有未分配地市</div>';
        };
        document.querySelectorAll("[data-assign-province]").forEach((input) => (input.onchange = renderChoices));
        renderChoices();
        $("#cityForm").onsubmit = (e) => {
          e.preventDefault();
          const cities = [...document.querySelectorAll("#cityChoices input:checked")].map(
            (input) => input.value,
          );
          if (!cities.length) return toast("请至少选择一个未分配地市");
          if (cities.length > 50) return toast("一次最多分配 50 个地市");
          const selectedPm = $("#cityPm").value;
          const remark = $("#cityAssignRemark").value.trim();
          const selectedProvinces = [...document.querySelectorAll("[data-assign-province]:checked")].map(
            (input) => input.value,
          );
          openModal(
            `<div class="modal-head"><div class="modal-title">确认分配</div><button class="icon-btn close" data-close>×</button></div><div class="modal-body"><div class="role-note danger-note"><strong>请核对后再确认</strong><br>${region.name} · ${selectedProvinces.join("、")}<br>地市：${cities.join("、")}<br>目标 PM：${selectedPm}<br>确认后立即生效。</div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="button" id="confirmCityAssignment">确认分配并生效</button></div>`,
          );
          $("#confirmCityAssignment").onclick = () =>
            createDirectCityAssignment(region, cities, selectedPm, remark);
        };
      }

      function commitCityHandover(payload) {
        const {
          region,
          owners,
          targetPm,
          plannedEffectiveDate,
          reason,
          impactSnapshot,
        } = payload;
        if (!isPmCityManagementUser() || !hasOperationPermission("regions.handover") ||
            !owners.length || owners.length > 50 ||
            owners.some((owner) => owner.pm !== currentUser.name || centerForCityOwner(owner)?.id !== region?.id))
          return toast("只能提交本人在同一中心负责的1-50个地市");
        if (owners.some((owner) => pendingCityHandover(owner.id)))
          return toast("所选地市已有未结束交接，不能重复提交");
        if (!regionPmEmployees(region).some((employee) => employee.name === targetPm && employee.name !== currentUser.name))
          return toast("目标PM已失效，请重新选择");
        if (!plannedEffectiveDate || plannedEffectiveDate < DEMO_TODAY || plannedEffectiveDate > addDays(DEMO_TODAY, 90) || reason.length < 5 || reason.length > 500)
          return toast("请检查计划生效日期和交接原因");
        submitBusinessApproval({
          templateKey: "city-handover",
          title: `${owners.map((owner) => owner.city).join("、")}由${owners[0].pm}转交${targetPm}`,
          formData: {
            cityIds: owners.map((owner) => owner.id).join(","),
            targetPm,
            plannedEffectiveDate,
            reason,
          },
          reason,
          targetObject: `地市责任 · ${owners.map((owner) => owner.city).join("、")}`,
          extra: {
            sourceRegionId: region.id,
            originalPm: owners[0].pm,
            targetPm,
            targetCityIds: owners.map((owner) => owner.id),
            targetCitySnapshots: owners.map((owner) => ({
              id: owner.id,
              province: owner.province,
              city: owner.city,
              originalPm: owner.pm,
            })),
            plannedEffectiveDate,
            impactSnapshot,
            region: regionScopeName(region),
            regionDirector: region.director,
          },
        });
      }

      function openCityHandover(id, draft = null) {
        if (!isPmCityManagementUser())
          return toast("地市交接仅当前负责 PM 本人可发起；区域总监和管理员请使用直接调整");
        const city = cityOwners.find((x) => x.id === id);
        if (city && city.pm !== currentUser.name)
          return toast("地市交接仅当前负责 PM 本人可发起；区域总监和管理员请使用直接调整");
        if (!hasOperationPermission("regions.handover"))
          return toast("当前角色无权发起地市负责人交接");
        const quick = id === null;
        const c = quick ? cityOwners.find(o => o.pm === currentUser.name && !pendingCityHandover(o.id)) : city;
        if (!c) return toast("该地市尚未配置负责人");
        let region = quick ? null : centerForCityOwner(c);
        if (c.pm !== currentUser.name)
          return toast("PM 只能发起本人当前负责地市的交接");
        const existing = pendingCityHandover(c.id);
        if (existing)
          return toast(`该地市已有未结束交接 ${existing.code}，不能重复发起`);
        const pms = (region ? regionPmEmployees(region) : []).filter(
          (employee) => employee.name !== c.pm,
        );
        const sameOwnerCities = cityOwners.filter(
          (owner) =>
            owner.pm === c.pm && (quick ? !pendingCityHandover(owner.id) : centerForCityOwner(owner)?.id === region?.id),
        );
        if (!quick && !pms.length) return toast("该区域暂无其他在职 PM 可接收交接");
        openModal(
          `<div class="modal-head"><div class="modal-title">发起地市责任交接</div><button class="icon-btn close" data-close>×</button></div><form id="cityHandover"><div class="modal-body ap-application"><h3>提交申请</h3><div class="role-note">原 PM：${c.pm}<br>每次可交接 1-50 个同一区域本人负责地市；审批中及计划生效前仍由原 PM 负责。</div><div class="form-grid"><div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>交接地市</label><div class="choice-grid" id="handoverCityChoices">${sameOwnerCities.map((owner) => { const pending = pendingCityHandover(owner.id); return `<label class="choice-item ${pending ? "is-disabled" : ""}"><input class="assignment-check" type="checkbox" value="${owner.id}" ${!quick && owner.id === c.id ? "checked" : ""} ${pending ? "disabled" : ""}><span>${owner.province} · ${owner.city}${pending ? ` · 未结束交接（${pending.code}）` : ""}</span></label>`; }).join("")}</div></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>目标 PM</label><select class="input" id="targetCityPm">${pms.map((employee) => `<option value="${employee.name}">${employee.name} · ${employee.code}</option>`).join("")}</select></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>计划生效日期</label><input class="input" id="cityHandoverDate" type="date" min="${DEMO_TODAY}" max="${addDays(DEMO_TODAY, 90)}" value="${DEMO_TODAY}" required></div><div class="form-group full"><label class="form-label">影响摘要</label><div id="cityHandoverImpact"></div></div><div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>交接原因 <span class="panel-sub">5-500 字</span></label><textarea class="input" id="cityReason" minlength="5" maxlength="500" required placeholder="说明交接原因"></textarea></div></div><div id="handoverRoute"></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">下一步：确认申请</button></div></form>`,
        );
        if (draft) {
          document.querySelectorAll("#handoverCityChoices input").forEach((input) => {
            input.checked = !input.disabled && draft.cityIds.includes(Number(input.value));
          });
          if (pms.some((employee) => employee.name === draft.targetPm)) $("#targetCityPm").value = draft.targetPm;
          $("#cityHandoverDate").value = draft.plannedEffectiveDate;
          $("#cityReason").value = draft.reason;
        }
        const selectedOwnerIds = () =>
          [...document.querySelectorAll("#handoverCityChoices input:checked")].map(
            (input) => Number(input.value),
          );
        const refreshImpact = () => {
          const selected = selectedOwnerIds();
          if (quick) {
            const first = sameOwnerCities.find(o => o.id === selected[0]);
            region = first ? centerForCityOwner(first) : null;
            document.querySelectorAll("#handoverCityChoices input").forEach(input => {
              const owner = sameOwnerCities.find(o => o.id === Number(input.value));
              input.disabled = !!region && centerForCityOwner(owner)?.id !== region.id;
            });
            const target = $("#targetCityPm");
            const previous = target.value || draft?.targetPm;
            const choices = region ? regionPmEmployees(region).filter(e => e.name !== c.pm) : [];
            target.innerHTML = `<option value="">${!region ? "请先选择地市" : choices.length ? "请选择目标 PM" : "该区域暂无其他在职 PM"}</option>` +
              choices.map(e => `<option value="${escapeHtml(e.name)}">${escapeHtml(e.name)} · ${escapeHtml(e.code)}</option>`).join("");
            target.value = choices.some(e => e.name === previous) ? previous : "";
            target.disabled = !choices.length;
            draft = null;
          }
          $("#handoverRoute").innerHTML = approvalPeopleHtml("city-handover","",null,{sourceRegionId:region?.id});
          $("#cityHandoverImpact").innerHTML = renderResponsibilityHandoverItems(cityHandoverItems(selected), true);
        };
        $("#handoverCityChoices").onchange = (changeEvent) => {
          const selected = selectedOwnerIds();
          if (selected.length > 50) {
            if (changeEvent.target) changeEvent.target.checked = false;
            toast("一次最多交接 50 个地市");
          }
          refreshImpact();
        };
        refreshImpact();
        $("#cityHandover").onsubmit = (e) => {
          e.preventDefault();
          const cityIds = selectedOwnerIds();
          const owners = cityOwners.filter((owner) => cityIds.includes(owner.id));
          const targetPm = $("#targetCityPm").value;
          const plannedEffectiveDate = $("#cityHandoverDate").value;
          const reason = $("#cityReason").value.trim();
          if (!cityIds.length || cityIds.length > 50)
            return toast("请选择 1-50 个同一原 PM 的地市");
          if (!region || owners.length !== cityIds.length || owners.some(o => centerForCityOwner(o)?.id !== region.id) ||
              !regionPmEmployees(region).some(e => e.name === targetPm && e.name !== c.pm))
            return toast("请选择同一区域的地市及有效接收 PM");
          if (owners.some((owner) => owner.pm !== c.pm))
            return toast("所选地市负责人已变化，请刷新后重新选择");
          const conflicting = cityIds.map(pendingCityHandover).find(Boolean);
          if (conflicting)
            return toast(`所选地市已有未结束交接 ${conflicting.code}`);
          if (!plannedEffectiveDate || plannedEffectiveDate < DEMO_TODAY || plannedEffectiveDate > addDays(DEMO_TODAY, 90))
            return toast("计划生效日期须为当前业务日至未来 90 日");
          if (reason.length < 5 || reason.length > 500)
            return toast("交接原因须为 5-500 字");
          const payload = {
            region,
            owners,
            targetPm,
            plannedEffectiveDate,
            reason,
            impactSnapshot: cityHandoverImpact(cityIds),
          };
          openModal(
            `<div class="modal-head"><div class="modal-title">确认地市责任交接</div><button class="icon-btn close" data-close>×</button></div><div class="modal-body"><div class="role-note danger-note"><strong>请核对交接范围</strong><br>地市：${owners.map((owner) => owner.city).join("、")}<br>${c.pm} → ${targetPm}<br>计划生效：${plannedEffectiveDate}<br>提交后进入企业微信审批，审批通过后按计划日期生效。</div>${renderResponsibilityHandoverItems(cityHandoverItems(cityIds), true)}${approvalPeopleHtml("city-handover","",null,{sourceRegionId:region.id})}</div><div class="modal-foot"><button class="btn" type="button" id="backCityHandover">返回修改</button><button class="btn btn-primary" type="button" id="confirmCityHandover">提交审批</button></div>`,
          );
          $("#backCityHandover").onclick = () => openCityHandover(id, { cityIds, targetPm, plannedEffectiveDate, reason });
          $("#confirmCityHandover").onclick = () => commitCityHandover(payload);
        };
      }
      function openCityImpact(id) {
        const owner = cityOwners.find(item => item.id === Number(id));
        const region = centerForCityOwner(owner);
        if (!owner || !region || (!canEditCityResponsibilityRules(region) && !["president", "vp"].includes(currentUser.role) && !(currentUser.role === "pm" && currentUser.name === owner.pm))) return toast("无权查看该责任范围");
        const canHandover = currentUser.role === "pm" && owner.pm === currentUser.name && hasOperationPermission("regions.handover") && !pendingCityHandover(owner.id);
        openDrawer(`<div class="drawer-head"><div class="modal-title">${escapeHtml(owner.city)}交接事项</div><button class="icon-btn close" data-close>×</button></div><div class="drawer-body"><div class="role-note">${escapeHtml(region.name)} · 当前 PM：${escapeHtml(owner.pm || "未分配")}</div>${renderResponsibilityHandoverItems(cityHandoverItems([owner.id]))}</div><div class="drawer-foot"><button class="btn" data-close>关闭</button>${canHandover ? `<button class="btn btn-primary" data-action="handover-city" data-id="${owner.id}">发起交接</button>` : ""}</div>`);
      }

      function openCityHandoverDetail(id) {
        const handover = cityResponsibilityChanges.find(
          (item) => Number(item.id) === Number(id) && item.type === "地市交接",
        );
        if (!handover) return toast("交接记录不存在");
        const canView =
          currentUser.fullAccess ||
          ["president", "vp"].includes(currentUser.role) ||
          currentUser.name === handover.originalPm ||
          currentUser.name === handover.targetPm ||
          (currentUser.role === "director" &&
            regionsMatch(handover.region, currentUser.region));
        if (!canView) return toast("当前账号无权查看该交接记录");
        const statusName =
          handover.status === "pending_effective"
            ? "待生效"
            : handover.status === "effective"
              ? "已生效"
              : "生效失败";
        const statusTone =
          handover.status === "effective"
            ? "green"
            : handover.status === "processing_failed"
              ? "red"
              : "yellow";
        const cityNames = cityIdsForHandover(handover)
          .map((cityId) => cityOwners.find((owner) => Number(owner.id) === cityId)?.city)
          .filter(Boolean)
          .join("、");
        const impact = handover.impactSnapshot || {};
        openDrawer(
          `<div class="drawer-head"><div class="modal-title">地市责任交接</div><button class="icon-btn close" data-close>×</button></div><div class="drawer-body"><div class="detail-hero"><div class="avatar">交</div><div><div class="detail-name">${cityNames || handover.title}</div><div class="detail-sub">${handover.code}</div></div><div class="spacer"></div><span class="tag ${statusTone}">${statusName}</span></div><div class="detail-grid"><div class="detail-item"><label>原负责人</label><div>${handover.originalPm}</div></div><div class="detail-item"><label>目标负责人</label><div>${handover.targetPm}</div></div><div class="detail-item"><label>计划生效日期</label><div>${handover.plannedEffectiveDate}</div></div><div class="detail-item"><label>确认人</label><div>${handover.operator}</div></div><div class="detail-item"><label>确认时间</label><div>${handover.createdAt}</div></div><div class="detail-item"><label>实际生效时间</label><div>${handover.effectiveAt || "—"}</div></div><div class="detail-item full"><label>交接原因</label><div>${handover.reason}</div></div>${handover.businessError ? `<div class="detail-item full"><label>失败结果</label><div>${handover.businessError}</div></div>` : ""}</div><div class="section-title">影响快照</div><div class="metrics compact-metrics">${metric("客户单位", impact.customers || 0, "交接确认时")}${metric("关键人", impact.people || 0, "交接确认时", "blue")}${metric("未完成任务", impact.tasks || 0, "交接确认时", "yellow")}${metric("覆盖 KPI 待办", impact.coverageKpis || 0, "交接确认时", "orange")}${impact.opportunities !== undefined ? metric("未落选商机", impact.opportunities, "交接确认时") : ""}</div>${handover.status === "pending_effective" ? '<div class="role-note">计划生效日前仍由原 PM 负责。</div>' : ""}</div><div class="drawer-foot"><button class="btn" data-close>关闭</button></div>`,
        );
      }

      function centerCustomers(region, preview = true) {
        return customers.filter(customer => !customer.archived && customerBelongsToCenter(customer, region, preview));
      }
      function centerForCityOwner(owner) {
        return owner?.regionId ? regionsData.find(region => region.id === owner.regionId) :
          regionsData.find(region => region.type !== "industry" && regionProvinceList(region).includes(owner?.province));
      }
      function customerUsesCityOwner(customer, owner) {
        return customer && !customer.archived && customer.level !== "省公司" &&
          regionForCompany(customer)?.id === centerForCityOwner(owner)?.id &&
          !centerResponsibilityRuleForCustomer(customer) &&
          customerBusinessProvince(customer) === owner.province && customerBusinessCity(customer) === owner.city;
      }
      function centerUnassignedCustomers(region) {
        return centerCustomers(region).filter(customer => !responsibilityReceiverIsValid(customer, region, responsibilityOwnerForCustomer(customer, region)));
      }
      function centerDirectorIsValid(region) {
        return responsibilityReceiverIsValid({ level: "省公司" }, region, region.director);
      }
      function responsibilityConfigurationVersion() {
        return JSON.stringify([regionsData, cityOwners, cityResponsibilityRules]);
      }
      function responsibilityUnlinkCheck(companies, owners = []) {
        const names = new Set(companies.map(customer => customer.name));
        const ids = new Set(companies.map(customer => String(customer.id)));
        const reasons = [];
        if (contacts.some(person => names.has(person.company))) reasons.push("关联关键人");
        const openTasks = tasks.filter(task => !["done", "cancelled", "expired"].includes(task.status));
        if (openTasks.some(task => names.has(task.company) ||
          (task.type === "关键人覆盖 KPI" && coverageTaskCompanies(task).some(customer => ids.has(String(customer.id)))))) reasons.push("未完成待办");
        if (campaigns.some(campaign => campaign.category === "关键人覆盖 KPI" && campaign.endDate >= DEMO_TODAY && coverageCampaignCompanies(campaign).some(customer => ids.has(String(customer.id))))) reasons.push("适用覆盖 KPI");
        if (projects.some(project => !isProjectDeleted(project) && !isEcosystemProject(project) && ids.has(String(project.customerId)) && PROJECT_RESPONSIBILITY_TRANSFER_STAGES.has(project.stage))) reasons.push("需交接项目");
        if (opportunities.some(opportunity => !isOpportunityDeleted(opportunity) && !isEcosystemOpportunity(opportunity) && opportunity.stage !== "落选" && ids.has(String(salesOpportunityCustomer(opportunity)?.id)))) reasons.push("需交接商机");
        if (owners.some(owner => pendingCityHandover(owner.id))) reasons.push("未结束地市交接");
        return { ok: !reasons.length, error: reasons.length ? `仍有${reasons.join("、")}，请先完成交接` : "" };
      }
      function provinceUnlinkScope(region, province) {
        return {
          companies: centerCustomers(region).filter(customer => customerBusinessProvince(customer) === province),
          owners: cityOwners.filter(owner => owner.province === province && centerForCityOwner(owner)?.id === region.id),
        };
      }
      function provinceUnlinkCheck(region, province) {
        const scope = provinceUnlinkScope(region, province);
        return responsibilityUnlinkCheck(scope.companies, scope.owners);
      }
      function clearProvinceResponsibilityConfiguration(region, province, remainingProvinces) {
        const scope = provinceUnlinkScope(region, province);
        cityOwners.splice(0, cityOwners.length, ...cityOwners.filter(owner => !scope.owners.includes(owner)));
        cityResponsibilityRules.forEach(rule => {
          const company = rule.dimension === "客户公司" ? customers.find(customer => String(customer.id) === String(rule.value)) : null;
          const clear = (rule.dimension === "集团省份分流" && rule.province === province && geographicCenterForProvince(province)?.id === region.id) ||
            (rule.regionId === region.id && ((company && customerBusinessProvince(company) === province) ||
              (rule.dimension === "集团" && (!remainingProvinces.length || scope.companies.some(customer => customer.group === rule.value)) && !centerCustomers(region).some(customer => customer.group === rule.value && customer.level !== "省公司" && remainingProvinces.includes(customerBusinessProvince(customer))))));
          if (clear) { rule.status = "停用"; rule.updatedAt = recordCreatedAt(); rule.updatedBy = currentUser.name; }
        });
      }
      function cancelCityResponsibility(ownerId, expectedVersion) {
        const owner = cityOwners.find(item => String(item.id) === String(ownerId));
        const region = centerForCityOwner(owner);
        if (!owner?.pm || !canEditCityResponsibilityRules(region)) return { ok: false, error: "无权取消该地市关联" };
        if (expectedVersion !== responsibilityConfigurationVersion()) return { ok: false, error: "责任配置已变化，请刷新后重试" };
        const companies = centerCustomers(region).filter(customer => customerUsesCityOwner(customer, owner));
        const check = responsibilityUnlinkCheck(companies, [owner]);
        if (!check.ok) return check;
        return applyCenterResponsibilityMutation(region, () => { owner.pm = ""; owner.effective = ""; }, "取消地市关联", { emptyUnlinkCustomerIds: companies.map(customer => customer.id), emptyUnlink: true });
      }
      function openCancelCityResponsibility(ownerId) {
        const owner = cityOwners.find(item => String(item.id) === String(ownerId));
        const region = centerForCityOwner(owner);
        if (!owner?.pm || !canEditCityResponsibilityRules(region)) return toast("无权取消该地市关联");
        const check = responsibilityUnlinkCheck(centerCustomers(region).filter(customer => customerUsesCityOwner(customer, owner)), [owner]);
        if (!check.ok) return toast(check.error);
        const expectedVersion = responsibilityConfigurationVersion();
        openModal(`<div class="modal-head"><div class="modal-title">确认取消地市关联</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><div class="modal-body">${escapeHtml(owner.province)} · ${escapeHtml(owner.city)} · ${escapeHtml(owner.pm)}<br>无需要交接的事项，取消后地市待分配，无需选择接收人。</div><div class="modal-foot"><button class="btn" data-close>取消</button><button class="btn btn-primary" id="confirmCityUnlink">确认取消关联</button></div>`);
        $("#confirmCityUnlink").onclick = () => {
          const result = cancelCityResponsibility(ownerId, expectedVersion);
          if (!result.ok) return toast(result.error);
          closeAllOverlays(); renderPage(); toast("地市关联已取消");
        };
      }
      function applyCenterResponsibilityMutation(region, mutate, reason, { activate = false, allCenters = false, emptyUnlinkCustomerIds = [], emptyUnlink = false, allocation = null, note = "" } = {}) {
        if (!canEditCityResponsibilityRules(region) || (allCenters && !canManageGroupProvinceRoutes()) || (activate && !hasOperationPermission("regions.edit")))
          return { ok: false, error: "当前账号无权维护该中心" };
        const state = captureResponsibilityMutationState([regionsData, cityOwners, cityResponsibilityRules, customers, contacts, tasks, campaigns, projects, opportunities, employees, accounts, cityResponsibilityChanges]);
        const allocationBefore=allocation?null:allocationSnapshot();
        const before = new Map(customers.map(customer => [customer.id, { center: regionForCompany(customer)?.id, owner: customerOwnerName(customer), resolved: responsibilityOwnerForCustomer(customer), role: customerResponsibilityRole(customer) }]));
        const projectOwners = new Map(projects.map(project => [project.id, projectCurrentOwner(project)]));
        const projectHistoryCounts = new Map(projects.map(project => [project.id, Array.isArray(project.responsibilityHistory) ? project.responsibilityHistory.length : 0]));
        const effectiveAt = recordCreatedAt();
        try {
          const emptyCustomers = customers.filter(customer => emptyUnlinkCustomerIds.includes(customer.id));
          const emptyCheck = responsibilityUnlinkCheck(emptyCustomers);
          if (emptyUnlink && !emptyCheck.ok) throw new Error(emptyCheck.error);
          mutate();
          if (!emptyUnlink && !centerDirectorIsValid(region)) throw new Error("中心缺少有效总监，请先完善组织主管配置");
          if (region.type === "industry" && region.enabled && regionsData.some(other => other !== region && other.type === "industry" && other.enabled && other.industry === region.industry))
            throw new Error("该行业已有启用的运营中心，不能重复启用");
          const unassigned = centerUnassignedCustomers(region);
          if (activate && unassigned.length)
            throw new Error(`未分配客户：${unassigned.map(customer => customer.name).join("、")}。请先补齐有效接收人`);
          // Pending assignments configure receivers without changing current business responsibility.
          if (!allCenters && region.type === "industry" && !region.enabled) return { ok: true, count: 0 };
          const changed = customers.filter(customer => !customer.archived &&
            (allCenters || before.get(customer.id)?.center === region.id || regionForCompany(customer)?.id === region.id) &&
            (before.get(customer.id)?.center !== regionForCompany(customer)?.id || before.get(customer.id)?.resolved !== responsibilityOwnerForCustomer(customer) || before.get(customer.id)?.role !== customerResponsibilityRole(customer)));
          const referenceId = nextBusinessCode("RC");
          changed.forEach(customer => {
            const center = regionForCompany(customer), nextOwner = responsibilityOwnerForCustomer(customer, center);
            if (allCenters && (!center || regionConfigurationStatus(center) !== "已配置")) throw new Error(`${customer.name} 的接收中心配置异常`);
            const directUnlink = emptyUnlink && emptyUnlinkCustomerIds.includes(customer.id);
            if (!responsibilityReceiverIsValid(customer, center, nextOwner) && !directUnlink) throw new Error(`${customer.name} 无有效接收人`);
            const relatedProjects = projects.filter(project => !isProjectDeleted(project) && !isEcosystemProject(project) && String(project.customerId) === String(customer.id) && PROJECT_RESPONSIBILITY_TRANSFER_STAGES.has(project.stage));
            relatedProjects.forEach(project => {
              if (project.responsibilityHistory != null && !Array.isArray(project.responsibilityHistory)) throw new Error(`项目 ${project.id} 责任历史异常`);
              const previousOwner = projectOwners.get(project.id);
              project.currentOwner = nextOwner;
              project.responsibilityHistory ||= [];
              if (project.responsibilityHistory.length === projectHistoryCounts.get(project.id)) project.responsibilityHistory.push({ type: "customer_responsibility_transfer", fromOwner: previousOwner, toOwner: nextOwner, area: projectArea(project), effectiveAt, operator: currentUser.name, referenceId, referenceType: reason, reason });
            });
            opportunities.filter(opportunity => !isOpportunityDeleted(opportunity) && !isEcosystemOpportunity(opportunity) && opportunity.stage !== "落选" && salesOpportunityCustomer(opportunity)?.id === customer.id).forEach(opportunity => {
              salesCapturePerformance(opportunity);
              const previousOwner = opportunity.owner;
              opportunity.owner = nextOwner;
              opportunity.region = regionScopeName(center);
              opportunity.updatedAt = effectiveAt;
              opportunity.reassignments ||= [];
              opportunity.reassignments.push({ before: previousOwner, after: nextOwner, reason, operator: currentUser.name, time: effectiveAt, sourceResponsibilityChangeCode: referenceId });
            });
            customer.owner = nextOwner;
            customer.pm = customerPmName(customer, nextOwner);
            customer.region = regionScopeName(center);
            contacts.filter(person => person.company === customer.name).forEach(person => { person.pm = customer.pm; person.region = customer.region; });
            tasks.filter(task => task.type !== "关键人覆盖 KPI" && task.company === customer.name && !["done", "cancelled", "expired"].includes(task.status)).forEach(task => {
              task.pm = nextOwner;
              task.region = regionScopeName(center);
              task.executorRole = customerResponsibilityRole(customer);
            });
          });
          regroupCoverageForResponsibilityChange(changed.filter(customer => !emptyUnlinkCustomerIds.includes(customer.id)), effectiveAt);
          cityResponsibilityChanges.unshift({ id: Date.now(), code: referenceId, type: reason, allocation:allocation||allocationForCenter(allocationBefore,reason), title: `${region.name}：${reason}`, region: regionScopeName(region), operator: currentUser.name, status: "effective", effectiveAt, createdAt: effectiveAt, reason:note||reason, customerIds: changed.map(customer => customer.id) });
          syncPmEmployeeScopes();
          return { ok: true, count: changed.length };
        } catch (error) {
          restoreResponsibilityMutationState(state);
          return { ok: false, error: error.message || "交接失败，原责任保持不变" };
        }
      }
      function cityResponsibilityRuleRegion(rule) {
        return regionsData.find(region => region.id === (rule?.targetRegionId ?? rule?.regionId));
      }
      function canEditCityResponsibilityRules(region) {
        if (!region) return false;
        const employee = employees.find(item => item.code === currentUser?.employeeCode || item.name === currentUser?.name);
        if (!employee || employee.status !== "在职" || employee.accountStatus === "停用" || currentUser?.disabled) return false;
        if (currentUser?.fullAccess) return true;
        if (employeeHasRole(employee, "市场副总")) return hasOperationPermission("regions.edit");
        return employeeHasRole(employee, "区域总监") && departmentsManagedBy(employee.code).some(department => department.regionId === region.id && department.status === "启用");
      }
      function centerRuleValueOptions(region, dimension) {
        const eligible = centerCustomers(region).filter(customer => !crossCenterRoute(customer)?.receiverRole && (dimension === "客户公司" || customer.level !== "省公司"));
        return dimension === "客户公司" ? eligible.map(customer => ({ value: String(customer.id), label: customer.name })) :
          [...new Set(eligible.map(customer => customer.group).filter(Boolean))].map(group => ({ value: group, label: group }));
      }
      function regionSelectionDropdown(id, options, selected = []) {
        return `<details class="multi-select region-object-picker" id="${id}"><summary class="multi-select-trigger"><span data-selection-label>${selected.length ? `已选 ${selected.length} 项` : "请选择（可多选）"}</span><span>⌄</span></summary><div class="multi-select-menu"><input class="input" type="search" placeholder="搜索选项" aria-label="搜索选项"><div>${options.map(option => `<label class="multi-select-option"><input type="checkbox" value="${escapeHtml(option.value)}" ${selected.includes(String(option.value)) ? "checked" : ""}><span>${escapeHtml(option.label)}</span></label>`).join("") || '<div class="empty">暂无可选对象</div>'}</div></div></details>`;
      }
      function regionSelectedValues(id) {
        return [...document.querySelectorAll(`#${id} input[type=checkbox]:checked`)].map(input => input.value);
      }
      function bindRegionSelectionDropdown(id, onChange = () => {}) {
        const picker = document.getElementById(id);
        picker.querySelector('input[type=search]').oninput = event => {
          picker.querySelectorAll('.multi-select-option').forEach(row => { row.hidden = !row.textContent.toLowerCase().includes(event.target.value.trim().toLowerCase()); });
        };
        picker.onchange = () => {
          const selected = regionSelectedValues(id);
          picker.querySelector('[data-selection-label]').textContent = selected.length ? `已选 ${selected.length} 项` : "请选择（可多选）";
          onChange(selected);
        };
      }
      function saveCenterResponsibilityRules(region, entries, existing = null, expectedVersion = responsibilityConfigurationVersion()) {
        if (!canEditCityResponsibilityRules(region) || (existing && existing.regionId !== region.id)) return { ok: false, error: "无权维护该中心责任分配" };
        if (expectedVersion !== responsibilityConfigurationVersion()) return { ok: false, error: "责任配置已变化，请刷新后重试" };
        if (!entries.length || existing && entries.length !== 1) return { ok: false, error: "请选择分配对象" };
        const keys = new Set();
        for (const values of entries) {
          const key = `${values.dimension}|${values.value}`;
          if (keys.has(key) || !["客户公司", "集团"].includes(values.dimension) || !centerRuleValueOptions(region, values.dimension).some(option => option.value === String(values.value))) return { ok: false, error: "请选择本中心有效且不重复的客户公司或集团" };
          keys.add(key);
          if (!regionPmEmployees(region).some(employee => employee.name === values.pm && employee.accountStatus !== "停用")) return { ok: false, error: "请选择本中心在职且账号有效的 PM" };
          if (cityResponsibilityRules.some(rule => rule !== existing && rule.status === "启用" && rule.regionId === region.id && rule.dimension === values.dimension && String(rule.value) === String(values.value))) return { ok: false, error: "已有相同客户或集团的启用分配，请编辑原分配" };
        }
        return applyCenterResponsibilityMutation(region, () => {
          entries.forEach(values => {
            const rule = existing || { id: Math.max(900, ...cityResponsibilityRules.map(item => Number(item.id) || 0)) + 1, regionId: region.id };
            Object.assign(rule, values, { status: "启用", effective: DEMO_TODAY, updatedAt: recordCreatedAt(), updatedBy: currentUser.name });
            if (!existing) cityResponsibilityRules.push(rule);
          });
        }, "客户责任分配变更");
      }
      function saveCenterResponsibilityRule(region, existing, values) {
        return saveCenterResponsibilityRules(region, [values], existing);
      }
      function openCityResponsibilityRuleForm(ruleId = null) {
        const region = regionsData.find(item => item.id === selectedRegionId);
        if (!canEditCityResponsibilityRules(region)) return toast("当前账号无权维护该中心责任分配");
        const existing = ruleId == null ? null : cityResponsibilityRules.find(item => Number(item.id) === Number(ruleId));
        if (ruleId != null && (!existing || existing.regionId !== region.id || !["客户公司", "集团"].includes(existing.dimension))) return toast("无权维护该责任分配");
        const expectedVersion = responsibilityConfigurationVersion();
        const pms = regionPmEmployees(region).filter(employee => employee.accountStatus !== "停用");
        const dimension = existing?.dimension || "客户公司";
        openModal(`<div class="modal-head"><div class="modal-title">${existing ? "编辑" : "分配"}客户 / 集团 PM</div><button class="icon-btn close" data-close>×</button></div><form id="cityResponsibilityRuleForm"><div class="modal-body"><div class="role-note">${escapeHtml(region.name)} · ${region.type === "industry" && !region.enabled ? "配置完整后保存中心配置生效" : "保存后立即交接所选客户，不改变所属中心"}</div><div class="form-grid"><div class="form-group full"><label class="form-label" for="cityRuleDimension">分配对象</label><select class="input" id="cityRuleDimension" ${existing ? "disabled" : ""}><option ${dimension === "客户公司" ? "selected" : ""}>客户公司</option><option ${dimension === "集团" ? "selected" : ""}>集团</option></select></div><div class="form-group full"><label class="form-label">客户 / 集团${existing ? "" : "（多选）"}</label><div id="cityRuleValues"></div></div><div class="form-group full"><label class="form-label" for="cityRulePm">负责 PM</label><select class="input" id="cityRulePm" required><option value="">请选择 PM</option>${pms.map(employee => `<option value="${escapeHtml(employee.name)}" ${employee.name === existing?.pm ? "selected" : ""}>${escapeHtml(employee.name)} · ${employee.code}</option>`).join("")}</select></div></div><div class="field-error" id="cityRuleError" role="alert"></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">确认保存</button></div></form>`);
        const refresh = () => {
          const options = centerRuleValueOptions(region, $("#cityRuleDimension").value);
          $("#cityRuleValues").innerHTML = existing ? `<select class="input" id="cityRuleValue" disabled>${options.filter(option => option.value === String(existing.value)).map(option => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`).join("")}</select>` : regionSelectionDropdown("cityRuleValue", options.filter(option => !cityResponsibilityRules.some(rule => rule.regionId === region.id && rule.dimension === $("#cityRuleDimension").value && String(rule.value) === option.value && rule.status === "启用")));
          if (!existing) bindRegionSelectionDropdown("cityRuleValue");
        };
        $("#cityRuleDimension").onchange = refresh; refresh();
        $("#cityResponsibilityRuleForm").onsubmit = event => {
          event.preventDefault();
          const selected = existing ? [String(existing.value)] : regionSelectedValues("cityRuleValue");
          const result = saveCenterResponsibilityRules(region, selected.map(value => ({ dimension: $("#cityRuleDimension").value, value, pm: $("#cityRulePm").value })), existing, expectedVersion);
          if (!result.ok) return $("#cityRuleError").textContent = result.error;
          closeAllOverlays(); renderPage(); toast("分配已保存" + (result.count ? `，已交接 ${result.count} 家客户` : ""));
        };
      }
      function toggleCityResponsibilityRule(ruleId) {
        const rule = cityResponsibilityRules.find(item => Number(item.id) === Number(ruleId));
        const region = cityResponsibilityRuleRegion(rule);
        if (!rule || !["客户公司","集团"].includes(rule.dimension) || !canEditCityResponsibilityRules(region)) return toast("无权维护该责任分配");
        const next = rule.status === "启用" ? "停用" : "启用";
        const expectedVersion = responsibilityConfigurationVersion();
        const actual = () => centerCustomers(region).filter(customer => centerResponsibilityRuleForCustomer(customer, region) === rule);
        const empty = next === "停用" && responsibilityUnlinkCheck(actual()).ok;
        openModal(`<div class="modal-head"><div class="modal-title">确认${next}分配</div><button class="icon-btn close" data-close>×</button></div><div class="modal-body">${empty ? "无需要交接的事项，可直接取消关联，无需选择接收人。" : region.type === "industry" && !region.enabled ? "中心配置保存后按有效分配交接客户。" : "确认后立即按有效分配交接存量客户。"}</div><div class="modal-foot"><button class="btn" data-close>取消</button><button class="btn btn-primary" id="confirmRuleToggle">确认${next}</button></div>`);
        $("#confirmRuleToggle").onclick = () => {
          if (rule.status === next || expectedVersion !== responsibilityConfigurationVersion() || !canEditCityResponsibilityRules(region)) return toast("分配或权限已变化，请刷新后重试");
          if (next === "启用") {
            const result = saveCenterResponsibilityRule(region, rule, rule);
            if (!result.ok) return toast(result.error);
          } else {
            if (empty && !responsibilityUnlinkCheck(actual()).ok) return toast(responsibilityUnlinkCheck(actual()).error);
            const result = applyCenterResponsibilityMutation(region, () => { rule.status = next; }, "客户责任分配变更", { emptyUnlink: empty, emptyUnlinkCustomerIds: empty ? actual().map(customer => customer.id) : [] });
            if (!result.ok) return toast(result.error);
          }
          closeAllOverlays(); renderPage(); toast(`分配已${next}`);
        };
      }
      function saveCenterCityAssignments(region, pairs, pm, expectedVersion = responsibilityConfigurationVersion()) {
        if (!canEditCityResponsibilityRules(region)) return { ok: false, error: "无权维护该中心地市分配" };
        if (expectedVersion !== responsibilityConfigurationVersion()) return { ok: false, error: "责任配置已变化，请刷新后重试" };
        const candidates = regionCityRows(region);
        if (!pairs.length || pairs.length > 50 || new Set(pairs).size !== pairs.length || !pairs.every(pair => candidates.some(row => `${row.province}|${row.city}` === pair && !row.pm)) || !regionPmEmployees(region).some(employee => employee.name === pm && employee.accountStatus !== "停用")) return { ok: false, error: "请选择1–50个未分配地市及有效PM，已有责任请使用直接调整" };
        return applyCenterResponsibilityMutation(region, () => {
          pairs.forEach(pair => {
            const [province, city] = pair.split("|");
            let owner = cityDefaultOwner(province, city, region);
            if (!owner) { owner = { id: Math.max(800, ...cityOwners.map(item => Number(item.id) || 0)) + 1, regionId: region.id, province, city }; cityOwners.push(owner); }
            Object.assign(owner, { pm, effective: DEMO_TODAY });
          });
        }, "地市责任分配");
      }
      function openCenterCityAssignment() {
        const region = regionsData.find(item => item.id === selectedRegionId);
        if (!canEditCityResponsibilityRules(region)) return toast("无权维护该中心地市分配");
        const expectedVersion = responsibilityConfigurationVersion();
        const pms = regionPmEmployees(region).filter(employee => employee.accountStatus !== "停用");
        const pairs = regionCityRows(region).filter(row => !row.pm);
        openModal(`<div class="modal-head"><div class="modal-title">地市 PM 分配</div><button class="icon-btn close" data-close>×</button></div><form id="centerCityForm"><div class="modal-body"><div class="role-note">${escapeHtml(region.name)} · 选择未分配地市交给同一 PM</div><div class="form-grid"><div class="form-group full"><label class="form-label">地市（多选，1–50个）</label>${regionSelectionDropdown("centerCity", pairs.map(row => ({value:`${row.province}|${row.city}`,label:`${row.province} · ${row.city}`})))}</div><div class="form-group full"><label class="form-label" for="centerCityPm">负责 PM</label><select class="input" id="centerCityPm" required><option value="">请选择 PM</option>${pms.map(employee => `<option>${escapeHtml(employee.name)}</option>`).join("")}</select></div></div><div class="field-error" id="centerCityError" role="alert"></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">确认分配</button></div></form>`);
        bindRegionSelectionDropdown("centerCity");
        $("#centerCityForm").onsubmit = event => {
          event.preventDefault();
          const result = saveCenterCityAssignments(region, regionSelectedValues("centerCity"), $("#centerCityPm").value, expectedVersion);
          if (!result.ok) return $("#centerCityError").textContent = result.error;
          closeAllOverlays(); renderPage(); toast("地市分配已保存");
        };
      }

      function canManageGroupProvinceRoutes() {
        const employee = employees.find(item => item.code === currentUser?.employeeCode || item.name === currentUser?.name);
        return !!employee && employee.status === "在职" && employee.accountStatus !== "停用" && !currentUser?.disabled &&
          (currentUser.fullAccess || (employeeHasRole(employee, "市场副总") && hasOperationPermission("regions.edit")));
      }
      function saveGroupProvinceRoute(existing, values) {
        if (!canManageGroupProvinceRoutes()) return { ok: false, error: "当前账号无权维护集团按省分流" };
        if (existing && !groupProvinceRoutes().includes(existing)) return { ok: false, error: "分流配置已失效，请刷新后重试" };
        const target = geographicCenterForProvince(values.province);
        if (!customerGroupNames.includes(values.value) || customerOrgArchivedGroup(values.value) ||
            !target || regionConfigurationStatus(target) !== "已配置")
          return { ok: false, error: "请选择正常集团及已配置地理中心的业务责任省份" };
        if (!["启用", "停用"].includes(values.status)) return { ok: false, error: "分流状态无效" };
        if (values.status === "启用" && groupProvinceRoutes().some(rule => rule !== existing && rule.status === "启用" && rule.value === values.value && rule.province === values.province))
          return { ok: false, error: "该集团及省份已有启用分流，请编辑原配置" };
        const scopes = [{ value: values.value, province: values.province }, ...(existing ? [{ value: existing.value, province: existing.province }] : [])];
        return applyCenterResponsibilityMutation(target, () => {
          const rule = existing || { id: Math.max(900, ...cityResponsibilityRules.map(item => Number(item.id) || 0)) + 1, dimension: "集团省份分流" };
          Object.assign(rule, { value: values.value, province: values.province, status: values.status, effective: DEMO_TODAY, updatedAt: recordCreatedAt(), updatedBy: currentUser.name });
          if (!existing) cityResponsibilityRules.push(rule);
          customers.filter(customer => !customer.archived && scopes.some(scope => customer.group === scope.value && customerBusinessProvince(customer) === scope.province)).forEach(customer => {
            const center = regionForCompany(customer);
            if (!center || regionConfigurationStatus(center) !== "已配置" || !responsibilityReceiverIsValid(customer, center, responsibilityOwnerForCustomer(customer, center)))
              throw new Error(`${customer.name} 无有效接收中心或负责人`);
          });
        }, "集团按省分流", { allCenters: true });
      }
      function openGroupProvinceRouteForm(ruleId = null) {
        if (!canManageGroupProvinceRoutes()) return toast("当前账号无权维护集团按省分流");
        const existing = ruleId == null ? null : groupProvinceRoutes().find(rule => rule.id === Number(ruleId));
        if (ruleId != null && !existing) return toast("分流配置不存在");
        const groups = customerGroupNames.filter(group => !customerOrgArchivedGroup(group));
        const provinces = Object.keys(administrativeDivisions).filter(province => geographicCenterForProvince(province));
        openModal(`<div class="modal-head"><div class="modal-title">${existing ? "编辑" : "新增"}集团按省分流</div><button class="icon-btn close" data-close>×</button></div><form id="groupProvinceRouteForm"><div class="modal-body"><div class="role-note">保存后立即交接该集团在所选业务责任省份的全部客户。未分配或交接失败时，全部保持原值。</div><div class="form-grid"><div class="form-group"><label class="form-label" for="routeGroup">集团</label><select class="input" id="routeGroup" required><option value="">请选择集团</option>${groups.map(group => `<option ${group === existing?.value ? "selected" : ""}>${escapeHtml(group)}</option>`).join("")}</select></div><div class="form-group"><label class="form-label" for="routeProvince">业务责任省份</label><select class="input" id="routeProvince" required><option value="">请选择省份</option>${provinces.map(province => `<option ${province === existing?.province ? "selected" : ""}>${escapeHtml(province)}</option>`).join("")}</select></div><div class="form-group full"><label class="form-label">接收区域中心</label><div id="routeTarget">请选择业务责任省份</div></div></div><div class="field-error" id="routeError" role="alert"></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">确认保存并交接</button></div></form>`);
        const refresh = () => { $("#routeTarget").textContent = geographicCenterForProvince($("#routeProvince").value)?.name || "请选择业务责任省份"; };
        $("#routeProvince").onchange = refresh; refresh();
        $("#groupProvinceRouteForm").onsubmit = event => {
          event.preventDefault();
          const result = saveGroupProvinceRoute(existing, { value: $("#routeGroup").value, province: $("#routeProvince").value, status: existing?.status || "启用" });
          if (!result.ok) return $("#routeError").textContent = result.error;
          closeAllOverlays(); renderPage(); toast(`分流已保存，已交接 ${result.count} 家客户`);
        };
      }
      function toggleGroupProvinceRoute(ruleId) {
        const rule = groupProvinceRoutes().find(item => item.id === Number(ruleId));
        if (!rule || !canManageGroupProvinceRoutes()) return toast("无权维护该分流");
        const next = rule.status === "启用" ? "停用" : "启用";
        openModal(`<div class="modal-head"><div class="modal-title">确认${next}集团按省分流</div><button class="icon-btn close" data-close>×</button></div><div class="modal-body">${escapeHtml(rule.value)} · ${escapeHtml(rule.province)}。确认后立即交接存量客户；停用后回归行业中心或地理默认。</div><div class="modal-foot"><button class="btn" data-close>取消</button><button class="btn btn-primary" id="confirmRouteToggle">确认${next}并交接</button></div>`);
        $("#confirmRouteToggle").onclick = () => {
          if (rule.status === next) return toast("分流已变化，请刷新后重试");
          const result = saveGroupProvinceRoute(rule, { ...rule, status: next });
          if (!result.ok) return toast(result.error);
          closeAllOverlays(); renderPage(); toast(`分流已${next}，已交接 ${result.count} 家客户`);
        };
      }

      function crossCenterAvailable(region) {
        return regionsData.includes(region) && region.status !== "停用" &&
          regionConfigurationStatus(region) === "已配置" && centerDirectorIsValid(region);
      }
      function canTransferCustomersFromCenter(region) {
        return canManageGroupProvinceRoutes() && crossCenterAvailable(region);
      }
      function activeCrossRoutes() {
        return cityResponsibilityRules.filter(r=>r.status==="启用" &&
          ["客户中心划转","集团中心划转"].includes(r.dimension));
      }
      function crossReceivers(region,role) {
        if (!region) return [];
        const list = role==="区域总监" ? employees.filter(e=>e.name===region.director &&
          responsibilityReceiverIsValid({level:"省公司"},region,e.name)) : role==="PM" ? regionPmEmployees(region) : [];
        return list.filter(e=>e.status==="在职" && e.accountStatus!=="停用");
      }
      function crossApprovalConflicts(companies,items) {
        const ids=new Set(companies.map(c=>String(c.id)));
        const names=new Set(companies.map(c=>c.name));
        const related=(list,id)=>id!=null && list.some(row=>String(row.id)===String(id) && names.has(row.company));
        return [...approvals,...cityResponsibilityChanges].filter(a=>{
          if (!["pending","paused_invalid_handler","processing_failed","approved_pending_effective","pending_effective"].includes(a.status)) return false;
          const form=a.formData||{};
          const target=kind=>a.targetKind===kind?a.targetId:null;
          const cities=[...cityIdsForHandover(a),...String(form.cityIds||"").split(",").map(Number)];
          return ids.has(String(form.customerId??target("customer"))) ||
            related(contacts,form.contactId??target("contact")) ||
            related(tasks,form.taskId??a.targetTaskId??target("task")) ||
            items.projects.some(p=>String(p.id)===String(form.projectId??a.projectId??target("project"))) ||
            cityOwners.some(owner=>cities.includes(Number(owner.id)) && companies.some(c=>customerUsesCityOwner(c,owner)));
        });
      }
      function crossTiers(group,values) {
        const selected=customers.filter(c=>values.includes(String(c.id)));
        return {province:group || selected.some(c=>c.level==="省公司"),city:group || selected.some(c=>c.level!=="省公司")};
      }
      function transferPlan(input) {
        const {sourceId,targetId,provinceCode,receiverCode,values=[],group,removeId,reason,version}=input;
        const source=regionsData.find(r=>r.id===sourceId);
        const target=regionsData.find(r=>r.id===targetId);
        const fail=error=>({ok:false,error});
        if (!canTransferCustomersFromCenter(source) || input.actor!==currentUser) return fail("无操作权限或来源中心已失效");
        if (!reason?.trim()) return fail("请填写调整原因");
        if (version!==responsibilityConfigurationVersion()) return fail("责任配置已变化，请重新打开");
        const active=activeCrossRoutes(), releasing=active.find(r=>r.id===removeId);
        const rules=cityResponsibilityRules.slice();
        const changes=[], excluded=[], receivers=[];
        if (removeId!=null) {
          if (!releasing || ![releasing.sourceRegionId,releasing.targetRegionId].includes(sourceId)) return fail("该分配已失效");
          rules[rules.indexOf(releasing)]={...releasing,status:"停用"};
        } else {
          const sameCenterEdit=target===source && !group && values?.length===1 && active.some(r=>
            r.dimension==="客户中心划转" && r.targetRegionId===sourceId && String(r.value)===values[0]);
          if (!crossCenterAvailable(target) || (target===source && !sameCenterEdit)) return fail("请选择其他有效接收中心");
          if (!values.length || new Set(values).size!==values.length || (group && values.length!==1)) return fail("请选择有效分配对象");
          const tiers=crossTiers(group,values);
          const pms=crossReceivers(target,"PM");
          const director=provinceCode==="director";
          const province=director?crossReceivers(target,"区域总监")[0]:pms.find(e=>e.code===provinceCode);
          const city=pms.find(e=>e.code===receiverCode);
          if (tiers.province && !province) return fail("请选择有效的省公司负责人");
          if (tiers.city && (!city || input.role==="区域总监")) return fail("市、区县公司必须指定接收中心有效 PM");
          const provinceOwner={receiverRole:director?"区域总监":"PM",pm:director?"":province?.name};
          if (tiers.province) receivers.push("省公司 · "+province.name+"（"+provinceOwner.receiverRole+"）");
          if (tiers.city) receivers.push("市、区县公司 · "+city.name+"（PM）");
          let next=Math.max(900,...rules.map(r=>Number(r.id)||0));
          for (const value of values) {
            const dimension=group?"集团中心划转":"客户中心划转";
            const existing=active.filter(r=>r.dimension===dimension && String(r.value)===value && (!group || r.sourceRegionId===sourceId));
            if (existing.length>1) return fail("存在重复配置，请先核对");
            if (group) {
              const members=customers.filter(c=>!c.archived && c.group===value && value && baseOperatingCenter(c)===source);
              if (!members.length) return fail("该集团不属于当前来源中心");
              excluded.push(...members.filter(c=>customerCenterRoutes().some(r=>r.status==="启用" && String(r.value)===String(c.id))));
            } else if (!customers.some(c=>!c.archived && String(c.id)===value && regionForCompany(c)===source)) {
              return fail("客户已不属于当前中心");
            }
            const old=existing[0], rule={id:old?.id??++next,dimension,value,sourceRegionId:sameCenterEdit?old.sourceRegionId:sourceId,
              targetRegionId:targetId,status:"启用",effective:DEMO_TODAY};
            if (!group && customers.find(c=>String(c.id)===value).level==="省公司") Object.assign(rule,provinceOwner);
            else {
              if (group) rule.provinceRule={...rule,...provinceOwner,id:rule.id+"-province",provinceOnly:true};
              Object.assign(rule,{receiverRole:"PM",pm:city.name});
            }
            if (old) rules[rules.indexOf(old)]=rule;
            else rules.push(rule);
            changes.push(rule);
          }
        }
        const original=cityResponsibilityRules.slice();
        const snapshot=c=>({center:regionForCompany(c)?.id,owner:customerOwnerName(c),role:customerResponsibilityRole(c)});
        const affected=customers.filter(c=>!c.archived && (releasing?crossCenterRoute(c)===releasing:
          group?c.group===values[0] && baseOperatingCenter(c)===source && !excluded.includes(c):values.includes(String(c.id))));
        const before=affected.map(snapshot);
        let after;
        try {
          cityResponsibilityRules.splice(0,original.length,...rules);
          after=affected.map(snapshot);
          for (const c of affected) {
            const center=regionForCompany(c);
            if (!crossCenterAvailable(center) || !responsibilityReceiverIsValid(c,center,customerOwnerName(c)))
              return fail(c.name+" 无有效接收人，请先完善接收配置");
          }
        } finally {
          cityResponsibilityRules.splice(0,cityResponsibilityRules.length,...original);
        }
        const rows=affected.map((c,i)=>({id:c.id,name:c.name,from:before[i],to:after[i]}));
        const items=responsibilityHandoverItems(affected);
        const blocked=crossApprovalConflicts(affected,items);
        const signature=JSON.stringify([receivers,rows,excluded.map(c=>c.id),Object.values(items).map(list=>list.map(row=>[row.id,row.status,row.stage,row.owner,row.pm]))]);
        return {ok:true,receivers,rows,items,excluded,signature,blocked,source,target,rules,changes,releasing};
      }
      function commitCrossTransfer(input,signature) {
        const plan=transferPlan(input);
        if (!plan.ok) return plan;
        if (plan.blocked.length) return {ok:false,error:"请先处理未结束审批："+plan.blocked.map(a=>a.code).join("、")};
        if (signature!==plan.signature) return {ok:false,error:"交接范围已变化，请重新核对"};
        const group=plan.releasing?.dimension==="集团中心划转"||input.group;
        const groupName=plan.releasing?.value??input.values[0];
        const rows=plan.rows.map(row=>({
          name:group?groupName+" · "+row.name:row.name,
          from:allocationSide(row.from.center,row.from.owner),to:allocationSide(row.to.center,row.to.owner),
          action:plan.releasing?"解除":"分配",items:allocationItems(customers.find(c=>c.id===row.id))
        }));
        if(!rows.length) {
          const original=plan.releasing?.targetRegionId??plan.source.id;
          const target=plan.releasing?.sourceRegionId??plan.target?.id;
          rows.push({name:groupName,action:plan.releasing?"解除":"分配",from:allocationSide(original,plan.releasing?.pm),
            to:allocationSide(target,plan.changes[0]?.pm)});
        }
        const result=applyCenterResponsibilityMutation(plan.source,()=>{
          for (const r of plan.changes) Object.assign(r,{updatedAt:recordCreatedAt(),updatedBy:currentUser.name});
          cityResponsibilityRules.splice(0,cityResponsibilityRules.length,...plan.rules);
        },plan.releasing?"解除跨区域分配":"跨区域分配",{
          allCenters:true,allocation:{kind:"跨区域分配",rows},note:input.reason.trim()
        });
        return result;
      }
      function crossCenterName(id) {
        return regionsData.find(r=>r.id===id)?.name || "—";
      }
      function crossObjectName(rule) {
        return ["集团","集团中心划转"].includes(rule.dimension)?rule.value:
          customers.find(c=>String(c.id)===String(rule.value))?.name || rule.value;
      }
      function openCustomerCenterTransfer(draft=null) {
        const source=regionsData.find(r=>r.id===(draft?.sourceId??selectedRegionId));
        if (!canTransferCustomersFromCenter(source)) return toast("无权限或来源中心未生效");
        const actor=currentUser, version=responsibilityConfigurationVersion();
        const release=activeCrossRoutes().find(r=>r.id===draft?.removeId);
        if (draft?.removeId!=null && !release) return toast("分配已变化，请刷新");
        const companies=centerCustomers(source,false);
        const groups=[...new Set(customers.filter(c=>!c.archived && c.group && baseOperatingCenter(c)===source).map(c=>c.group))];
        const options=(rows,selected)=>rows.map(([id,name])=>`<option value="${escapeHtml(String(id))}" ${String(id)===String(selected)?"selected":""}>${escapeHtml(name)}</option>`).join("");
        const targets=regionsData.filter(r=>(r!==source || draft?.editId) && crossCenterAvailable(r));
        const title=release?"解除跨区域分配":"跨区域分配";
        openModal(`<div class="modal-head"><div class="modal-title">${title}</div><button class="icon-btn close" data-close>×</button></div>
          <form id="crossForm"><div class="modal-body">
          <div class="role-note">${release?"解除后按剩余有效规则重新匹配经营责任。":"来源中心 · "+escapeHtml(source.name)+"<br>仅调整经营责任，客户所在地和组织关系保持不变。"}</div>
          <div class="form-grid">
          ${release?`<div class="form-group full"><strong>${escapeHtml(crossObjectName(release))}</strong>当前接收中心 · ${escapeHtml(crossCenterName(release.targetRegionId))}</div>`:`
          <div class="form-group"><label for="crossKind">分配对象</label><select class="input" id="crossKind"><option value="customer">客户公司</option><option value="group" ${draft?.group?"selected":""}>集团</option></select></div>
          <div class="form-group" id="crossObjects"></div>
          <div class="form-group full"><label for="crossTarget">接收中心</label><select class="input" id="crossTarget" required><option value="">请选择其他运营中心</option>${options(targets.map(r=>[r.id,r.name]),draft?.targetId)}</select></div>
          <div class="form-group" id="crossProvinceField"><label for="crossProvince">省公司负责人</label><select class="input" id="crossProvince"></select></div>
          <div class="form-group" id="crossCityField"><label for="crossReceiver">市、区县公司负责人（PM）</label><select class="input" id="crossReceiver"></select></div>
          <div class="list-sub full" id="crossTierHint"></div>`}
          <div class="form-group full"><label for="crossReason"><span class="required-marker">*</span>调整原因</label><textarea class="input" id="crossReason" required rows="3" placeholder="请说明本次经营责任调整原因">${escapeHtml(draft?.reason||"")}</textarea></div></div>
          <div class="form-error" id="crossError" role="alert"></div></div>
          <div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">下一步：核对交接</button></div></form>`);
        if (!release) {
          const objects=initial=>{
            const group=$("#crossKind").value==="group", values=initial?draft?.values||[]:[];
            $("#crossObjects").innerHTML=group?
              `<label for="crossGroup">来源中心内集团</label><select class="input" id="crossGroup" required><option value="">请选择集团</option>${options(groups.map(g=>[g,g]),values[0])}</select><span class="list-sub">后续新增客户自动继承，单独跨区指定的客户除外。</span>`:
              '<label>客户公司（可多选）</label>'+regionSelectionDropdown("crossCustomers",companies.map(c=>({value:String(c.id),label:c.name+" · "+c.level+" · "+customerOwnerName(c)})),values);
            if (!group) bindRegionSelectionDropdown("crossCustomers",refreshTiers);
          };
          const refreshTiers=()=>{
            const group=$("#crossKind").value==="group";
            const tiers=crossTiers(group,group?[]:regionSelectedValues("crossCustomers"));
            for (const [field,id,show] of [["crossProvinceField","crossProvince",tiers.province],["crossCityField","crossReceiver",tiers.city]]) {
              $("#"+field).hidden=!show;
              $("#"+id).disabled=!show;
              $("#"+id).required=show;
            }
            $("#crossTierHint").textContent=group?"分别配置两类负责人，新增客户按层级自动继承。":
              !tiers.province&&!tiers.city?"请先勾选客户公司。":"省公司默认归接收中心总监，市县公司仅可指定 PM。";
          };
          const receivers=initial=>{
            const region=targets.find(r=>r.id===Number($("#crossTarget").value));
            const pms=crossReceivers(region,"PM").map(e=>[e.code,e.name+" · PM · "+e.code]);
            const directors=crossReceivers(region,"区域总监").map(e=>["director",e.name+" · 区域总监（默认）"]);
            $("#crossProvince").innerHTML=region?options([...directors,...pms],initial?draft?.provinceCode:"director"):"<option value=''>请先选择接收中心</option>";
            const hint=!region?"请先选择接收中心":pms.length?"请选择 PM":"暂无有效 PM";
            $("#crossReceiver").innerHTML=`<option value="">${hint}</option>`+options(pms,initial?draft?.receiverCode:"");
            refreshTiers();
          };
          $("#crossKind").onchange=()=>{objects(false);receivers(false);};
          $("#crossTarget").onchange=()=>receivers(false);
          objects(true); receivers(true);
        }
        const form=$("#crossForm");
        form.onsubmit=e=>{
          e.preventDefault();
          if (form!==$("#crossForm")) return;
          const group=!release && $("#crossKind").value==="group";
          const input={actor,version,sourceId:source.id,editId:draft?.editId,group,reason:$("#crossReason").value.trim(),
            ...(release?{removeId:release.id}:{targetId:Number($("#crossTarget").value),provinceCode:$("#crossProvince").value,
              receiverCode:$("#crossReceiver").value,values:group?[$("#crossGroup").value]:regionSelectedValues("crossCustomers")})};
          const plan=transferPlan(input);
          if (!plan.ok) return $("#crossError").textContent=plan.error;
          confirmCrossTransfer(input,plan);
        };
      }
      function crossOwnerText(row) {
        return escapeHtml([crossCenterName(row.center),row.role,row.owner].join(" · "));
      }
      function confirmCrossTransfer(input,plan) {
        const blocked=plan.blocked.length;
        const label=plan.releasing?"解除分配 · "+crossObjectName(plan.releasing):
          (input.group?input.values[0]:"客户公司")+" → "+plan.target.name;
        openModal(`<div class="modal-head"><div class="modal-title">确认跨区域交接</div><button class="icon-btn close" data-close>×</button></div>
          <div class="modal-body cross-review"><strong>${escapeHtml(label)}</strong>${plan.receivers.map(text=>`<p>${escapeHtml(text)}</p>`).join("")}<p>调整原因 · ${escapeHtml(input.reason)}</p>
          ${blocked?`<div class="role-note danger-note" role="alert">请先处理未结束审批：${plan.blocked.map(a=>escapeHtml(a.code+" · "+a.type)).join("、")}</div>`:'<div class="role-note">确认后立即生效，按以下范围交接经营权限及业务。</div>'}
          ${plan.excluded.length?`<p>已单独跨区指定，不参与本次交接（${plan.excluded.length}）：${plan.excluded.map(c=>escapeHtml(c.name)).join("、")}</p>`:""}
          <div class="table-wrap"><table><thead><tr><th>客户公司</th><th>原经营责任</th><th>接收经营责任</th></tr></thead>
          <tbody>${plan.rows.map(row=>`<tr><td>${escapeHtml(row.name)}</td><td>${crossOwnerText(row.from)}</td><td>${crossOwnerText(row.to)}</td></tr>`).join("")||'<tr><td colspan="3">当前无存量客户需要交接</td></tr>'}</tbody></table></div>
          ${renderResponsibilityHandoverItems(plan.items)}<div id="crossConfirmError" role="alert"></div></div>
          <div class="modal-foot"><button class="btn" id="crossBack">返回修改</button><button class="btn btn-primary" id="crossConfirm" ${blocked?"disabled":""}>确认并立即生效</button></div>`);
        $("#crossBack").onclick=()=>openCustomerCenterTransfer(input);
        const button=$("#crossConfirm");
        button.onclick=()=>{
          if (button!==$("#crossConfirm") || blocked || button.disabled) return;
          const result=commitCrossTransfer(input,plan.signature);
          if (!result.ok) return $("#crossConfirmError").textContent=result.error;
          button.disabled=true; regionWorkspaceTab="customers";
          closeAllOverlays();renderPage();toast("分配已更新，交接 "+result.count+" 家客户");
        };
      }
      // 仅保存生效时的展示值，不以当前客户归属回填历史。
      function allocationSide(center,owner) {
        return {center, label:crossCenterName(center), owner:owner||"—"};
      }
      function allocationSnapshot() {
        const companies=new Map(), units=new Map();
        for(const c of customers.filter(c=>!c.archived)) {
          companies.set(c.id,allocationSide(regionForCompany(c)?.id,customerOwnerName(c)));
        }
        for(const o of cityOwners) {
          if(o.pm) units.set("city:"+o.id,{name:o.province+" · "+o.city,kind:"地市分配",side:allocationSide(centerForCityOwner(o)?.id??o.regionId,o.pm)});
        }
        for(const r of cityResponsibilityRules.filter(r=>r.status==="启用")) {
          const kind={"集团":"集团分配","客户公司":"客户公司分配","集团省份分流":"集团按省分流"}[r.dimension];
          if(!kind) continue;
          const province=kind==="集团按省分流";
          units.set("rule:"+r.id,{kind,name:province?r.value+" · "+r.province:crossObjectName(r),
            side:allocationSide(province?geographicCenterForProvince(r.province)?.id:r.regionId,r.pm)});
        }
        return {companies,units};
      }
      function allocationItems(customer) {
        const items=responsibilityHandoverItems([customer]);
        return Object.entries(items).map(([key,list])=>({
          label:({customers:"客户公司",people:"关键人",tasks:"任务",coverageKpis:"覆盖 KPI",projects:"项目",opportunities:"商机"})[key],
          names:list.map(item=>item.name||item.title||item.type||item.code||String(item.id))
        })).filter(section=>section.names.length);
      }
      function allocationRows(before,allowed=null) {
        const after=allocationSnapshot(), rows=[];
        const same=(a,b)=>a?.center===b?.center && a?.owner===b?.owner;
        for(const key of new Set([...before.units.keys(),...after.units.keys()])) {
          const a=before.units.get(key), b=after.units.get(key);
          if(same(a?.side,b?.side)&&a?.name===b?.name) continue;
          if(allowed&&!allowed.units.has(key)) continue;
          const unit=b||a;
          rows.push({kind:unit.kind,name:a&&b&&a.name!==b.name?a.name+" → "+b.name:unit.name,
            action:!b?"解除":!a?"分配":"调整",
            from:a?.side||allocationSide(unit.kind==="集团按省分流"?null:unit.side.center),
            to:b?.side||allocationSide(unit.kind==="集团按省分流"?null:unit.side.center)});
        }
        for(const c of customers) {
          const from=before.companies.get(c.id), to=after.companies.get(c.id);
          if(!from||!to||same(from,to)||(allowed&&!allowed.companies.has(c.id))) continue;
          rows.push({name:c.name,from,to,items:allocationItems(c)});
        }
        // 客户规则与客户实际责任同时变化时，只显示实际交接前后负责人。
        return rows.filter(r=>r.kind!=="客户公司分配"||!rows.some(x=>x.items&&x.name===r.name));
      }
      function allocationForCenter(before,reason) {
        const rows=allocationRows(before);
        const kind=reason==="客户责任分配变更"
          ? rows.find(r=>r.kind==="集团分配")?.kind||"客户公司分配"
          : reason.includes("地市")?"地市分配":reason==="集团按省分流"?reason:"区域配置变更";
        return {kind,rows};
      }
      function recordPersonnelAllocation(before,reason,effectiveAt,plans=null) {
        const allowed=plans&&{
          units:new Set(plans.map(p=>p.group.rule?"rule:"+p.group.rule.id:"city:"+p.group.owner?.id)),
          companies:new Set(plans.flatMap(p=>p.companies.map(c=>c.id)))
        };
        const rows=allocationRows(before,allowed);
        if(rows.length) cityResponsibilityChanges.unshift({status:"effective",effectiveAt,operator:currentUser.name,
          type:"人员变动",reason,allocation:{kind:"人员变动",rows}});
      }

      // 演示历史使用固定快照，不参与当前经营责任计算。
      function allocationExamples() {
        const sd=owner=>({center:701,label:"山东区域运营中心",owner});
        const js=owner=>({center:702,label:"江苏区域运营中心",owner});
        const row=(name,from,to,items=[])=>({name,from,to,items});
        const sample=(day,kind,operator,reason,rows)=>({status:"effective",effectiveAt:"2026-11-"+day+" 10:30",operator,reason,allocation:{kind,rows}});
        return [
          sample(26,"地市分配","赵磊","首次分配地市",[row("山东 · 济南",sd("—"),sd("刘经理")),row("山东 · 烟台",sd("—"),sd("刘经理"))]),
          sample(24,"客户公司分配","赵磊","重点客户指定专人维护",[
            row("华北云网集团济南分公司",sd("刘经理"),sd("陈经理"),[
              {label:"客户公司",names:["华北云网集团济南分公司"]},{label:"关键人",names:["李经理"]},
              {label:"任务",names:["客户回访"]},{label:"项目",names:["客户运营培训"]},{label:"商机",names:["管理能力提升培训"]}])]),
          sample(20,"跨区域分配","王静","调整客户经营中心",[row("华信通信集团泰安分公司",js("周经理"),sd("陈经理"))]),
          sample(18,"地市责任交接","刘经理","地市分工调整",[row("山东 · 泰安",sd("刘经理"),sd("陈经理"))]),
          sample(16,"集团分配","赵磊","集团统一跟进",[row("华北云网集团",sd("—"),sd("刘经理"))]),
          sample(12,"集团按省分流","王静","按业务责任省份接收",[row("齐鲁数科集团 · 江苏",sd("赵磊"),js("孙倩"))]),
          sample(10,"区域配置变更","王静","区域责任调整",[row("江苏 · 南京",sd("陈经理"),js("周经理"))]),
          sample("08","人员变动","王静","人员调动交接",[row("山东 · 青岛",sd("陈经理"),sd("刘经理"))])
        ];
      }
      function visibleAllocations() {
        const employee=employees.find(e=>e.code===currentUser?.employeeCode);
        if(!currentUser||!employee||currentUser.disabled||employee.status!=="在职"||employee.accountStatus==="停用")return [];
        const global=canManageGroupProvinceRoutes()||employeeHasRole(employee,"总裁");
        const managed=employeeHasRole(employee,"区域总监")?departmentsManagedBy(employee.code).map(d=>d.regionId).filter(Boolean):[];
        const pm=employeeHasRole(employee,"PM");
        const visible=side=>global||managed.includes(side.center)||(pm&&side.owner===employee.name);
        return [...cityResponsibilityChanges,...approvals,...allocationExamples()].flatMap(c=>{
          if(!c.allocation||!c.effectiveAt||!["effective","approved"].includes(c.status))return [];
          const rows=c.allocation.rows.filter(r=>visible(r.from)||visible(r.to));
          return rows.length?[{time:c.effectiveAt,kind:c.allocation.kind,operator:c.applicant||c.operator||"—",reason:c.reason||"—",rows}]:[];
        }).sort((a,b)=>b.time.localeCompare(a.time));
      }
      function filterAllocations(records,filters) {
        const {kind,center,owner,object,operator,start,end}=filters;
        return records.filter(r=>(!kind||r.kind===kind)&&(!operator||r.operator===operator)&&
          (!start||r.time.slice(0,10)>=start)&&(!end||r.time.slice(0,10)<=end)&&
          r.rows.some(item=>(!object||item.name.toLowerCase().includes(object.trim().toLowerCase()))&&
            (!owner||[item.from.owner,item.to.owner].includes(owner))&&
            (!center||[item.from.label,item.to.label].includes(center))));
      }
      function openAllocationHistory() {
        const actor=currentUser, records=visibleAllocations();
        const sides=records.flatMap(r=>r.rows.flatMap(row=>[row.from,row.to]));
        const select=(key,label,values)=>`<label>${label}<select class="input" name="${key}"><option value="">全部</option>${[...new Set(values)].filter(x=>x&&x!=="—").map(x=>`<option>${escapeHtml(x)}</option>`).join("")}</select></label>`;
        const heading='<div class="modal-head"><div class="modal-title">分配记录</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div>';
        openModal(heading+`<div class="modal-body allocation-history">
          <form id="allocationFilter">
            ${select("kind","分配类型",records.map(r=>r.kind))}
            ${select("center","区域中心",sides.map(s=>s.label))}
            <label>分配对象<input class="input" name="object" placeholder="搜索对象名称"></label>
            ${select("owner","负责人",sides.map(s=>s.owner))}
            ${select("operator","操作人",records.map(r=>r.operator))}
            <label>生效起始日<input class="input" type="date" name="start"></label>
            <label>生效截止日<input class="input" type="date" name="end"></label>
            <div><button type="submit" class="btn btn-primary">查询</button> <button type="reset" class="btn">重置</button></div>
          </form>
          <div id="allocationList"></div><div id="allocationDetail" hidden></div>
        </div>`);
        const form=$("#allocationFilter"),list=$("#allocationList"),detail=$("#allocationDetail");
        const side=s=>`<strong>${escapeHtml(s.owner)}</strong><div class="list-sub">${escapeHtml(s.label)}</div>`;
        const summary=(rows,key)=>{
          const choices=[...new Map(rows.map(r=>[side(r[key]),r[key]])).values()];
          return choices.length===1?side(choices[0]):choices.length+" 组责任";
        };
        const table=(headers,body)=>`<div class="table-wrap"><table><thead><tr>${headers.map(x=>"<th>"+x+"</th>").join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
        function display(filters={}) {
          if(currentUser!==actor)return closeOverlay();
          const matches=filterAllocations(visibleAllocations(),filters);
          const invalid=filters.start&&filters.end&&filters.start>filters.end;
          const body=matches.map((r,index)=>`<tr><td>${escapeHtml(r.time)}</td><td>${escapeHtml(r.kind)}</td>
            <td>${escapeHtml(r.rows[0].name)}${r.rows.length>1?`<div class="list-sub">等 ${r.rows.length} 项</div>`:""}</td>
            <td>${summary(r.rows,"from")}</td><td>${summary(r.rows,"to")}</td><td>${escapeHtml(r.operator)}</td>
            <td>${escapeHtml(r.reason)}</td><td><button type="button" class="link" data-allocation-detail="${index}">详情</button></td></tr>`).join("");
          list.innerHTML=body?`<p class="panel-sub">共 ${matches.length} 条 · 区域及负责人均匹配变更前后双方</p>`+
            table(["生效时间","分配类型","分配对象","原负责人 / 区域","新负责人 / 区域","操作人","变更原因","操作"],body):
            `<p class="empty">${invalid?"截止日不能早于起始日":"暂无符合条件的分配记录"}</p>`;
          list.querySelectorAll("[data-allocation-detail]").forEach(button=>button.onclick=()=>{
            const r=matches[button.dataset.allocationDetail];
            if(currentUser!==actor||!visibleAllocations().some(x=>JSON.stringify(x)===JSON.stringify(r)))return closeOverlay();
            form.hidden=list.hidden=true;
            detail.hidden=false;
            detail.innerHTML=`<button type="button" id="allocationBack" class="link">‹ 返回分配记录</button>
              <h3>${escapeHtml(r.kind)} · ${r.rows.length} 项</h3>
              <p>生效时间　${escapeHtml(r.time)}　　操作人　${escapeHtml(r.operator)}</p>
              <p>变更原因　${escapeHtml(r.reason)}</p>`+
              table(["分配对象","原负责人 / 区域","新负责人 / 区域","交接明细"],r.rows.map(row=>
                `<tr><td>${escapeHtml(row.name)}${row.action?`<div class="list-sub">${row.action}</div>`:""}</td><td>${side(row.from)}</td><td>${side(row.to)}</td><td>${
                  row.items?.map(group=>`<div><strong>${group.label}（${group.names.length}）</strong> ${group.names.map(x=>escapeHtml(String(x))).join("、")}</div>`).join("")||"—"}</td></tr>`).join(""));
            $("#allocationBack").onclick=()=>{detail.hidden=true;form.hidden=list.hidden=false;button.focus();};
            $("#allocationBack").focus();
          });
        }
        form.onsubmit=e=>{e.preventDefault();display(Object.fromEntries(new FormData(form)));};
        form.onreset=()=>display();
        display();
      }
