      let pendingAmountConfirmationFiles = [];
      let pendingPaymentVoucherFiles = [];
      function amountConfirmationFileKind(file) {
        const name = String(file?.name || "").toLowerCase();
        if (/\.(jpg|jpeg|png|gif|webp)$/.test(name)) return "image";
        if (/\.(mp4|mov|webm)$/.test(name)) return "video";
        return "document";
      }
      function amountConfirmationAttachmentsHtml() {
        if (!pendingAmountConfirmationFiles.length) return '<span class="panel-sub">未选择附件</span>';
        return pendingAmountConfirmationFiles.map((file) => `<span class="tag">${escapeHtml(file.name)}</span>`).join(" ");
      }
      function refreshAmountConfirmationDifferenceFields(project) {
        const host = $("#projectAmountConfirmationDifferenceFields");
        const amountInput = $("#projectFinalProjectAmount");
        if (!host || !amountInput) return;
        const amount = parseWanMoney(amountInput.value.trim() || "");
        const reference = projectAmountConfirmationReference(project);
        const finalSettlementAmount = projectSettlementAmountFromFinalProjectAmount(project, amount);
        const settlementHost = $("#projectFinalSettlementAmountPreview");
        if (settlementHost) settlementHost.textContent = finalSettlementAmount == null ? "—" : formatProjectAmount(finalSettlementAmount);
        const differs = Number.isFinite(amount) && round2(amount) !== round2(reference.projectAmount);
        host.classList.toggle("hidden", !differs);
        const submit = $("#projectAmountConfirmationForm button[type=submit]");
        if (submit) submit.textContent = differs && !approvalDirect() ? "提交审批" : "确认金额";
      }
      function openProjectExpenseApproval(projectId) {
        const project = projectById(projectId);
        if (!project || !canRequestProjectExpense(project)) return toast("项目报销申请暂未开放");
        currentPage = "approvals";
        approvalView = "mine";
        renderNav();
        renderPage();
        openApprovalCreate({ initialTemplateKey: "project-expense", initialProjectId: projectId });
      }
      function bindProjectEvents() {
        bindProjectFinanceEvents();
        document.querySelectorAll("[data-project-expense]").forEach((button) => {
          button.onclick = () => openProjectExpenseApproval(button.dataset.projectExpense);
        });
        document.querySelectorAll("[data-project-payment]").forEach((button) => {
          button.onclick = () => openProjectPaymentModal(button.dataset.projectPayment);
        });
        document.querySelectorAll("[data-project-payment-tab]").forEach((button) => {
          button.onclick = () => {
            projectPaymentTab = button.dataset.projectPaymentTab === "completed" ? "completed" : "pending";
            renderPage();
          };
        });
        const quickPaymentRegister = $("#projectPaymentQuickRegister");
        if (quickPaymentRegister) quickPaymentRegister.onclick = openProjectPaymentQuickRegister;
        document.querySelectorAll("[data-project-open]").forEach((button) => {
          button.onclick = () => {
            clearProjectMaterialResults();
            selectedProjectId = button.dataset.projectOpen;
            resetProjectHistoryPagination(selectedProjectId);
            projectDetailTab = "basic";
            currentPage = "project-detail";
            window.history.replaceState(null, "", "#project-detail");
            renderPage();
          };
        });
        const backToProjects = $("#backToProjects");
        if (backToProjects)
          backToProjects.onclick = () => {
            clearProjectMaterialResults();
            resetProjectHistoryPagination();
            currentPage = "projects";
            window.history.replaceState(null, "", "#projects");
            renderPage();
          };
        document.querySelectorAll("[data-project-tab]").forEach((button) => {
          button.onclick = () => {
            projectDetailTab = button.dataset.projectTab;
            renderPage();
          };
        });
        document
          .querySelectorAll("[data-project-history-page]")
          .forEach((button) => {
            button.onclick = () => {
              const kind = button.dataset.projectHistoryKind;
              if (!kind || !(kind in projectHistoryPagination)) return;
              projectHistoryPagination[kind] = Number(
                button.dataset.projectHistoryPage,
              );
              renderPage();
            };
          });
        document
          .querySelectorAll("[data-project-history-direction]")
          .forEach((button) => {
            button.onclick = () => {
              const kind = button.dataset.projectHistoryKind;
              if (!kind || !(kind in projectHistoryPagination)) return;
              projectHistoryPagination[kind] +=
                button.dataset.projectHistoryDirection === "next" ? 1 : -1;
              renderPage();
            };
          });
        document
          .querySelectorAll("[data-project-confirm-delivery]")
          .forEach((button) => {
            button.onclick = () => openProjectDeliveryModal();
          });
        document
          .querySelectorAll("[data-project-amount-confirm]")
          .forEach((button) => {
            button.onclick = () => openProjectAmountConfirmationModal();
          });
        document.querySelectorAll("[data-project-cancel-open]").forEach((button) => {
          button.onclick = () => openProjectCancelModal();
        });
        document.querySelectorAll("[data-project-terminate-open]").forEach((button) => {
          button.onclick = () => openProjectTerminationModal();
        });
        document.querySelectorAll("[data-project-delete]").forEach((button) => {
          button.onclick = () => openProjectDeleteModal(button.dataset.projectDelete);
        });
        document.querySelectorAll("[data-project-supplement]").forEach((button) => {
          button.onclick = () => {
            projectDetailTab = "materials";
            renderPage();
            const target = document.querySelector(
              "[data-material-supplement-target]",
            );
            if (target) {
              target.focus({ preventScroll: true });
              target.scrollIntoView({ block: "center", behavior: "smooth" });
            }
          };
        });
        document.querySelectorAll("[data-material-add]").forEach((button) => {
          button.onclick = () => {
            const input = $("#materialAddInput");
            if (!input) return;
            input.dataset.category = button.dataset.materialAdd;
            input.value = "";
            input.click();
          };
        });
        document.querySelectorAll("[data-material-delete]").forEach((button) => {
          button.onclick = () =>
            openProjectMaterialDeleteModal(button.dataset.materialDelete);
        });
        document.querySelectorAll("[data-material-replace]").forEach((button) => {
          button.onclick = () => {
            const input = $("#materialReplaceInput");
            if (!input) return;
            input.dataset.fileId = button.dataset.materialReplace;
            input.value = "";
            input.click();
          };
        });
        const materialAddInput = $("#materialAddInput");
        if (materialAddInput)
          materialAddInput.onchange = () => {
            const category = materialAddInput.dataset.category;
            if (!category) return;
            handleMaterialAdd(category, materialAddInput.files);
          };
        const materialReplaceInput = $("#materialReplaceInput");
        if (materialReplaceInput)
          materialReplaceInput.onchange = () => {
            const fileId = materialReplaceInput.dataset.fileId;
            if (!fileId || !materialReplaceInput.files?.length) return;
            handleMaterialReplace(fileId, materialReplaceInput.files[0]);
          };
        document.querySelectorAll("[data-satisfaction-save]").forEach((button) => {
          button.onclick = () => handleSatisfactionSave();
        });
        const readProjectFilters = () => ({
          id: $("#projectId")?.value.trim() || "",
          name: $("#projectName")?.value.trim() || "",
          type: $("#projectType")?.value || "",
          stage: $("#projectStage")?.value || "",
          todo: $("#projectTodo")?.value || "",
          customer: $("#projectCustomer")?.value || "",
          area: $("#projectArea")?.value || "",
          owner: $("#projectOwner")?.value || "",
          startFrom: $("#projectStartFrom")?.value || "",
          endTo: $("#projectEndTo")?.value || "",
        });
        const applyProjectFilters = (
          filters = readProjectFilters(),
          resetPage = true,
        ) => {
          const {
            id,
            name,
            type,
            stage,
            todo,
            customer,
            area,
            owner,
            startFrom,
            endTo,
          } = filters;
          const idKeyword = id.toLowerCase();
          const nameKeyword = name.toLowerCase();
          document
            .querySelectorAll("#projectBody tr[data-project-row]")
            .forEach((row) => {
              const todos = row.dataset.todos
                ? row.dataset.todos.split("|")
                : [];
              const visible =
                (!idKeyword ||
                  row.dataset.id.toLowerCase().includes(idKeyword)) &&
                (!nameKeyword || row.dataset.name.includes(nameKeyword)) &&
                (!type || row.dataset.type === type) &&
                (!stage || row.dataset.stage === stage) &&
                (!todo || todos.includes(todo)) &&
                (!customer || row.dataset.projectCustomer === customer) &&
                (!area || row.dataset.area === area) &&
                (!owner || row.dataset.owner === owner) &&
                (!startFrom || row.dataset.start >= startFrom) &&
                (!endTo || row.dataset.end <= endTo);
              row.classList.toggle("hidden", !visible);
            });
          refreshUnifiedTablePagination("m11-projects", resetPage);
        };
        const storeActiveDirectorProjectFilters = (apply) => {
          if (currentUser?.role !== "director") return;
          const filters = readProjectFilters();
          const state = activeDirectorProjectListFilters();
          state.draft = { ...filters };
          if (apply) state.applied = { ...filters };
        };
        document.querySelectorAll("[data-project-list-tab]").forEach((button) => {
          button.onclick = () => {
            const targetTab = button.dataset.projectListTab;
            if (
              currentUser?.role !== "director" ||
              !["mine", "all"].includes(targetTab) ||
              targetTab === projectListTab
            )
              return;
            storeActiveDirectorProjectFilters(false);
            projectListTab = targetTab;
            const paginationState = unifiedTablePaginationStates["m11-projects"];
            if (paginationState) paginationState.page = 1;
            renderPage();
          };
        });
        if ($("#queryProjectFilters"))
          $("#queryProjectFilters").onclick = () => {
            storeActiveDirectorProjectFilters(true);
            applyProjectFilters();
          };
        ["#projectId", "#projectName"].forEach((selector) => {
          const el = $(selector);
          if (el)
            el.onkeydown = (event) => {
              if (event.key === "Enter") {
                storeActiveDirectorProjectFilters(true);
                applyProjectFilters();
              }
            };
        });
        if ($("#resetProjectFilters"))
          $("#resetProjectFilters").onclick = () => {
            if (currentUser?.role === "director") {
              const state = activeDirectorProjectListFilters();
              state.draft = createProjectListFilters();
              state.applied = createProjectListFilters();
            }
            [
              "#projectId",
              "#projectName",
              "#projectType",
              "#projectStage",
              "#projectTodo",
              "#projectCustomer",
              "#projectArea",
              "#projectOwner",
              "#projectStartFrom",
              "#projectEndTo",
            ].forEach((selector) => {
              const element = $(selector);
              if (element) element.value = "";
            });
            applyProjectFilters();
          };
        if (currentUser?.role === "director")
          applyProjectFilters(activeDirectorProjectListFilters().applied, false);
      }
      function nextProjectPackageId() {
        const year = DEMO_TODAY.slice(0, 4);
        const prefix = `CGB${year}`;
        const seqs = projectPackages
          .filter((pkg) => pkg.id.startsWith(prefix))
          .map((pkg) => Number(pkg.id.slice(prefix.length)));
        return `${prefix}${String((seqs.length ? Math.max(...seqs) : 0) + 1).padStart(6, "0")}`;
      }
      function nextPlatformCompanyId() {
        const seqs = platformCompanies.map((company) =>
          Number(company.id.replace(/^PT/, "")),
        );
        return `PT${String((seqs.length ? Math.max(...seqs) : 0) + 1).padStart(6, "0")}`;
      }
      function packageDirectionInputValue(value) {
        if (value === null || value === undefined || value === "") return "";
        return Number(value).toFixed(2);
      }
      function packageDirectionRowHtml(direction = {}) {
        const taxRate = projectDirectionTaxRate(direction);
        return (
          `<div class="package-direction-row" data-price-basis="untaxed" data-course-id="${escapeHtml(direction.directionId || "")}">` +
          '<label class="package-direction-field package-direction-name-field"><span class="form-label"><span class="required-marker" aria-hidden="true">*</span>课程方向一句话介绍</span>' +
          `<input class="input package-direction-name" data-pkg-dir-intro value="${direction.intro || ""}" placeholder="一句话课程介绍" required></label>` +
          '<label class="package-direction-field package-direction-untaxed-field"><span class="form-label"><span class="required-marker" aria-hidden="true">*</span>不含税报价（元/天）</span>' +
          `<input class="input package-direction-price" type="number" min="0.01" step="0.01" data-pkg-dir-untaxed value="${packageDirectionInputValue(direction.untaxedPrice)}" placeholder="请输入不含税报价" required></label>` +
          '<label class="package-direction-field package-direction-tax-rate-field"><span class="form-label"><span class="required-marker" aria-hidden="true">*</span>税率（%）</span>' +
          `<input class="input package-direction-price" type="number" min="0" max="100" step="0.01" data-pkg-dir-tax-rate value="${packageDirectionInputValue(taxRate)}" placeholder="请输入税率" required></label>` +
          '<label class="package-direction-field package-direction-taxed-field"><span class="form-label"><span class="required-marker" aria-hidden="true">*</span>含税报价（元/天）</span>' +
          `<input class="input package-direction-price" type="number" min="0.01" step="0.01" data-pkg-dir-taxed value="${packageDirectionInputValue(direction.taxedPrice)}" placeholder="请输入含税报价" required></label>` +
          '<button class="icon-btn package-direction-remove" type="button" data-pkg-dir-remove title="移除该课程方向" aria-label="移除该课程方向">×</button></div>'
        );
      }
      function packageDirectionNumber(input, money = false) {
        if (!input || input.value.trim() === "") return null;
        const value = money ? parseYuanMoney(input.value) : Number(input.value);
        return Number.isFinite(value) ? value : null;
      }
      function recalculatePackageDirection(row, source) {
        const untaxedInput = row.querySelector("[data-pkg-dir-untaxed]");
        const taxRateInput = row.querySelector("[data-pkg-dir-tax-rate]");
        const taxedInput = row.querySelector("[data-pkg-dir-taxed]");
        if (source === "untaxed" || source === "taxed")
          row.dataset.priceBasis = source;
        const taxRate = packageDirectionNumber(taxRateInput);
        if (taxRate === null || taxRate < 0 || taxRate > 100) return;
        const basis = row.dataset.priceBasis || "untaxed";
        if (basis === "taxed") {
          const taxed = packageDirectionNumber(taxedInput, true);
          if (taxed === null || taxed <= 0) return;
          untaxedInput.value = round2(taxed / (1 + taxRate / 100)).toFixed(2);
          return;
        }
        const untaxed = packageDirectionNumber(untaxedInput, true);
        if (untaxed === null || untaxed <= 0) return;
        taxedInput.value = round2(untaxed * (1 + taxRate / 100)).toFixed(2);
      }
      function normalizePackageDirectionInput(row, input, source) {
        const value = packageDirectionNumber(input, source !== "taxRate" && source === (row.dataset.priceBasis || "untaxed"));
        if (value !== null) input.value = round2(value).toFixed(2);
        recalculatePackageDirection(row, source === "taxRate" ? source : null);
      }
      function bindPackageDirectionInputs(row) {
        const fields = [
          [row.querySelector("[data-pkg-dir-untaxed]"), "untaxed"],
          [row.querySelector("[data-pkg-dir-tax-rate]"), "taxRate"],
          [row.querySelector("[data-pkg-dir-taxed]"), "taxed"],
        ];
        fields.forEach(([input, source]) => {
          input.oninput = () => recalculatePackageDirection(row, source);
          input.onblur = () => normalizePackageDirectionInput(row, input, source);
        });
      }
      function packageDirectionData(row) {
        const directionId = row.dataset.courseId || `COURSE-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const untaxedInput = row.querySelector("[data-pkg-dir-untaxed]");
        const taxRateInput = row.querySelector("[data-pkg-dir-tax-rate]");
        const taxedInput = row.querySelector("[data-pkg-dir-taxed]");
        const basis = row.dataset.priceBasis || "untaxed";
        const rawUntaxedPrice = packageDirectionNumber(untaxedInput, basis === "untaxed");
        const rawTaxRate = packageDirectionNumber(taxRateInput);
        const rawTaxedPrice = packageDirectionNumber(taxedInput, basis === "taxed");
        if (rawUntaxedPrice === null || rawUntaxedPrice <= 0) {
          untaxedInput.reportValidity();
          return null;
        }
        if (rawTaxRate === null || rawTaxRate < 0 || rawTaxRate > 100) {
          taxRateInput.reportValidity();
          return null;
        }
        if (rawTaxedPrice === null || rawTaxedPrice <= 0) {
          taxedInput.reportValidity();
          return null;
        }
        const untaxedPrice = round2(rawUntaxedPrice);
        const taxRate = round2(rawTaxRate);
        const taxedPrice = round2(rawTaxedPrice);
        const expected =
          basis === "taxed"
            ? round2(taxedPrice / (1 + taxRate / 100))
            : round2(untaxedPrice * (1 + taxRate / 100));
        const actual = basis === "taxed" ? untaxedPrice : taxedPrice;
        if (actual !== expected) {
          return null;
        }
        return {
          directionId,
          intro: row.querySelector("[data-pkg-dir-intro]").value.trim(),
          untaxedPrice,
          taxRate,
          taxedPrice,
        };
      }
      function openPackageForm(packageId) {
        if (!hasOperationPermission("packages.manage")) return;
        const editing = packageId
          ? projectPackages.find((pkg) => pkg.id === packageId)
          : null;
        if (packageId && (!editing || projectPackageStatus(editing) === "已到期")) return;
        const account = currentUser;
        const title = editing ? "编辑采购包" : "新增采购包";
        const directionsHtml = (editing
          ? editing.directions
          : [{ intro: "", untaxedPrice: "", taxedPrice: "" }]
        )
          .map(packageDirectionRowHtml)
          .join("");
        openModal(
          `<div class="modal-head project-modal-head"><div class="modal-title">${title}</div>` +
            '<button class="icon-btn close" data-close>×</button></div>' +
            '<form id="packageForm" class="project-config-form"><div class="modal-body project-modal-body"><div class="form-grid">' +
            `<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>采购包名称</label><input class="input" id="pkgName" value="${editing?.name || ""}" required></div>` +
            `<div class="form-group"><label class="form-label">采购包编号</label><input class="input" value="${editing ? editing.id : "保存后自动生成"}" disabled></div>` +
            `<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>有效期起</label><input class="input" id="pkgValidFrom" type="date" value="${editing?.validFrom || ""}" required></div>` +
            `<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>有效期止</label><input class="input" id="pkgValidTo" type="date" value="${editing?.validTo || ""}" required></div>` +
            '</div><div class="section-title">课程方向</div>' +
            `<div id="packageDirections">${directionsHtml}</div>` +
            '<button class="btn project-direction-add" type="button" id="addPackageDirection">添加课程方向</button>' +
            '</div><div class="modal-foot project-modal-foot">' +
            '<button class="btn" type="button" data-close>取消</button>' +
            '<button class="btn btn-primary" type="submit">保存</button>' +
            '</div></form>',
        );
        const bindDirectionRemove = () => {
          document
            .querySelectorAll("#packageDirections .package-direction-row")
            .forEach((row) => {
              bindPackageDirectionInputs(row);
              const button = row.querySelector("[data-pkg-dir-remove]");
              button.onclick = () => {
                const rows = document.querySelectorAll(
                  "#packageDirections .package-direction-row",
                );
                if (rows.length <= 1) return;
                button.closest(".package-direction-row").remove();
              };
            });
        };
        bindDirectionRemove();
        $("#addPackageDirection").onclick = () => {
          $("#packageDirections").insertAdjacentHTML(
            "beforeend",
            packageDirectionRowHtml(),
          );
          bindDirectionRemove();
        };
        $("#packageForm").onsubmit = (event) => {
          event.preventDefault();
          if (currentUser !== account || !hasOperationPermission("packages.manage") || (editing && projectPackageStatus(editing) === "已到期")) return;
          const directions = [
            ...document.querySelectorAll(
              "#packageDirections .package-direction-row",
            ),
          ].map(packageDirectionData);
          if (directions.some((direction) => direction === null)) return;
          const data = {
            name: $("#pkgName").value.trim(),
            validFrom: $("#pkgValidFrom").value,
            validTo: $("#pkgValidTo").value,
            directions,
          };
          if (editing) {
            Object.assign(editing, data, { lastEditedAt: projectNow() });
          } else {
            projectPackages.push({
              id: nextProjectPackageId(),
              status: "正常",
              createdAt: projectNow(),
              lastEditedAt: "",
              ...data,
            });
          }
          closeOverlay();
          renderPage();
        };
      }
      function openCompanyForm(companyId) {
        if (!hasOperationPermission("platform-companies.manage")) return;
        const editing = companyId
          ? platformCompanies.find((company) => company.id === companyId)
          : null;
        if (companyId && !editing) return;
        const actor = currentUser;
        const title = editing ? "编辑平台公司" : "新增平台公司";
        openModal(
          `<div class="modal-head project-modal-head"><div class="modal-title">${title}</div>` +
            '<button class="icon-btn close" data-close>×</button></div>' +
            '<form id="companyForm" class="project-config-form" novalidate><div class="modal-body project-modal-body"><div class="form-grid">' +
            `<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>平台公司名称</label><input class="input" id="companyName" value="${escapeHtml(editing?.name || "")}" required></div>` +
            `<div class="form-group"><label class="form-label">平台公司编号</label><input class="input" value="${editing ? editing.id : "保存后自动生成"}" disabled></div>` +
            `<div class="form-group full"><label class="form-label">统一社会信用代码</label><input class="input" id="companyCreditCode" maxlength="18" pattern="[0-9A-HJ-NPQRTUWXY]{18}" value="${escapeHtml(editing?.creditCode || "")}"></div>` +
            `<div class="form-group"><label class="form-label">管理费比例（%）</label><input class="input" id="companyFeeRate" type="number" min="0" max="100" step="0.01" value="${editing?.managementFeeRate ?? ""}"></div>` +
            `<div class="form-group"><label class="form-label">合作课酬（元/天）</label><input class="input" id="companyPay" type="number" min="0" step="0.01" value="${editing?.cooperationPay ?? ""}"></div>` +
            '<div class="form-group full"><div class="field-help">管理费比例和合作课酬至少填写一项，可同时填写。</div></div>' +
            `<div class="form-group full"><label class="form-label" for="companyRemarks">备注</label><textarea class="input" id="companyRemarks" rows="2">${escapeHtml(editing?.remarks || "")}</textarea></div>` +
            '</div></div><div class="modal-foot project-modal-foot">' +
            '<button class="btn" type="button" data-close>取消</button>' +
            '<button class="btn btn-primary" type="submit">保存</button>' +
            '</div></form>',
        );
        const creditInput = $("#companyCreditCode");
        creditInput.oninput = () => {
          creditInput.value = creditInput.value.toUpperCase();
          creditInput.setCustomValidity("");
        };
        creditInput.oninvalid = () => {
          if (creditInput.validity.patternMismatch)
            creditInput.setCustomValidity(
              "统一社会信用代码需为 18 位标准格式",
            );
        };
        const form = $("#companyForm");
        const nameInput = $("#companyName");
        const feeInput = $("#companyFeeRate");
        const payInput = $("#companyPay");
        [nameInput, feeInput, payInput].forEach(input => { input.oninput = () => {
          [nameInput, feeInput, payInput].forEach(field => field.setCustomValidity(""));
        }; });
        form.onsubmit = (event) => {
          event.preventDefault();
          if (currentUser !== actor || !hasOperationPermission("platform-companies.manage") || form !== $("#companyForm") || (editing && platformCompanies.find(company => company.id === companyId) !== editing)) return;
          [nameInput, feeInput, payInput].forEach(input => input.setCustomValidity(""));
          const invalid = (input, message) => { input.setCustomValidity(message); input.reportValidity(); };
          if (!nameInput.value.trim()) return invalid(nameInput, "请填写平台公司名称");
          const fee = feeInput.value.trim();
          const pay = payInput.value.trim();
          const feeMessage = "管理费比例须为0～100，最多两位小数";
          const payMessage = "合作课酬须大于等于0，最多6位整数、最多两位小数";
          if (feeInput.validity.badInput || (fee && !platformCompanyFeeValid(fee, "managementFeeRate"))) return invalid(feeInput, feeMessage);
          if (payInput.validity.badInput || (pay && !platformCompanyFeeValid(pay, "cooperationPay"))) return invalid(payInput, payMessage);
          if (!fee && !pay) return invalid(feeInput, "管理费比例和合作课酬至少填写一项");
          const creditCode = creditInput.value.trim().toUpperCase();
          creditInput.value = creditCode;
          creditInput.setCustomValidity("");
          if (
            creditCode &&
            !/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(creditCode)
          ) {
            creditInput.setCustomValidity(
              "统一社会信用代码需为 18 位标准格式",
            );
            creditInput.reportValidity();
            return;
          }
          const duplicate = platformCompanies.some(
            (company) =>
              company !== editing &&
              company.creditCode &&
              company.creditCode.toUpperCase() === creditCode,
          );
          if (creditCode && duplicate) {
            creditInput.setCustomValidity(
              "统一社会信用代码已存在，请核对后重试",
            );
            creditInput.reportValidity();
            return;
          }
          const data = {
            name: nameInput.value.trim(),
            creditCode,
            managementFeeRate: fee === "" ? null : Number(fee),
            cooperationPay: pay === "" ? null : Number(pay),
            remarks: $("#companyRemarks").value.trim(),
          };
          if (editing) {
            Object.assign(editing, data);
          } else {
            platformCompanies.push({
              id: nextPlatformCompanyId(),
              status: "正常",
              ...data,
            });
          }
          closeOverlay();
          renderPage();
        };
      }
      function openPackageDetail(packageId) {
        if (!hasOperationPermission("packages.view")) return;
        const pkg = scopedProjectPackages().find((item) => item.id === packageId);
        if (!pkg) return;
        openDrawer(projectPackageDetailHtml(pkg));
      }
      function openConfigStatusConfirm(kind, id, action) {
        if (!hasOperationPermission(`${kind}.manage`)) return;
        const isPackage = kind === "packages";
        const collection = isPackage ? projectPackages : platformCompanies;
        const item = collection.find((entry) => entry.id === id);
        if (!item || (isPackage && projectPackageStatus(item) === "已到期")) return;
        const account = currentUser;
        const label = isPackage ? "采购包" : "平台公司";
        const isStop = action === "stop";
        const title = isStop ? `确认停用${label}` : `确认恢复${label}`;
        const body = isStop
          ? "停用后将退出新项目候选，已有项目继续使用已保存快照。"
          : "恢复后将按当前状态和有效期重新进入项目候选。";
        openModal(
          `<div class="modal-head project-modal-head"><div class="modal-title">${title}</div>` +
            '<button class="icon-btn close" data-close>×</button></div>' +
            `<div class="modal-body project-modal-body"><div class="role-note">${body}</div></div>` +
            '<div class="modal-foot project-modal-foot">' +
            '<button class="btn" type="button" data-close>取消</button>' +
            '<button class="btn btn-primary" id="confirmConfigStatus">确认</button>' +
            "</div>",
        );
        $("#confirmConfigStatus").onclick = () => {
          if (currentUser !== account || !hasOperationPermission(`${kind}.manage`) || (isPackage && projectPackageStatus(item) === "已到期")) return;
          item.status = isStop ? "停用" : "正常";
          closeOverlay();
          renderPage();
        };
      }
      function dispatchConfigAction(action, id) {
        const handlers = {
          "add-package": () => openPackageForm(null),
          "view-package": () => openPackageDetail(id),
          "edit-package": () => openPackageForm(id),
          "stop-package": () => openConfigStatusConfirm("packages", id, "stop"),
          "restore-package": () => openConfigStatusConfirm("packages", id, "restore"),
          "add-company": () => openCompanyForm(null),
          "edit-company": () => openCompanyForm(id),
          "stop-company": () => openConfigStatusConfirm("platform-companies", id, "stop"),
          "restore-company": () => openConfigStatusConfirm("platform-companies", id, "restore"),
        };
        if (handlers[action]) handlers[action]();
      }
      function bindProjectConfigEvents() {
        bindProjectFrameworkEvents();
        document.querySelectorAll("[data-config-action]").forEach((button) => {
          button.onclick = () =>
            dispatchConfigAction(button.dataset.configAction, button.dataset.configId);
        });
        const applyProjectPackageFilters = () => {
          const id =
            $("#projectPackageIdFilter")?.value.trim().toUpperCase() || "";
          const name =
            $("#projectPackageNameFilter")?.value.trim().toLowerCase() || "";
          const status = $("#projectPackageStatusFilter")?.value || "";
          const createdFrom =
            $("#projectPackageCreatedFromFilter")?.value || "";
          const createdTo =
            $("#projectPackageCreatedToFilter")?.value || "";
          const editedFrom =
            $("#projectPackageEditedFromFilter")?.value || "";
          const editedTo =
            $("#projectPackageEditedToFilter")?.value || "";
          const rows = [
            ...document.querySelectorAll("[data-project-package-row]"),
          ];
          let matched = 0;
          rows.forEach((row) => {
            const createdDate = row.dataset.packageCreatedDate;
            const editedDate = row.dataset.packageEditedDate;
            const visible =
              (!id || row.dataset.packageId === id) &&
              (!name || row.dataset.packageName.includes(name)) &&
              (!status || row.dataset.packageStatus === status) &&
              (!createdFrom ||
                (createdDate && createdDate >= createdFrom)) &&
              (!createdTo || (createdDate && createdDate <= createdTo)) &&
              (!editedFrom || (editedDate && editedDate >= editedFrom)) &&
              (!editedTo || (editedDate && editedDate <= editedTo));
            row.classList.toggle("hidden", !visible);
            if (visible) matched += 1;
          });
          const empty = $("#projectPackageFilterEmpty");
          if (empty) empty.style.display = rows.length && !matched ? "" : "none";
          refreshUnifiedTablePagination("m11-packages", true);
        };
        const applyPackageButton = $("#applyProjectPackageFilters");
        if (applyPackageButton)
          applyPackageButton.onclick = applyProjectPackageFilters;
        const resetPackageButton = $("#resetProjectPackageFilters");
        if (resetPackageButton)
          resetPackageButton.onclick = () => {
            [
              "#projectPackageIdFilter",
              "#projectPackageNameFilter",
              "#projectPackageStatusFilter",
              "#projectPackageCreatedFromFilter",
              "#projectPackageCreatedToFilter",
              "#projectPackageEditedFromFilter",
              "#projectPackageEditedToFilter",
            ].forEach((selector) => {
              const element = $(selector);
              if (element) element.value = "";
            });
            applyProjectPackageFilters();
          };
        const applyPlatformCompanyFilters = () => {
          const id =
            $("#platformCompanyIdFilter")?.value.trim().toUpperCase() || "";
          const name =
            $("#platformCompanyNameFilter")?.value.trim().toLowerCase() || "";
          const creditCode =
            $("#platformCompanyCreditFilter")?.value.trim().toUpperCase() || "";
          const status = $("#platformCompanyStatusFilter")?.value || "";
          const rows = [
            ...document.querySelectorAll("[data-platform-company-row]"),
          ];
          let matched = 0;
          rows.forEach((row) => {
            const visible =
              (!id || row.dataset.companyId === id) &&
              (!name || row.dataset.companyName.includes(name)) &&
              (!creditCode || row.dataset.companyCredit === creditCode) &&
              (!status || row.dataset.companyStatus === status);
            row.classList.toggle("hidden", !visible);
            if (visible) matched += 1;
          });
          const empty = $("#platformCompanyFilterEmpty");
          if (empty) empty.style.display = rows.length && !matched ? "" : "none";
          refreshUnifiedTablePagination("m11-platform-companies", true);
        };
        const applyButton = $("#applyPlatformCompanyFilters");
        if (applyButton) applyButton.onclick = applyPlatformCompanyFilters;
        const resetButton = $("#resetPlatformCompanyFilters");
        if (resetButton)
          resetButton.onclick = () => {
            [
              "#platformCompanyIdFilter",
              "#platformCompanyNameFilter",
              "#platformCompanyCreditFilter",
              "#platformCompanyStatusFilter",
            ].forEach((selector) => {
              const element = $(selector);
              if (element) element.value = "";
            });
            applyPlatformCompanyFilters();
          };
      }
      function nextProjectIdForYear(year) {
        const prefix = `XM${year}`;
        const seqs = projects
          .filter((project) => project.id.startsWith(prefix))
          .map((project) => Number(project.id.slice(prefix.length)))
          .filter(Number.isFinite);
        return `${prefix}${String((seqs.length ? Math.max(...seqs) : 0) + 1).padStart(6, "0")}`;
      }
      function nextProjectId() {
        return nextProjectIdForYear(DEMO_TODAY.slice(0, 4));
      }
      function projectNow() {
        const n = new Date();
        const p = (x) => String(x).padStart(2, "0");
        return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())} ${p(n.getHours())}:${p(n.getMinutes())}:${p(n.getSeconds())}`;
      }
      function createProjectHistoryEvent(project, title, options = {}) {
        return {
          project,
          title,
          categories: [],
          changes: [],
          summaries: [],
          facts: [],
          operator: options.operator || currentUser?.name || "未填写",
          time: normalizedProjectHistoryTime(options.time || projectNow()),
          reason: options.reason || "",
        };
      }
      function appendProjectHistoryCategory(event, category) {
        if (!event || !category || event.categories.includes(category)) return;
        event.categories.push(category);
        event.categories.sort(
          (left, right) =>
            PROJECT_HISTORY_CATEGORY_ORDER.indexOf(left) -
            PROJECT_HISTORY_CATEGORY_ORDER.indexOf(right),
        );
      }
      function appendProjectHistoryChange(
        event,
        field,
        before,
        after,
        category = projectHistoryCategory(field),
      ) {
        if (!event || before === after) return;
        appendProjectHistoryCategory(event, category);
        event.changes.push({ category, field, before, after });
      }
      function appendProjectHistorySummary(event, summary, category) {
        if (!event || !summary) return;
        appendProjectHistoryCategory(event, category);
        event.summaries.push(summary);
      }
      function appendProjectHistoryFact(event, label, value) {
        if (!event || !label || value === undefined || value === null || value === "")
          return;
        event.facts.push({ label, value });
      }
      function commitProjectHistoryEvent(event) {
        if (
          !event?.project ||
          (!event.changes.length && !event.summaries.length && !event.facts.length)
        )
          return false;
        if (!Array.isArray(event.project.changeHistory))
          event.project.changeHistory = [];
        event.project.changeHistory.push({
          title: event.title,
          categories: event.categories,
          changes: event.changes,
          summaries: event.summaries,
          facts: event.facts,
          operator: event.operator,
          time: event.time,
          reason: event.reason,
        });
        return true;
      }
      function projectLifecycleEventDetails(project, fromStage, toStage) {
        if (fromStage === "已立项" && toStage === "进行中")
          return {
            title: "项目自动开始",
            operator: "系统",
            time: project.startTime,
            summary: "到达项目开始时间",
          };
        if (fromStage === "进行中" && toStage === "已交付") {
          if (project.type === "AI软件项目")
            return {
              title: "确认项目交付",
              operator: project.deliveryConfirmedBy || currentUser?.name || "未填写",
              time: project.deliveryConfirmedAt || projectNow(),
              summary: "项目负责人或有权代操作人确认交付",
            };
          return {
            title: "培训项目自动交付",
            operator: "系统",
            time: project.endTime,
            summary: "到达培训项目结束时间",
          };
        }
        return {
          title: "项目自动完成",
          operator: "系统",
          time: project.completionPrerequisitesCompletedAt || projectNow(),
          summary: "必填资料、项目满意度、适用人员满意度及金额确认全部完成",
        };
      }
      function recordProjectLifecycleChange(
        project,
        fromStage,
        toStage,
        activeEvent = null,
        effectiveTime = "",
      ) {
        const details = projectLifecycleEventDetails(project, fromStage, toStage);
        const mergeIntoActive = Boolean(activeEvent);
        const event = mergeIntoActive
          ? activeEvent
          : createProjectHistoryEvent(project, details.title, {
              operator: details.operator,
              time: effectiveTime || details.time,
            });
        appendProjectHistoryChange(
          event,
          "项目状态",
          fromStage,
          toStage,
          "状态变更",
        );
        appendProjectHistoryFact(event, "触发摘要", details.summary);
        if (!mergeIntoActive) commitProjectHistoryEvent(event);
      }
      function pruneProjectStaffScores(project) {
        if (!project?.satisfaction?.staffScores) return;
        const current = new Set(projectSatisfactionStaffNames(project));
        Object.keys(project.satisfaction.staffScores).forEach((name) => {
          if (!current.has(name)) delete project.satisfaction.staffScores[name];
        });
      }
      function nextMaterialId() {
        const seqs = projects
          .flatMap((project) => projectMaterials(project))
          .map((material) => Number(String(material.id).replace(/^MAT/, "")))
          .filter((n) => Number.isFinite(n));
        return `MAT${String((seqs.length ? Math.max(...seqs) : 0) + 1).padStart(6, "0")}`;
      }
      function selectedTeacherIds(containerId) { return [...new Set([...document.querySelectorAll(`#${containerId} input[data-instructor]:checked`)].map((input) => input.value))]; }
      function selectedInstructorNames(containerId) { return selectedTeacherIds(containerId).map(projectTeacherTokenName); }
      function projectFormIndependentCourses() {
        return [...document.querySelectorAll("#pfIndependentCourses [data-independent-course-row]")].map((row) => {
          const teacherIds = [...row.querySelectorAll("[data-instructor]" )].filter((input) => input.checked).map((input) => input.value);
          const startValue = row.querySelector("[data-independent-course-start]")?.value || "";
          const endValue = row.querySelector("[data-independent-course-end]")?.value || "";
          return {
            name: row.querySelector("[data-independent-course-name]")?.value.trim() || "",
            startTime: startValue.replace("T", " "),
            endTime: endValue.replace("T", " "),
            teacherAssignments: { lecturers: [...new Set(teacherIds)] },
            teacherNames: teacherIds.map(projectTeacherTokenName),
          };
        });
      }
      function projectFormTeacherAssignments(stage = false) {
        const prefix = stage ? "pfStage" : "pf";
        const base = { lecturers: selectedTeacherIds(prefix + "Lecturers"), assistantLecturers: selectedTeacherIds(prefix + "Assistants"), teachingAssistants: selectedTeacherIds(prefix + "Helpers") };
        if (!stage && $("#pfType")?.value === "培训项目" && $("#pfResource")?.value === "独立项目") {
          base.lecturers = [...new Set(projectFormIndependentCourses().flatMap((course) => course.teacherAssignments.lecturers))];
        }
        return base;
      }
      function projectIndependentCoursesChanged(project, courses) {
        const before = (project?.courses || []).map((course) => ({ name: course.name || "", startTime: course.startTime || "", endTime: course.endTime || "", lecturers: course.teacherAssignments?.lecturers || [] }));
        const after = (courses || []).map((course) => ({ name: course.name || "", startTime: course.startTime || "", endTime: course.endTime || "", lecturers: course.teacherAssignments?.lecturers || [] }));
        return JSON.stringify(before) !== JSON.stringify(after);
      }
      function renderIndependentCourseRows(courses) {
        const host = $("#pfIndependentCourses");
        if (!host) return;
        const visibleCourses = courses?.length ? courses : [{}];
        host.innerHTML = visibleCourses.map((course, index) => independentProjectCoursePickerHtml(index, course, visibleCourses.length)).join("");
        bindInstructorSelects($("#projectForm"));
        bindIndependentCourseControls();
      }
      function bindIndependentCourseControls() {
        const form = $("#projectForm");
        const add = $("#addIndependentCourse");
        if (add) add.onclick = () => {
          const courses = projectFormIndependentCourses();
          courses.push({ name: "", startTime: "", endTime: "", teacherAssignments: { lecturers: [] }, teacherNames: [] });
          renderIndependentCourseRows(courses);
        };
        form?.querySelectorAll("[data-remove-independent-course]").forEach((button) => {
          button.onclick = () => {
            const courses = projectFormIndependentCourses();
            if (courses.length <= 1) return;
            courses.splice(Number(button.dataset.removeIndependentCourse), 1);
            renderIndependentCourseRows(courses);
          };
        });
      }
      function projectTeacherAssignmentsChanged(project, assignments) {
        return ["lecturers", "assistantLecturers", "teachingAssistants"].some((role) => JSON.stringify(assignments[role] || []) !== JSON.stringify(projectSelectedTokens(project, role, project[role])));
      }
      function projectFormCourseId(project = null) {
        if (($("#pfResource")?.value || project?.resourceType) !== "采购包课程") return "";
        const packageId = $("#pfPackage")?.value || project?.packageId;
        const intro = $("#pfDirection")?.value || project?.directionIntro;
        return projectPackages.find(p => p.id === packageId)?.directions.find(c => c.intro === intro)?.directionId || "";
      }
      function projectTeacherValidation(assignments, directionId, start, end, excludeId = "", resourceType = "") {
        const errors = [];
        for (const [role, ids] of Object.entries(assignments)) for (const id of ids) {
          const error = teacherEligibility(id, directionId, start, end, role, excludeId, resourceType);
          if (error) errors.push(`${projectTeacherTokenName(id)}：${error}`);
        }
        return errors.join("；");
      }
      function independentCourseTeacherValidation(courses, projectStart, projectEnd, excludeId = "") {
        const errors = [];
        (courses || []).forEach((course, index) => {
          const courseStart = course.startTime || projectStart;
          const courseEnd = course.endTime || projectEnd;
          (course.teacherAssignments?.lecturers || []).forEach((id) => {
            const error = teacherEligibility(id, "", courseStart, courseEnd, "lecturers", excludeId, "独立项目");
            if (error) errors.push(`第${index + 1}门课程${projectTeacherTokenName(id)}：${error}`);
          });
        });
        return errors.join("；");
      }
      function independentCourseScheduleConflicts(courses, projectStart, projectEnd, excludeId = "") {
        return (courses || []).flatMap((course) => {
          const courseStart = course.startTime || projectStart;
          const courseEnd = course.endTime || projectEnd;
          return projectScheduleConflicts({ teacherAssignments: { lecturers: course.teacherAssignments?.lecturers || [] } }, courseStart, courseEnd, excludeId);
        });
      }
      function projectTeacherSelectionContext() {
        const project = currentPage === "project-edit" ? projectById(selectedProjectId) : null;
        return { directionId: projectFormCourseId(project), start: $("#pfStart")?.value.replace("T", " ") || project?.startTime || "", end: $("#pfEnd")?.value.replace("T", " ") || $("#pfStageEnd")?.value.replace("T", " ") || project?.endTime || "", excludeId: project?.id || "", resourceType: $("#pfResource")?.value || project?.resourceType || "" };
      }
      function refreshProjectTeacherCandidates() {
        const form = $("#projectForm"); if (!form) return;
        form.querySelectorAll("[data-instructor-picker]").forEach(renderInstructorSelected);
        bindInstructorSelects(form);
      }
      function filterInstructorOptions(picker) {
        const keyword = picker.querySelector("[data-instructor-search]")?.value.trim().toLocaleLowerCase("zh-CN") || "";
        const options = [...picker.querySelectorAll("[data-instructor-option]")];
        options.forEach(option => { option.hidden = !(option.dataset.instructorName || "").toLocaleLowerCase("zh-CN").includes(keyword); });
        const empty = picker.querySelector("[data-instructor-empty]");
        if (empty) empty.hidden = options.some(option => !option.hidden);
      }
      function openInstructorPicker(picker) {
        const form = $("#projectForm"), actor = currentUser, role = projectStaffRole(picker.id);
        if (!form || !teacherProjectProfileContext()) return;
        const tokens = () => [...picker.querySelectorAll("input[data-instructor]:checked")].map(input=>input.value);
        openModal(`<div class="modal-head"><div class="modal-title">选择${escapeHtml(picker.dataset.instructorLabel)}</div><button type="button" class="icon-btn close" data-close aria-label="关闭">×</button></div><div class="project-teacher-filters">${role !== "teachingAssistants" ? `<div class="tabs project-teacher-direction-tabs" role="tablist" aria-label="教学方向"><button type="button" class="tab active" role="tab" aria-selected="true" data-instructor-direction="">全部</button>${teacherCourseOptions().map(d=>`<button type="button" class="tab" role="tab" aria-selected="false" data-instructor-direction="${d.id}">${escapeHtml(d.name)}</button>`).join("")}</div>` : ""}<label class="project-teacher-search"><span class="form-label">老师姓名</span><input class="input" type="search" data-instructor-search placeholder="输入姓名搜索"></label></div><div class="modal-body project-teacher-card-grid" id="projectTeacherCards"></div><div class="modal-foot"><button type="button" class="btn btn-primary" data-close>完成</button></div>`);
        $("#modalLayer .modal").classList.add("project-teacher-picker-modal");
        const modal = $("#modalLayer .modal"), list = $("#projectTeacherCards");
        let direction = "";
        const valid = () => currentUser === actor && $("#projectForm") === form && teacherProjectProfileContext();
        const render = () => {
          if (!valid()) return closeOverlay();
          list.innerHTML = projectTeacherOptionHtml(tokens(), {...projectTeacherSelectionContext(), filterDirection: direction}, role);
          filterInstructorOptions(modal);
          bindTeacherPortraits(list);
          list.querySelectorAll("input[data-instructor]").forEach(input=>input.onchange=()=>{
            if (!valid()) return closeOverlay();
            const selected = new Set(tokens());
            if (input.checked) selected.add(input.value); else selected.delete(input.value);
            picker.querySelector("[data-instructor-values]").innerHTML = [...selected].map(id=>`<input type="checkbox" data-instructor value="${escapeHtml(id)}" checked>`).join("");
            input.closest("[data-instructor-option]").classList.toggle("is-selected",input.checked);
            renderInstructorSelected(picker);
          });
          list.querySelectorAll("[data-project-teacher-profile]").forEach(button=>button.onclick=()=>{
            if (!valid()) return closeOverlay();
            const layer = $("#modalLayer"), nodes = [...layer.childNodes];
            openProjectTeacherProfile(button.dataset.projectTeacherProfile,()=>{
              if (!valid()) return closeOverlay();
              layer.replaceChildren(...nodes);bindOverlay();
            });
          });
        };
        modal.querySelectorAll("[data-instructor-direction]").forEach(button=>button.onclick=()=>{
          direction=button.dataset.instructorDirection;
          modal.querySelectorAll("[data-instructor-direction]").forEach(tab=>{const active=tab===button;tab.classList.toggle("active",active);tab.setAttribute("aria-selected",String(active));});
          render();
        });
        const search = modal.querySelector("[data-instructor-search]");
        search.oninput=()=>filterInstructorOptions(modal);
        search.onkeydown=event=>{if(event.key==="Enter")event.preventDefault();if(event.key==="Escape"){event.preventDefault();closeOverlay();picker.querySelector("[data-instructor-trigger]").focus();}};
        render();
      }
      function renderInstructorSelected(picker) {
        const selectedContainer = picker.querySelector(
          "[data-instructor-selected]",
        );
        if (!selectedContainer) return;
        const names = [
          ...picker.querySelectorAll("input[data-instructor]:checked"),
        ].map((input) => input.value);
        selectedContainer.innerHTML = names
          .map(
            (name) =>
              `<span class="instructor-selected-item"><span>${escapeHtml(projectTeacherTokenName(name))}</span><button class="instructor-selected-remove" type="button" data-instructor-remove="${escapeHtml(name)}" title="移除${escapeHtml(projectTeacherTokenName(name))}" aria-label="移除${escapeHtml(projectTeacherTokenName(name))}">×</button></span>`,
          )
          .join("");
      }
      function bindInstructorSelects(form) {
        form.querySelectorAll("[data-instructor-picker]").forEach(picker=>{
          picker.querySelector("[data-instructor-trigger]").onclick=()=>openInstructorPicker(picker);
          picker.querySelector("[data-instructor-selected]").onclick=event=>{
            const button=event.target.closest("[data-instructor-remove]");if(!button)return;
            const input=[...picker.querySelectorAll("input[data-instructor]")].find(item=>item.value===button.dataset.instructorRemove);
            if(input)input.remove();renderInstructorSelected(picker);
          };
        });
      }
      function clearProjectFormErrors() {
        document
          .querySelectorAll("#projectForm .field-error")
          .forEach((el) => (el.textContent = ""));
      }
      function showProjectFormError(id, message) {
        const el = document.getElementById(`err-${id}`);
        if (el) el.textContent = message;
      }
      function setProjectFieldVisible(id, visible) {
        const group = document.getElementById(id)?.closest(".form-group");
        if (group) group.style.display = visible ? "" : "none";
      }
      function projectScheduleConflicts(personnel, startTime, endTime, excludeId) {
        return [...new Set(Object.values(personnel.teacherAssignments || {}).flat())].flatMap((id) => teacherConflicts(id, startTime, endTime, excludeId));
      }
      function refreshProjectFormDays(fallbackStartTime) {
        const startValue =
          $("#pfStart")?.value || fallbackStartTime?.replace(" ", "T") || "";
        const endValue = $("#pfEnd")?.value || $("#pfStageEnd")?.value || "";
        const calculatedInput = $("#pfCalculatedDays");
        const confirmedInput = $("#pfDays");
        if (!startValue || !endValue) {
          if (calculatedInput) calculatedInput.value = "";
          if (confirmedInput?.dataset.userEdited !== "true")
            confirmedInput.value = "";
          return null;
        }
        const startTime = startValue.replace("T", " ");
        const endTime = endValue.replace("T", " ");
        if (startTime > endTime) {
          if (calculatedInput) calculatedInput.value = "";
          return null;
        }
        const calculatedDays = naturalDayCount(startTime, endTime);
        if (calculatedInput) calculatedInput.value = calculatedDays;
        if (confirmedInput?.dataset.userEdited !== "true")
          confirmedInput.value = calculatedDays;
        return calculatedDays;
      }
      function projectSaveDifferences(opportunityId, amount, calculatedDays, confirmedDays) {
        const deal = opportunities.find(item => item.id === opportunityId);
        const dealAmount = deal?.expectedContractAmount;
        const hasDealAmount = Number.isFinite(dealAmount) && dealAmount >= 0;
        return {
          amount, dealAmount, calculatedDays, confirmedDays,
          amountDiffers: hasDealAmount && round2(amount) !== round2(dealAmount),
          daysDiffer: confirmedDays !== calculatedDays,
          key: JSON.stringify([opportunityId, hasDealAmount ? round2(dealAmount) : null, round2(amount), calculatedDays, confirmedDays]),
        };
      }
      function openProjectSaveConfirm(differences, onConfirm) {
        const { amount, dealAmount, calculatedDays, confirmedDays, amountDiffers, daysDiffer } = differences;
        openModal(
          '<div class="modal-head project-modal-head"><div class="modal-title">确认项目差异</div><button class="icon-btn close" data-close title="返回修改">×</button></div>' +
            '<div class="modal-body project-modal-body">' +
            (amountDiffers ? `<div class="section-title">金额不一致</div><div>商机成交金额（含税，万元）：${formatWanMoney(dealAmount)}</div><div>项目金额（含税，万元）：${formatWanMoney(amount)}</div>` : '') +
            (daysDiffer ? `<div class="section-title">天数不一致</div><div>系统计算天数：${calculatedDays}天</div><div>项目确认天数：${confirmedDays}天</div>` : '') +
            '</div><div class="modal-foot project-modal-foot">' +
            '<button class="btn" type="button" data-close>返回修改</button>' +
            '<button class="btn btn-primary" type="button" id="confirmProjectDaysSave">确认保存</button>' +
            '</div>',
        );
        $('#confirmProjectDaysSave').onclick = () => {
          closeOverlay();
          onConfirm(differences.key);
        };
      }
      function projectFormCompanyId() {
        if ($("#pfResource")?.value !== "平台师资合作") return $("#pfCompany")?.value || "";
        const project = currentPage === "project-edit" ? projectById(selectedProjectId) : null;
        if (!project) return $("#pfCustomer")?.value || "";
        return platformCompanies.some(company => company.id === project.customerId) ? project.customerId : $("#pfCompany")?.value || "";
      }
      function refreshProjectOpportunityOptions() {
        if (currentPage === "project-edit") return;
        const select = $("#pfOpportunity");
        if (!select) return;
        const customerId = $("#pfCustomer")?.value || "", owner = $("#pfOwner")?.value || "";
        const selected = select.value;
        const needsOwner = projectCreateCustomerIsPlatform(customerId) && canCreateCompanyProjects() && !employees.some(item => item.code === owner && validEcosystemEmployee(item));
        const candidates = projectCustomerOpportunityCandidates(customerId, owner);
        const placeholder = !customerId ? "请先选择客户公司" : needsOwner ? "请先选择生态合作员" : candidates.length ? "请选择所属商机" : "该客户暂无已中选、未立项商机，请先完成商机中选";
        select.innerHTML = `<option value="">${placeholder}</option>` + candidates.map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}（${escapeHtml(item.id)}）</option>`).join("");
        select.value = candidates.some(item => item.id === selected) ? selected : "";
        select.disabled = !customerId || needsOwner || !candidates.length;
      }
      function refreshProjectCustomerField() {
        const editing = currentPage === "project-edit";
        const project = editing ? projectById(selectedProjectId) : null;
        const select = $("#pfCustomer");
        if (!select) return;
        const platform = project ? isEcosystemProject(project) && platformCompanies.some(company => company.id === project.customerId) : projectCreateCustomerIsPlatform(select.value);
        if (!editing) {
          const previous = select.value;
          const candidates = projectCreatableCustomers(platform ? "平台师资合作" : "采购包课程");
          select.innerHTML = '<option value="">请选择客户公司</option>' + projectCreateCustomerOptions();
          select.value = candidates.some(item => String(item.id) === previous) ? previous : "";
          select.dataset.source = platform ? "platform" : "customer";
          const customer = candidates.find(item => String(item.id) === select.value);
          $("#pfCustomerCode").textContent = customerStableCode(customer);
          $("#pfArea").textContent = !platform && customer ? adminArea(customer) : "—";
        }
        setProjectFieldVisible("pfArea", !platform);
        if (platform) $("#pfCompany").value = projectFormCompanyId();
      }
      function refreshProjectCreateResources() {
        const typeInput = $("#pfType"), resourceSelect = $("#pfResource"), cooperationSelect = $("#pfCooperation");
        const customerId = $("#pfCustomer").value;
        const deal = projectCustomerOpportunityCandidates(customerId, $("#pfOwner")?.value || "").find(item => item.id === $("#pfOpportunity").value);
        const type = deal ? deal.type === "AI 项目商机" ? "AI软件项目" : "培训项目" : "";
        const oldType = typeInput.value, oldResource = resourceSelect.dataset.previousResource || "";
        const choices = deal ? projectCreateResourceTypes(type, customerId) : [];
        const resource = projectCreateCustomerIsPlatform(customerId) && deal ? "平台师资合作" : choices.includes(resourceSelect.value) ? resourceSelect.value : "";
        typeInput.value = type;
        resourceSelect.innerHTML = '<option value="">请选择资源类型</option>' + choices.map(item => `<option value="${item}">${item}</option>`).join("");
        resourceSelect.value = resource;
        resourceSelect.disabled = !deal;
        resourceSelect.dataset.previousResource = resource;
        const cooperations = projectCooperationOptions(resource);
        const fixedCooperation = resource === "平台师资合作" ? "师资合作" : "";
        const cooperation = fixedCooperation || (cooperations.includes(cooperationSelect.value) ? cooperationSelect.value : resource === "独立项目" ? "独立交付" : "");
        cooperationSelect.innerHTML = '<option value="">请选择合作形式</option>' + cooperations.map(item => `<option value="${item}">${projectCooperationLabel(item, true)}</option>`).join("");
        cooperationSelect.value = cooperation;
        cooperationSelect.disabled = !resource || Boolean(fixedCooperation);
        if (resource !== "采购包课程" || (oldResource && oldResource !== resource)) {
          $("#pfPackage").value = "";
          $("#pfDirection").innerHTML = '<option value="">请选择课程</option>';
          $("#pfDirection").value = "";
        }
        if (resource !== "框架服务") $("#pfFramework").value = "";
        if (!["走账合作", "师资合作"].includes(cooperation)) $("#pfCompany").value = "";
        const calculated = (t, r) => t === "培训项目" && r !== "框架服务";
        if (!type || oldType !== type || calculated(oldType, oldResource) !== calculated(type, resource)) $("#pfAmount").value = "";
        if (!type) { $("#pfUnitPrice").value = "—"; $("#pfSettlement").value = "—"; }
      }
      function refreshProjectCompanyOptions() {
        const select = $("#pfCompany");
        if (!select) return;
        const project = currentPage === "project-edit" ? projectById(selectedProjectId) : null;
        const cooperation = $("#pfCooperation")?.value || "";
        const selected = projectFormCompanyId();
        const original = project && !projectFormResourceChanged(project)
          ? platformCompanies.find(company => company.id === project.companyId) : null;
        const candidates = platformCompanies.filter(company => platformCompanySupports(company, cooperation) || company === original);
        select.innerHTML = '<option value="">请选择平台公司</option>' + candidates.map(company => `<option value="${escapeHtml(company.id)}">${projectCompanyOptionLabel(company, cooperation)}</option>`).join("");
        select.value = candidates.some(company => company.id === selected) ? selected : "";
      }
      function projectFormResourceChanged(project) {
        if (!project) return false;
        const resourceType = $("#pfResource").value;
        const cooperation = $("#pfCooperation").value;
        const packageId =
          resourceType === "采购包课程" ? $("#pfPackage").value : "";
        const directionIntro =
          resourceType === "采购包课程" ? $("#pfDirection").value : "";
        const companyId = ["师资合作", "走账合作"].includes(cooperation)
          ? projectFormCompanyId()
          : "";
        return (
          resourceType !== project.resourceType ||
          (resourceType === "框架服务" ? $("#pfFramework")?.value : "") !== (project.frameworkId || "") ||
          cooperation !== project.cooperation ||
          packageId !== (resourceType === "采购包课程" ? project.packageId || "" : "") ||
          directionIntro !== (resourceType === "采购包课程" ? project.directionIntro || "" : "") ||
          companyId !== (project.companyId || "")
        );
      }
      function refreshProjectFormAmounts() {
        const type = $("#pfType").value;
        const resourceType = $("#pfResource").value;
        const cooperation = $("#pfCooperation").value;
        const packageId = $("#pfPackage").value;
        const directionIntro = $("#pfDirection").value;
        const companyId = projectFormCompanyId();
        const days = Number($("#pfDays").value);
        const editingProject =
          currentPage === "project-edit" ? projectById(selectedProjectId) : null;
        const resourceChanged = projectFormResourceChanged(editingProject);
        const company = platformCompanies.find((item) => item.id === companyId);
        const feeInput = $("#pfManagementFeeRate");
        const platformId = cooperation === "走账合作" ? companyId : "";
        if (feeInput.dataset.platformId !== platformId) {
          const rate = platformId && editingProject && !resourceChanged
            ? editingProject.snapshot?.managementFeeRate : company?.managementFeeRate;
          feeInput.value = platformId && rate != null ? Number(rate).toFixed(2) : "";
          feeInput.dataset.platformId = platformId;
        }
        feeInput.disabled = !platformId;
        const feeRate = platformId && platformCompanyFeeValid(feeInput.value, "managementFeeRate")
          ? Number(feeInput.value) : null;
        let unitPrice = null;
        if (editingProject && !resourceChanged && editingProject.snapshot) {
          unitPrice = editingProject.snapshot.unitPrice;
        } else if (type === "培训项目") {
          if (resourceType === "采购包课程" && packageId && directionIntro) {
            const pkg = projectPackages.find((item) => item.id === packageId);
            const direction = pkg?.directions.find(
              (item) => item.intro === directionIntro,
            );
            if (direction) unitPrice = direction.taxedPrice;
          } else if (resourceType === "平台师资合作" && company) {
            unitPrice = company.cooperationPay;
          }
        }
        if (type === "培训项目" && ["采购包课程", "平台师资合作"].includes(resourceType)) {
          $("#pfUnitPrice").value =
            unitPrice != null ? formatProjectMoney(unitPrice) : "—";
          $("#pfAmount").value = unitPrice != null && days ? wanMoneyInput(round2(unitPrice * days)) : "";
        }
        const amount = parseWanMoney($("#pfAmount").value.trim());
        if (Number.isFinite(amount) && (cooperation !== "走账合作" || feeRate != null)) {
          let settlement = amount;
          if (cooperation === "走账合作" && feeRate != null) {
            settlement = round2(amount * (1 - feeRate / 100));
          }
          $("#pfSettlement").value = formatProjectAmount(settlement);
        } else {
          $("#pfSettlement").value = "—";
        }
      }
      function refreshProjectFormulaText(id, text) {
        const formula = $(id);
        if (!formula) return;
        formula.textContent = text;
        formula.style.display = text ? "" : "none";
      }
      function refreshStageProjectAmounts(project) {
        const amountInput = $("#pfAmount");
        const settlementInput = $("#pfSettlement");
        if (!amountInput || !settlementInput) return;
        const days = Number($("#pfDays")?.value);
        let amount = Number(project.amount);
        if (project.type === "培训项目" && ["采购包课程", "平台师资合作"].includes(project.resourceType)) {
          amount =
            Number.isFinite(days) && days > 0 && project.snapshot?.unitPrice != null
              ? round2(project.snapshot.unitPrice * days)
              : null;
        }
        if (!Number.isFinite(amount)) {
          amountInput.value = "—";
          settlementInput.value = "—";
          return;
        }
        const feeRate = project.snapshot?.managementFeeRate;
        const settlement =
          project.cooperation === "走账合作" && feeRate != null
            ? round2(amount * (1 - feeRate / 100))
            : amount;
        amountInput.value = wanMoneyInput(amount);
        settlementInput.value = formatProjectAmount(settlement);
      }
      function refreshProjectOpportunityAmountReference() {
        if (currentPage === "project-edit") return;
        const reference = $("#pfOpportunityAmountReference");
        if (!reference) return;
        const deal = projectCustomerOpportunityCandidates($("#pfCustomer")?.value || "", $("#pfOwner")?.value || "")
          .find(item => item.id === $("#pfOpportunity")?.value);
        reference.hidden = !deal;
        reference.textContent = deal ? `商机成交金额（含税，万元）：${Number.isFinite(deal.expectedContractAmount) && deal.expectedContractAmount >= 0 ? formatWanMoney(deal.expectedContractAmount) : "未记录"}，仅供参考` : "";
      }
      function refreshProjectFormDynamics() {
        refreshProjectCustomerField();
        refreshProjectOwnerField();
        if (currentPage !== "project-edit") {
          refreshProjectOpportunityOptions();
          refreshProjectCreateResources();
          refreshProjectOpportunityAmountReference();
        }
        refreshProjectCompanyOptions();
        const type = $("#pfType").value;
        const resourceType = $("#pfResource").value;
        const cooperationSelect = $("#pfCooperation");
        if (cooperationSelect && resourceType === "平台师资合作") {
          cooperationSelect.value = "师资合作";
          cooperationSelect.disabled = true;
        } else if (cooperationSelect && resourceType === "独立项目") {
          cooperationSelect.disabled = false;
        }
        const cooperation = cooperationSelect?.value || "";
        const showPersonnel = type === "培训项目";
        const showIndependentCourses = type === "培训项目" && resourceType === "独立项目";
        const projectLecturerField = $("#pfProjectLecturerField");
        if (projectLecturerField) projectLecturerField.style.display = resourceType === "独立项目" ? "none" : "";
        const showPackage = type === "培训项目" && resourceType === "采购包课程";
        const showCompany = ["师资合作", "走账合作"].includes(cooperation);
        const showUnitPrice = type === "培训项目" && ["采购包课程", "平台师资合作"].includes(resourceType);
        $("#pfAmount").disabled = showUnitPrice;
        $("#pfAmount").type = showUnitPrice ? "text" : "number";
        if (!showUnitPrice) { $("#pfAmount").min = "0.000001"; $("#pfAmount").step = "0.000001"; }
        setProjectFieldVisible("pfFramework", resourceType === "框架服务");
        refreshProjectFrameworkOptions();
        const personnelSection = $("#pfPersonnelSection");
        const daysHelp = $("#pfDaysHelp");
        if (personnelSection)
          personnelSection.style.display = showPersonnel ? "" : "none";
        const independentCourseSection = $("#pfIndependentCourseSection");
        if (independentCourseSection) independentCourseSection.style.display = showIndependentCourses ? "" : "none";
        if (daysHelp) {
          daysHelp.textContent = type
            ? showUnitPrice
              ? "项目费用按此天数计算"
              : "仅用于记录项目周期，不参与项目金额计算"
            : "";
          daysHelp.style.display = type ? "" : "none";
        }
        setProjectFieldVisible("pfPackage", showPackage);
        setProjectFieldVisible("pfDirection", showPackage);
        const editingProject = currentPage === "project-edit" ? projectById(selectedProjectId) : null;
        const linkedPlatform = resourceType === "平台师资合作" && (!editingProject || platformCompanies.some(company => company.id === editingProject.customerId));
        setProjectFieldVisible("pfCompany", showCompany && !linkedPlatform);
        setProjectFieldVisible(
          "pfManagementFeeRate",
          cooperation === "走账合作",
        );
        setProjectFieldVisible("pfUnitPrice", showUnitPrice);
        refreshProjectFormulaText(
          "#pfAmountFormula",
          projectAmountFormulaText(type, resourceType),
        );
        refreshProjectFormulaText(
          "#pfSettlementFormula",
          projectSettlementFormulaText(cooperation),
        );
        refreshProjectFormAmounts();
        refreshProjectTeacherCandidates();
      }
      function writePreStartEditHistory(project, payload) {
        const event = createProjectHistoryEvent(project, "编辑项目");
        const previousCalculatedDays = projectCalculatedDays(project);
        const nextCalculatedDays = naturalDayCount(
          payload.startTime,
          payload.endTime,
        );
        if (project.name !== payload.name)
          appendProjectHistoryChange(event, "项目名称", project.name, payload.name);
        if (project.startTime !== payload.startTime)
          appendProjectHistoryChange(
            event,
            "开始时间",
            project.startTime,
            payload.startTime,
          );
        if (project.endTime !== payload.endTime)
          appendProjectHistoryChange(
            event,
            "结束时间",
            project.endTime,
            payload.endTime,
          );
        if (project.resourceType !== payload.resourceType)
          appendProjectHistoryChange(
            event,
            "资源类型",
            project.resourceType || "未填写",
            payload.resourceType || "未填写",
          );
        if (project.cooperation !== payload.cooperation)
          appendProjectHistoryChange(
            event,
            "合作形式",
            projectCooperationLabel(project.cooperation) || "未填写",
            projectCooperationLabel(payload.cooperation) || "未填写",
          );
        if ((project.frameworkId || "") !== (payload.frameworkId || ""))
          appendProjectHistoryChange(event, "框架", projectFrameworkLabel(project.frameworkSnapshot), projectFrameworkLabel(payload.frameworkSnapshot));
        if ((project.packageId || "") !== (payload.packageId || ""))
          appendProjectHistoryChange(
            event,
            "采购包",
            projectPackageLabel(project.packageId),
            projectPackageLabel(payload.packageId),
          );
        if ((project.directionIntro || "") !== (payload.directionIntro || ""))
          appendProjectHistoryChange(
            event,
            "课程方向",
            project.directionIntro || "未填写",
            payload.directionIntro || "未填写",
          );
        if ((project.companyId || "") !== (payload.companyId || ""))
          appendProjectHistoryChange(
            event,
            "平台公司",
            projectCompanyLabel(project.companyId),
            projectCompanyLabel(payload.companyId),
          );
        if (previousCalculatedDays !== nextCalculatedDays)
          appendProjectHistoryChange(
            event,
            "系统计算天数",
            `${previousCalculatedDays}天`,
            `${nextCalculatedDays}天`,
          );
        if (project.days !== payload.days)
          appendProjectHistoryChange(
            event,
            "项目确认天数",
            `${project.days}天`,
            `${payload.days}天`,
          );
        if (project.amount !== payload.amount)
          appendProjectHistoryChange(
            event,
            "项目金额（含税，万元）",
            formatProjectAmount(project.amount),
            formatProjectAmount(payload.amount),
          );
        if (project.settlementAmount !== payload.settlementAmount)
          appendProjectHistoryChange(
            event,
            "结账金额（含税，万元）",
            formatProjectAmount(project.settlementAmount),
            formatProjectAmount(payload.settlementAmount),
          );
        if (!staffSetsEqual(project.lecturers, payload.lecturers))
          appendProjectHistoryChange(
            event,
            "主讲师",
            staffDisplay(project.lecturers),
            staffDisplay(payload.lecturers),
          );
        if (!staffSetsEqual(project.assistantLecturers, payload.assistantLecturers))
          appendProjectHistoryChange(
            event,
            "辅训老师",
            staffDisplay(project.assistantLecturers),
            staffDisplay(payload.assistantLecturers),
          );
        if (!staffSetsEqual(project.teachingAssistants, payload.teachingAssistants))
          appendProjectHistoryChange(
            event,
            "项目助教",
            staffDisplay(project.teachingAssistants),
            staffDisplay(payload.teachingAssistants),
          );
        commitProjectHistoryEvent(event);
      }
      function handleStageProjectEditSubmit(project, mode, confirmedDifferences = null) {
        if (!project || projectEditMode(project) !== mode) return;
        clearProjectFormErrors();
        const isTraining = project.type === "培训项目";
        const isIndependentTraining = isTraining && project.resourceType === "独立项目";
        const name = $("#pfStageName").value.trim();
        const lecturers = isTraining
          ? isIndependentTraining
            ? project.lecturers
            : selectedInstructorNames("pfStageLecturers")
          : [];
        const assistants = isTraining
          ? selectedInstructorNames("pfStageAssistants")
          : [];
        const helpers = isTraining
          ? selectedInstructorNames("pfStageHelpers")
          : [];
        const reason = $("#pfChangeReason")
          ? $("#pfChangeReason").value.trim()
          : "";

        const errors = {};
        if (!name) errors.pfStageName = "请填写项目名称";
        if (
          name &&
          projects.some(
            (item) =>
              !isProjectDeleted(item) &&
              item.name === name &&
              item.stage !== "已取消" &&
              item.id !== project.id,
          )
        )
          errors.pfStageName = "项目名称已存在，请修改后重试";

        let endTime = project.endTime;
        if (mode === "in-progress") {
          endTime = $("#pfStageEnd").value.replace("T", " ");
          if (!endTime) errors.pfStageEnd = "请填写结束时间";
          if (endTime && endTime < project.startTime)
            errors.pfStageEnd = "项目开始时间不得晚于项目结束时间";
        }

        if (isTraining && !isIndependentTraining && !lecturers.length)
          errors.pfStageLecturers = "培训项目至少需要选择一名主讲师";

        const staffChanged =
          !staffSetsEqual(project.lecturers, lecturers) ||
          !staffSetsEqual(project.assistantLecturers, assistants) ||
          !staffSetsEqual(project.teachingAssistants, helpers) || projectTeacherAssignmentsChanged(project, projectFormTeacherAssignments(true));
        if (staffChanged && !reason)
          errors.pfChangeReason = "请填写人员调整原因";

        const endChanged = mode === "in-progress" && endTime !== project.endTime;

        const previousCalculatedDays = projectCalculatedDays(project);
        let calculatedDays = previousCalculatedDays;
        let days = project.days;
        let amount = project.amount;
        let settlementAmount = project.settlementAmount;
        if (mode === "in-progress" && endTime && endTime >= project.startTime) {
          calculatedDays = naturalDayCount(project.startTime, endTime);
          const daysValue = $("#pfDays").value.trim();
          if (daysValue === "") {
            errors.pfDays = "请填写项目确认天数";
          } else {
            days = Number(daysValue);
            if (!Number.isFinite(days) || days <= 0)
              errors.pfDays = "请填写项目确认天数";
            else if (days < 0.5 || days % 0.5 !== 0)
              errors.pfDays =
                "项目确认天数最小为0.5天，且必须为0.5天的整数倍";
          }
          if (isTraining && ["采购包课程", "平台师资合作"].includes(project.resourceType) && project.snapshot?.unitPrice != null) {
            amount = round2(project.snapshot.unitPrice * days);
            const feeRate =
              project.cooperation === "走账合作"
                ? project.snapshot.managementFeeRate
                : null;
            settlementAmount =
              project.cooperation === "走账合作" && feeRate != null
                ? round2(amount * (1 - feeRate / 100))
                : amount;
          }
        }

        if (project.resourceType === "框架服务" && mode === "in-progress") {
          const error = projectFrameworkValidation({ ...project, endTime, amount }, project.id);
          if (error) errors.pfStageEnd = error;
        }
        const stageTeacherAssignments = isIndependentTraining
          ? {
              lecturers: project.teacherAssignments?.lecturers || [],
              assistantLecturers: selectedTeacherIds("pfStageAssistants"),
              teachingAssistants: selectedTeacherIds("pfStageHelpers"),
            }
          : projectFormTeacherAssignments(true);
        const teacherIdsChanged = projectTeacherAssignmentsChanged(project, stageTeacherAssignments);
        const shouldCheckConflicts = isTraining && (staffChanged || endChanged || teacherIdsChanged);
        if (shouldCheckConflicts) { const teacherError = projectTeacherValidation(stageTeacherAssignments, "", project.startTime, endTime, project.id, project.resourceType); if (teacherError) errors.pfConflicts = teacherError; }
        const conflicts = shouldCheckConflicts
          ? projectScheduleConflicts(
              {
                lecturers,
                assistantLecturers: assistants,
                teachingAssistants: helpers,
                teacherAssignments: stageTeacherAssignments,
              },
              project.startTime,
              mode === "in-progress" ? endTime : project.endTime,
              project.id,
            )
          : [];

        if (Object.keys(errors).length || conflicts.length) {
          Object.entries(errors).forEach(([field, message]) =>
            showProjectFormError(field, message),
          );
          if (conflicts.length) {
            const conflictHtml = conflicts
              .map(
                (conflict) =>
                  `${conflict.name}：与 ${conflict.projectId}（${conflict.startTime} ~ ${conflict.endTime}）时间重叠`,
              )
              .join("<br>");
            showProjectFormError("pfConflicts", conflictHtml);
          }
          return;
        }

        const differences = projectSaveDifferences(project.opportunityId || "", amount, calculatedDays, days);
        if (mode === "in-progress" && (differences.amountDiffers || differences.daysDiffer) && confirmedDifferences !== differences.key) {
          openProjectSaveConfirm(differences, key => handleStageProjectEditSubmit(project, mode, key));
          return;
        }

        const historyEvent = createProjectHistoryEvent(project, "编辑项目", {
          reason: staffChanged ? reason : "",
        });
        if (name !== project.name)
          appendProjectHistoryChange(
            historyEvent,
            "项目名称",
            project.name,
            name,
          );
        if (endChanged) {
          appendProjectHistoryChange(
            historyEvent,
            "结束时间",
            project.endTime,
            endTime,
          );
          if (calculatedDays !== previousCalculatedDays)
            appendProjectHistoryChange(
              historyEvent,
              "系统计算天数",
              `${previousCalculatedDays}天`,
              `${calculatedDays}天`,
            );
        }
        if (isTraining && amount !== project.amount)
          appendProjectHistoryChange(
            historyEvent,
            "项目金额（含税，万元）",
            formatProjectAmount(project.amount),
            formatProjectAmount(amount),
          );
        if (isTraining && settlementAmount !== project.settlementAmount)
          appendProjectHistoryChange(
            historyEvent,
            "结账金额（含税，万元）",
            formatProjectAmount(project.settlementAmount),
            formatProjectAmount(settlementAmount),
          );
        if (days !== project.days)
          appendProjectHistoryChange(
            historyEvent,
            "项目确认天数",
            `${project.days}天`,
            `${days}天`,
          );
        if (!staffSetsEqual(project.lecturers, lecturers))
          appendProjectHistoryChange(
            historyEvent,
            "主讲师",
            staffDisplay(project.lecturers),
            staffDisplay(lecturers),
          );
        if (!staffSetsEqual(project.assistantLecturers, assistants))
          appendProjectHistoryChange(
            historyEvent,
            "辅训老师",
            staffDisplay(project.assistantLecturers),
            staffDisplay(assistants),
          );
        if (!staffSetsEqual(project.teachingAssistants, helpers))
          appendProjectHistoryChange(
            historyEvent,
            "项目助教",
            staffDisplay(project.teachingAssistants),
            staffDisplay(helpers),
          );
        if (
          historyEvent.categories.length === 1 &&
          historyEvent.categories[0] === "项目人员"
        )
          historyEvent.title = "调整项目人员";
        commitProjectHistoryEvent(historyEvent);

        project.name = name;
        if (mode === "in-progress") {
          project.endTime = endTime;
          project.days = days;
          if (isTraining) {
            project.amount = amount;
            project.settlementAmount = settlementAmount;
          }
        }
        if (isTraining) {
          if (staffChanged) project.teacherAssignments = stageTeacherAssignments;
          project.lecturers = lecturers;
          project.assistantLecturers = assistants;
          project.teachingAssistants = helpers;
          pruneProjectStaffScores(project);
        }
        normalizeProjectLifecycle(project);

        currentPage = "project-detail";
        window.history.replaceState(null, "", "#project-detail");
        renderPage();
        toast("保存成功");
      }
      function handleProjectFormSubmit(editing, confirmedDifferences = null) {
        if (!editing && !canStartProjectCreation()) return;
        const project = editing ? projectById(selectedProjectId) : null;
        if (editing) {
          normalizeProjectLifecycle(project);
          const mode = projectEditMode(project);
          if (!mode) {
            currentPage = "project-detail";
            window.history.replaceState(null, "", "#project-detail");
            renderPage();
            return;
          }
          if (mode === "in-progress" || mode === "delivered") {
            handleStageProjectEditSubmit(project, mode);
            return;
          }
        }
        clearProjectFormErrors();
        const name = $("#pfName").value.trim();
        const type = editing ? project.type : $("#pfType").value;
        const platformCustomer = projectCreateCustomerIsPlatform($("#pfCustomer").value);
        const customerId = editing
          ? project.customerId
          : platformCustomer ? $("#pfCustomer").value : Number($("#pfCustomer").value);
        const startTime = $("#pfStart").value.replace("T", " ");
        const endTime = $("#pfEnd").value.replace("T", " ");
        const daysValue = $("#pfDays").value.trim();
        const resourceType = $("#pfResource").value;
        const cooperation = $("#pfCooperation").value;
        const packageId = $("#pfPackage").value;
        const directionIntro = $("#pfDirection").value;
        const companyId = projectFormCompanyId();
        const amount = parseWanMoney($("#pfAmount").value.trim());
        const independentCourses = type === "培训项目" && resourceType === "独立项目" ? projectFormIndependentCourses() : [];
        const lecturers =
          type === "培训项目"
            ? resourceType === "独立项目"
              ? [...new Set(independentCourses.flatMap((course) => course.teacherAssignments.lecturers))].map(projectTeacherTokenName)
              : selectedInstructorNames("pfLecturers")
            : [];
        const assistants =
          type === "培训项目" ? selectedInstructorNames("pfAssistants") : [];
        const helpers =
          type === "培训项目" ? selectedInstructorNames("pfHelpers") : [];

        const opportunityId = editing ? project.opportunityId || "" : $("#pfOpportunity")?.value || "";
        const errors = {};
        if (!editing) {
          if (!opportunityId) errors.pfOpportunity = "请选择所属商机";
          else {
            const deal = projectCustomerOpportunityCandidates(customerId, $("#pfOwner")?.value || "").find(item => item.id === opportunityId);
            const expectedType = deal ? deal.type === "AI 项目商机" ? "AI软件项目" : "培训项目" : "";
            if (!deal || type !== expectedType) errors.pfOpportunity = "该商机已不符合立项条件，请重新选择";
          }
        }
        if (!name) errors.pfName = "请填写项目名称";
        if (!editing && !customerId) errors.pfCustomer = "请选择客户公司";
        if (!startTime) errors.pfStart = "请填写开始时间";
        if (!endTime) errors.pfEnd = "请填写结束时间";
        if (startTime && endTime && startTime > endTime)
          errors.pfEnd = "项目开始时间不得晚于项目结束时间";
        if (name && projects.some((item) => !isProjectDeleted(item) && item.name === name && item.stage !== "已取消" && item.id !== project?.id))
          errors.pfName = "项目名称已存在，请修改后重试";

        let owner = "";
        let ecosystemOwnerCode = "";
        let liveCustomer = null;
        if (!editing) {
          liveCustomer = (platformCustomer ? platformCompanies : customers).find((item) => item.id === customerId);
          if (customerId && !projectCreatableCustomers(platformCustomer ? "平台师资合作" : "采购包课程").some((item) => item.id === customerId)) {
            if (platformCustomer) errors.pfCustomer = "所选采购包或平台公司当前不可用，请重新选择";
            else return;
          }
          if (platformCustomer) {
            const employee = canCreateCompanyProjects()
              ? employees.find(item => item.code === $("#pfOwner")?.value)
              : currentEcosystemEmployee();
            if (validEcosystemEmployee(employee)) {
              owner = employee.name;
              ecosystemOwnerCode = employee.code;
            }
            else errors.pfOwner = "请选择有效生态合作员作为项目负责人";
          } else owner = liveCustomer ? resolveProjectOwner(liveCustomer) : "";
          if (liveCustomer && !owner && !platformCustomer)
            errors.pfCustomer = "该客户未匹配到唯一有效项目负责人，无法创建项目";
        }

        const effPackageId = resourceType === "采购包课程" ? packageId : "";
        const effDirectionIntro =
          resourceType === "采购包课程" ? directionIntro : "";
        const selectedCourseId = type === "培训项目" && resourceType === "采购包课程" ? projectFormCourseId() : "";
        const frameworkId = resourceType === "框架服务" ? $("#pfFramework")?.value || "" : "";
        const effCompanyId = ["师资合作", "走账合作"].includes(cooperation)
          ? companyId
          : "";

        if (editing && isEcosystemProject(project) !== (resourceType === "平台师资合作"))
          errors.pfResource = "平台师资合作与其他资源类型不能互相转换";
        else if (!editing && type && !projectCreateResourceTypes(type, customerId).includes(resourceType))
          errors.pfResource = "当前角色不能创建该资源类型的项目";
        if (!resourceType) errors.pfResource = "请选择资源类型";
        else if (type && !projectResourceTypes(type).includes(resourceType))
          errors.pfResource = "当前项目类型、资源类型与合作形式不匹配，请重新选择";
        if (!cooperation) errors.pfCooperation = "请选择合作形式";
        else if (resourceType && !projectCooperationOptions(resourceType, editing ? project : null).includes(cooperation))
          errors.pfCooperation = "当前项目类型、资源类型与合作形式不匹配，请重新选择";

        const resourceChanged =
          editing &&
          (resourceType !== project.resourceType ||
            frameworkId !== (project.frameworkId || "") ||
            cooperation !== project.cooperation ||
            effPackageId !== (resourceType === "采购包课程" ? project.packageId || "" : "") ||
            effDirectionIntro !== (resourceType === "采购包课程" ? project.directionIntro || "" : "") ||
            effCompanyId !== (project.companyId || ""));
        const preserveExistingSnapshot = editing && !resourceChanged;

        if (resourceType === "采购包课程") {
          if (!effPackageId) errors.pfPackage = "请选择采购包";
          else {
            const pkg = projectPackages.find((item) => item.id === effPackageId);
            if (!pkg) errors.pfPackage = "所选采购包或平台公司当前不可用，请重新选择";
            else if (!effDirectionIntro) errors.pfDirection = "请选择课程";
            else if (!preserveExistingSnapshot) {
              if (!pkg.directions.some((item) => item.intro === effDirectionIntro))
                errors.pfDirection = "请选择课程";
              if (!isProjectPackageValid(pkg))
                errors.pfPackage = "所选采购包或平台公司当前不可用，请重新选择";
            }
          }
        }
        const rateValue = $("#pfManagementFeeRate").value;
        if (cooperation === "走账合作" && effCompanyId && !platformCompanyFeeValid(rateValue, "managementFeeRate"))
          errors.pfManagementFeeRate = "请填写0～100的管理费比例，最多两位小数";
        if (["师资合作", "走账合作"].includes(cooperation)) {
          if (!effCompanyId) errors.pfCompany = "请选择平台公司";
          else {
            const company = platformCompanies.find((item) => item.id === effCompanyId);
            const field = resourceType === "平台师资合作" ? "pfCustomer" : "pfCompany";
            if (!company) errors[field] = "所选采购包或平台公司当前不可用，请重新选择";
            else if (!preserveExistingSnapshot && !platformCompanySupports(company, cooperation))
              errors[field] = "所选采购包或平台公司当前不可用，请重新选择";
          }
        }
        if (daysValue === "") {
          errors.pfDays = "请填写项目确认天数";
        } else {
          const daysNum = Number(daysValue);
          if (!Number.isFinite(daysNum) || daysNum <= 0)
            errors.pfDays = "请填写项目确认天数";
          else if (daysNum < 0.5 || daysNum % 0.5 !== 0)
            errors.pfDays =
              "项目确认天数最小为0.5天，且必须为0.5天的整数倍";
        }
        if ((type === "AI软件项目" || resourceType === "框架服务" || resourceType === "独立项目") && (!Number.isFinite(amount) || amount <= 0))
          errors.pfAmount = "请填写大于 0 且最多6位小数的项目金额（含税，万元）";
        if (type === "培训项目" && resourceType !== "独立项目" && !lecturers.length)
          errors.pfLecturers = "培训项目至少需要选择一名主讲师";
        const independentCourseScheduleRequired = type === "培训项目" && resourceType === "独立项目" && independentCourses.length > 1;
        if (type === "培训项目" && resourceType === "独立项目") {
          if (!independentCourses.length) errors.pfIndependentCourses = "至少新增一门课程";
          independentCourses.forEach((course, index) => {
            if (!course.name) course.error = "请填写课程名称";
            else if (course.teacherAssignments.lecturers.length !== 1) course.error = "每门课程请选择一名主讲老师";
            else if (independentCourseScheduleRequired && (!course.startTime || !course.endTime)) course.error = `第${index + 1}门课程请填写开始时间和结束时间`;
            else if (independentCourseScheduleRequired && course.startTime > course.endTime) course.error = `第${index + 1}门课程开始时间不得晚于结束时间`;
          });
          const courseErrors = independentCourses.map((course) => course.error).filter(Boolean);
          if (courseErrors.length) errors.pfIndependentCourses = courseErrors.join("；");
        }

        const teacherAssignments = type === "培训项目" ? projectFormTeacherAssignments() : {};
        if (type === "培训项目" && resourceType === "采购包课程" && !projectPackages.find(pkg=>pkg.id===effPackageId)?.directions.some(course=>course.directionId===selectedCourseId)) errors.pfDirection = "请选择有效采购包课程";
        const conflictPersonnel = {
          teacherAssignments,
          lecturers,
          assistantLecturers: assistants,
          teachingAssistants: helpers,
        };
        const scheduleChanged =
          !editing ||
          !staffSetsEqual(project.lecturers, lecturers) ||
          !staffSetsEqual(project.assistantLecturers, assistants) ||
          !staffSetsEqual(project.teachingAssistants, helpers) ||
          startTime !== project.startTime ||
          endTime !== project.endTime ||
          projectTeacherAssignmentsChanged(project, teacherAssignments) || projectIndependentCoursesChanged(project, independentCourses);
        if (scheduleChanged && type === "培训项目") {
          const teacherError = resourceType === "独立项目"
            ? [
                independentCourseTeacherValidation(independentCourses, startTime, endTime, project?.id),
                projectTeacherValidation({ assistantLecturers: assistants, teachingAssistants: helpers }, "", startTime, endTime, project?.id, resourceType),
              ].filter(Boolean).join("；")
            : projectTeacherValidation(teacherAssignments, "", startTime, endTime, project?.id, resourceType);
          if (teacherError) errors.pfConflicts = teacherError;
        }
        if (resourceType === "框架服务") {
          const framework = projectFrameworks.find(item => item.id === frameworkId);
          const error = projectFrameworkValidation({ resourceType, frameworkId, customerId, startTime, endTime, amount }, project?.id);
          if (error) errors.pfFramework = error;
          else if (!projectFrameworkCanView(framework)) errors.pfFramework = "所选框架不属于当前客户公司";
        }
        const conflicts = scheduleChanged
          ? resourceType === "独立项目"
            ? [
                ...projectScheduleConflicts({ teacherAssignments: { assistantLecturers: assistants, teachingAssistants: helpers } }, startTime, endTime, project?.id),
                ...independentCourseScheduleConflicts(independentCourses, startTime, endTime, project?.id),
              ]
            : projectScheduleConflicts(
                conflictPersonnel,
                startTime,
                endTime,
                project?.id,
              )
          : [];

        if (Object.keys(errors).length || conflicts.length) {
          Object.entries(errors).forEach(([field, message]) =>
            showProjectFormError(field, message),
          );
          if (conflicts.length) {
            const conflictHtml = conflicts
              .map(
                (conflict) =>
                  `${conflict.name}：与 ${conflict.projectId}（${conflict.startTime} ~ ${conflict.endTime}）时间重叠`,
              )
              .join("<br>");
            showProjectFormError("pfConflicts", conflictHtml);
          }
          return;
        }

        const pkg = effPackageId
          ? projectPackages.find((item) => item.id === effPackageId)
          : null;
        const direction = pkg
          ? pkg.directions.find((item) => item.intro === effDirectionIntro)
          : null;
        const company = effCompanyId
          ? platformCompanies.find((item) => item.id === effCompanyId)
          : null;

        let unitPrice = null;
        let snapshot;
        if (preserveExistingSnapshot && project.snapshot) {
          snapshot = { ...project.snapshot };
          unitPrice = snapshot.unitPrice;
        } else if (type === "培训项目") {
          if (resourceType === "采购包课程" && direction)
            unitPrice = direction.taxedPrice;
          else if (resourceType === "平台师资合作" && company)
            unitPrice = company.cooperationPay;
          snapshot = {
            untaxedPrice: resourceType === "采购包课程" && direction ? direction.untaxedPrice : null,
            taxedPrice: resourceType === "采购包课程" && direction ? direction.taxedPrice : null,
            taxRate: resourceType === "采购包课程" && direction ? projectDirectionTaxRate(direction) : null,
            cooperationPay: company && resourceType === "平台师资合作" ? company.cooperationPay : null,
            unitPrice,
          };
        } else {
          snapshot = {
            untaxedPrice: null,
            taxedPrice: null,
            taxRate: null,
            cooperationPay: null,
            unitPrice: null,
          };
        }

        if (type === "培训项目" && ["采购包课程", "平台师资合作"].includes(resourceType) && unitPrice == null) {
          showProjectFormError(
            "pfResource",
            "当前项目类型、资源类型与合作形式不匹配，请重新选择",
          );
          return;
        }
        const days = Number(daysValue);
        const calculatedDays = naturalDayCount(startTime, endTime);
        const projectAmount =
          type === "培训项目" && ["采购包课程", "平台师资合作"].includes(resourceType) ? round2(unitPrice * days) : round2(amount);
        const feeRate = cooperation === "走账合作" ? Number(rateValue) : null;
        snapshot.managementFeeRate = feeRate;
        const settlementAmount =
          cooperation === "走账合作" && feeRate != null
            ? round2(projectAmount * (1 - feeRate / 100))
            : projectAmount;

        const payload = {
          name,
          type,
          customerId,
          startTime,
          endTime,
          days,
          resourceType,
          cooperation,
          frameworkId,
          frameworkSnapshot: frameworkId ? { ...projectFrameworks.find(item => item.id === frameworkId), customerName: customers.find(item => item.id === customerId)?.name || "" } : null,
          packageId: effPackageId,
          directionIntro: effDirectionIntro,
          courses: type === "培训项目" && resourceType === "独立项目" ? independentCourses : [],
          teacherAssignments,
          companyId: effCompanyId,
          companyName: effCompanyId ? company?.name || "" : "",
          unitPrice,
          amount: projectAmount,
          settlementAmount,
          snapshot,
          lecturers,
          assistantLecturers: assistants,
          teachingAssistants: helpers,
        };
        const differences = projectSaveDifferences(opportunityId, projectAmount, calculatedDays, days);
        if ((differences.amountDiffers || differences.daysDiffer) && confirmedDifferences !== differences.key) {
          openProjectSaveConfirm(differences, key => handleProjectFormSubmit(editing, key));
          return;
        }

        if (editing) {
          writePreStartEditHistory(project, payload);
          Object.assign(project, payload);
          pruneProjectStaffScores(project);
          normalizeProjectLifecycle(project);
          currentPage = "project-detail";
          window.history.replaceState(null, "", "#project-detail");
          renderPage();
          toast("保存成功");
        } else {
          const newProject = {
            ...payload,
            id: nextProjectId(),
            opportunityId,
            createdBy: currentUser.name,
            createdAt: projectNow(),
            ownerSnapshot: owner,
            ...(resourceType === "平台师资合作" ? {
              ownerSnapshotId: ecosystemOwnerCode,
              currentOwnerId: ecosystemOwnerCode,
              currentOwner: owner,
            } : {}),
            customerSnapshot: liveCustomer
              ? {
                  customerCode: customerStableCode(liveCustomer),
                  name: liveCustomer.name,
                  ...(resourceType !== "平台师资合作" ? {
                    level: liveCustomer.level,
                    province: liveCustomer.province,
                    city: liveCustomer.city,
                    district: liveCustomer.district,
                  } : {}),
                }
              : null,
            stage: "已立项",
            todos: [],
          };
          projects.push(newProject);
          normalizeProjectLifecycle(newProject);
          selectedProjectId = newProject.id;
          resetProjectHistoryPagination(selectedProjectId);
          currentPage = "project-detail";
          window.history.replaceState(null, "", "#project-detail");
          renderPage();
        }
      }
      function projectMaterialOperationContext(project) {
        return {
          account: currentUser,
          accountKey: currentAccountKey(),
          operatorName: currentUser?.name || "—",
          project,
          projectId: selectedProjectId || "",
        };
      }
      function projectMaterialOperationContextIsCurrent(context) {
        return Boolean(
          context?.project &&
          currentUser === context.account &&
          currentAccountKey() === context.accountKey &&
          selectedProjectId === context.projectId &&
          projectById(context.projectId) === context.project
        );
      }
      function projectMaterialCountError(
        project,
        categoryName,
        kind,
        excludeMaterialId,
      ) {
        const kindRule = PROJECT_FILE_KIND_RULES[kind];
        if (!kindRule) return "文件类型不支持";
        const kindCount = projectMaterials(project).filter(
          (material) =>
            material.category === categoryName &&
            material.kind === kind &&
            material.id !== excludeMaterialId,
        ).length;
        return kindCount >= kindRule.maxCount
          ? `${kindRule.label}每分类最多 ${kindRule.maxCount} 个`
          : "";
      }
      function canContinueMaterialAdd(context, categoryName) {
        if (!projectMaterialOperationContextIsCurrent(context)) return false;
        normalizeProjectLifecycle(context.project);
        if (!canUploadProjectMaterials()) return false;
        const category = projectMaterialCategories(context.project).find(
          (item) => item.name === categoryName,
        );
        if (!category) return false;
        const mode = projectMaterialMaintenanceMode(context.project);
        return mode === "full" || mode === "completed-add";
      }
      async function validateProjectFile(file, category) {
        const name = file?.name || "";
        if (name.length < 1 || name.length > 200)
          return { ok: false, reason: "文件名长度需为 1-200 字" };
        if (!file?.size) return { ok: false, reason: "禁止零字节文件" };
        const ext = fileExtension(name);
        if (!ext || DANGEROUS_FILE_EXTENSIONS.includes(ext))
          return { ok: false, reason: "禁止可执行、脚本、压缩、加密或伪装扩展名" };
        const extRule = PROJECT_FILE_EXTENSION_RULES[ext];
        if (!extRule || !category.kinds.includes(extRule.kind))
          return {
            ok: false,
            reason: `文件类型不支持（仅支持 ${categoryAllowedExtensions(category).join("、")}）`,
          };
        const kindRule = PROJECT_FILE_KIND_RULES[extRule.kind];
        if (file.size > kindRule.maxBytes)
          return {
            ok: false,
            reason: `单文件超过 ${formatFileSize(kindRule.maxBytes)} 上限`,
          };
        const mime = String(file.type || "").toLowerCase();
        if (!mime) return { ok: false, reason: "文件缺少声明类型" };
        if (mime !== extRule.mime)
          return { ok: false, reason: "文件扩展名与声明类型不匹配" };
        const innerExt = fileExtension(name.slice(0, name.lastIndexOf(".")));
        if (innerExt && DANGEROUS_FILE_EXTENSIONS.includes(innerExt))
          return { ok: false, reason: "禁止双扩展名伪装" };
        const header = await readFileHeader(file);
        if (!fileHeaderMatches(ext, header))
          return { ok: false, reason: "文件头与声明类型不匹配" };
        return { ok: true, kind: extRule.kind };
      }
      async function validateProjectMaterialFile(file, categoryName, project, excludeMaterialId) {
        const category = projectMaterialCategories(project).find(
          (item) => item.name === categoryName,
        );
        if (!category) return { ok: false, reason: "资料分类无效" };
        const check = await validateProjectFile(file, category);
        if (!check.ok) return check;
        const countError = projectMaterialCountError(
          project,
          categoryName,
          check.kind,
          excludeMaterialId,
        );
        if (countError) return { ok: false, reason: countError };
        return { ok: true, kind: check.kind };
      }
      async function handleMaterialAdd(categoryName, files) {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canUploadProjectMaterials()) return;
        const mode = projectMaterialMaintenanceMode(project);
        const category = projectMaterialCategories(project).find(
          (item) => item.name === categoryName,
        );
        if (!category) return;
        const canAdd = mode === "full" || mode === "completed-add";
        if (!canAdd) return;
        const context = projectMaterialOperationContext(project);
        const existingCategoryCount = projectMaterials(project).filter(
          (material) => material.category === categoryName,
        ).length;
        const operationType =
          mode === "completed-add" || existingCategoryCount > 0 ? "补充" : "新增";
        const operationTime = projectNow();
        const historyEvent = createProjectHistoryEvent(
          project,
          `${operationType}资料`,
          { operator: context.operatorName, time: operationTime },
        );
        const validations = [];
        for (const file of [...files]) {
          const check = await validateProjectMaterialFile(
            file,
            categoryName,
            project,
          );
          if (!projectMaterialOperationContextIsCurrent(context)) return;
          validations.push({ file, check });
        }
        if (!canContinueMaterialAdd(context, categoryName)) return;
        const results = [];
        for (const { file, check } of validations) {
          if (!check.ok) {
            results.push({ name: file.name, ok: false, reason: check.reason });
            continue;
          }
          const countError = projectMaterialCountError(
            project,
            categoryName,
            check.kind,
          );
          if (countError) {
            results.push({ name: file.name, ok: false, reason: countError });
            continue;
          }
          if (!Array.isArray(project.materials)) project.materials = [];
          const material = {
            id: nextMaterialId(),
            category: categoryName,
            name: file.name,
            size: file.size,
            kind: check.kind,
            addedBy: context.operatorName,
            addedAt: operationTime,
          };
          project.materials.push(material);
          results.push({ name: file.name, ok: true });
        }
        const successfulCount = results.filter((result) => result.ok).length;
        if (successfulCount)
          appendProjectHistorySummary(
            historyEvent,
            `${operationType}资料：${categoryName} · ${successfulCount}个文件`,
            "项目资料",
          );
        setProjectMaterialResults(results, context);
        const stageBeforeMaterialAdd = project.stage;
        normalizeProjectLifecycle(project, historyEvent, operationTime);
        if (
          stageBeforeMaterialAdd !== "已完成" &&
          project.stage === "已完成"
        )
          project.completionPrerequisitesCompletedAt = operationTime;
        commitProjectHistoryEvent(historyEvent);
        renderPage();
      }
      function handleMaterialDelete(fileId) {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canDeleteProjectMaterials()) return;
        if (projectMaterialMaintenanceMode(project) !== "full") return;
        const index = projectMaterials(project).findIndex(
          (material) => material.id === fileId,
        );
        if (index < 0) return;
        const material = project.materials[index];
        project.materials.splice(index, 1);
        const historyEvent = createProjectHistoryEvent(project, "删除资料");
        appendProjectHistorySummary(
          historyEvent,
          `删除资料：${material.category} · 1个文件`,
          "项目资料",
        );
        commitProjectHistoryEvent(historyEvent);
        setProjectMaterialResults([]);
        normalizeProjectLifecycle(project);
        renderPage();
      }
      function openProjectMaterialDeleteModal(fileId) {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canDeleteProjectMaterials()) return;
        if (projectMaterialMaintenanceMode(project) !== "full") return;
        if (!projectMaterials(project).some((material) => material.id === fileId))
          return;
        openModal(
          '<div class="modal-head project-modal-head"><div class="modal-title">确认删除文件</div><button class="icon-btn close" data-close>×</button></div>' +
            '<div class="modal-body project-modal-body"><div class="role-note danger-note">删除后不可恢复，确认删除？</div></div>' +
            '<div class="modal-foot project-modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-danger" type="button" id="confirmProjectMaterialDelete">确认删除</button></div>',
        );
        $("#confirmProjectMaterialDelete").onclick = () => {
          closeOverlay();
          handleMaterialDelete(fileId);
        };
      }
      async function handleMaterialReplace(fileId, file) {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (
          !canViewProjectMaterials() ||
          !canUploadProjectMaterials() ||
          !canDeleteProjectMaterials()
        )
          return;
        if (projectMaterialMaintenanceMode(project) !== "full") return;
        const material = projectMaterials(project).find(
          (item) => item.id === fileId,
        );
        if (!material) return;
        const context = projectMaterialOperationContext(project);
        const check = await validateProjectMaterialFile(
          file,
          material.category,
          project,
          material.id,
        );
        if (!projectMaterialOperationContextIsCurrent(context)) return;
        normalizeProjectLifecycle(project);
        if (
          !canViewProjectMaterials() ||
          !canUploadProjectMaterials() ||
          !canDeleteProjectMaterials() ||
          projectMaterialMaintenanceMode(project) !== "full"
        )
          return;
        const currentMaterial = projectMaterials(project).find(
          (item) => item.id === fileId,
        );
        if (currentMaterial !== material) return;
        if (!check.ok) {
          setProjectMaterialResults([
            { name: file.name, ok: false, reason: check.reason },
          ], context);
          renderPage();
          return;
        }
        const countError = projectMaterialCountError(
          project,
          material.category,
          check.kind,
          material.id,
        );
        if (countError) {
          setProjectMaterialResults([
            { name: file.name, ok: false, reason: countError },
          ], context);
          renderPage();
          return;
        }
        const index = project.materials.indexOf(material);
        const replacement = {
          id: nextMaterialId(),
          category: material.category,
          name: file.name,
          size: file.size,
          kind: check.kind,
          addedBy: context.operatorName,
          addedAt: projectNow(),
        };
        project.materials.splice(index, 1, replacement);
        const historyEvent = createProjectHistoryEvent(project, "替换资料", {
          operator: context.operatorName,
          time: replacement.addedAt,
        });
        appendProjectHistorySummary(
          historyEvent,
          `替换资料：${material.category} · 1个文件`,
          "项目资料",
        );
        normalizeProjectLifecycle(project, historyEvent, replacement.addedAt);
        commitProjectHistoryEvent(historyEvent);
        setProjectMaterialResults([{ name: file.name, ok: true }], context);
        renderPage();
      }
      const satisfactionUploads = new Set();
      const satisfactionFileBlobs = new Map();
      let satisfactionFileSequence = 0;
      function canMaintainSatisfactionFiles(context) {
        if (!projectMaterialOperationContextIsCurrent(context)) return false;
        normalizeProjectLifecycle(context.project);
        return canAccessPage("project-detail") && projectIsVisibleToCurrentUser(context.project) && canEditProjectSatisfaction(context.project) && canUploadProjectMaterials();
      }
      function refreshSatisfactionFiles(project, errors = []) {
        const host = $("#satisfactionFiles");
        if (host) host.innerHTML = projectSatisfactionFilesHtml(project);
        const errorHost = $("#satisfactionFileErrors");
        if (errorHost) errorHost.textContent = errors.join("；");
      }
      async function handleSatisfactionUpload(files) {
        const project = projectById(selectedProjectId);
        if (!project || satisfactionUploads.has(project)) return;
        const context = projectMaterialOperationContext(project);
        if (!canMaintainSatisfactionFiles(context)) return;
        satisfactionUploads.add(project);
        const results = [];
        try {
          const checked = [];
          for (const file of [...(files || [])]) {
            let check = SATISFACTION_EXTENSIONS.includes(fileExtension(file.name || ""))
              ? await validateProjectFile(file, { kinds: ["image", "document"] })
              : { ok: false, reason: "仅支持图片、PDF、Word、Excel" };
            if (!canMaintainSatisfactionFiles(context)) return;
            checked.push({ file, check });
          }
          if (!canMaintainSatisfactionFiles(context)) return;
          const event = createProjectHistoryEvent(project, "上传满意度附件");
          let addedCount = 0;
          for (const { file, check } of checked) {
            if (!check.ok) { results.push(`${file.name}：${check.reason}`); continue; }
            const current = projectSatisfactionAttachments(project);
            const rule = PROJECT_FILE_KIND_RULES[check.kind];
            if (current.filter(item => item.kind === check.kind).length >= rule.maxCount) {
              results.push(`${file.name}：${rule.label}最多${rule.maxCount}份`); continue;
            }
            const attachment = { id: `SAT${++satisfactionFileSequence}`, name: file.name, size: file.size, kind: check.kind, addedBy: context.operatorName, addedAt: projectNow() };
            project.satisfactionAttachments = [...current, attachment];
            satisfactionFileBlobs.set(attachment.id, file);
            addedCount += 1;
          }
          if (addedCount) appendProjectHistorySummary(event, `新增满意度附件：${addedCount}个文件`, "满意度");
          const beforeStage = project.stage;
          normalizeProjectLifecycle(project, event, projectNow());
          if (beforeStage !== project.stage && project.stage === "已完成") project.completionPrerequisitesCompletedAt = projectNow();
          commitProjectHistoryEvent(event);
          if (project.stage !== beforeStage) renderPage();
          refreshSatisfactionFiles(project, results);
        } finally { satisfactionUploads.delete(project); }
      }
      function openSatisfactionFileDelete(fileId) {
        const project = projectById(selectedProjectId);
        if (!project) return;
        const context = projectMaterialOperationContext(project);
        if (!canMaintainSatisfactionFiles(context) || !canDeleteProjectMaterials() || !projectSatisfactionAttachments(project).some(file => file.id === fileId)) return;
        openModal('<div class="modal-head"><div class="modal-title">确认删除文件</div><button class="icon-btn close" data-close>×</button></div><div class="modal-body">删除后不可恢复，确认删除？</div><div class="modal-foot"><button class="btn" data-close>取消</button><button class="btn btn-primary" id="confirmSatisfactionFileDelete">确认删除</button></div>');
        $("#confirmSatisfactionFileDelete").onclick = () => {
          if (!canMaintainSatisfactionFiles(context) || !canDeleteProjectMaterials()) return;
          const file = projectSatisfactionAttachments(project).find(item => item.id === fileId);
          if (!file) return;
          project.satisfactionAttachments = projectSatisfactionAttachments(project).filter(item => item.id !== fileId);
          satisfactionFileBlobs.delete(fileId);
          const event = createProjectHistoryEvent(project, "删除满意度附件");
          appendProjectHistorySummary(event, "删除满意度附件：1个文件", "满意度");
          normalizeProjectLifecycle(project, event);
          commitProjectHistoryEvent(event);
          closeOverlay();
          refreshSatisfactionFiles(project);
        };
      }
      function downloadSatisfactionFile(fileId) {
        const project = projectById(selectedProjectId);
        if (!project || !canAccessPage("project-detail") || !projectIsVisibleToCurrentUser(project) || !canViewProjectMaterials() || !hasAttachmentPermission("attachment_download")) return;
        const file = projectSatisfactionAttachments(project).find(item => item.id === fileId);
        const blob = satisfactionFileBlobs.get(fileId);
        if (!file || !blob) return;
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url; anchor.download = file.name; anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      document.addEventListener("change", event => {
        if (event.target?.id === "satisfactionFileInput") handleSatisfactionUpload(event.target.files);
      });
      document.addEventListener("click", event => {
        const remove = event.target?.closest?.("[data-satisfaction-delete]");
        const download = event.target?.closest?.("[data-satisfaction-download]");
        if (remove) openSatisfactionFileDelete(remove.dataset.satisfactionDelete);
        else if (download) downloadSatisfactionFile(download.dataset.satisfactionDownload);
      });
      function handleSatisfactionSave() {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canAccessPage("project-detail") || !projectIsVisibleToCurrentUser(project) || !canEditProjectSatisfaction(project) || satisfactionUploads.has(project)) return;
        const isTraining = project.type === "培训项目";
        const projectScoreRaw = $("#satProjectScore")?.value.trim() ?? "";
        const projectScore = Number(projectScoreRaw);
        const errors = [];
        if (projectScoreRaw === "" || !Number.isFinite(projectScore))
          errors.push("项目满意度：请填写 1-100 分");
        else if (projectScore < 1 || projectScore > 100)
          errors.push("项目满意度：范围为 1-100 分");
        const staffScores = {};
        if (isTraining) {
          projectSatisfactionStaffNames(project).forEach((name, index) => {
            const raw = $(`#sat-staff-${index}`)?.value.trim() ?? "";
            const score = Number(raw);
            if (raw === "" || !Number.isFinite(score))
              errors.push(`${name}满意度：请填写 1-100 分`);
            else if (score < 1 || score > 100)
              errors.push(`${name}满意度：范围为 1-100 分`);
            else staffScores[name] = score;
          });
        }
        if (!projectSatisfactionAttachments(project).length) errors.push("请至少上传一份满意度附件");
        if (errors.length) {
          const el = $("#satErrors");
          if (el)
            el.innerHTML = errors
              .map((error) => `<div>${escapeHtml(error)}</div>`)
              .join("");
          return;
        }
        const before = project.satisfaction || {
          projectScore: null,
          staffScores: {},
        };
        const hadExistingScore =
          before.projectScore != null ||
          Object.values(before.staffScores || {}).some((score) => score != null);
        const operationTime = projectNow();
        const historyEvent = createProjectHistoryEvent(
          project,
          hadExistingScore ? "修改满意度" : "填写满意度",
          { time: operationTime },
        );
        if (before.projectScore !== projectScore)
          appendProjectHistoryChange(
            historyEvent,
            "项目满意度",
            before.projectScore == null ? "未填写" : `${before.projectScore}分`,
            `${projectScore}分`,
          );
        if (isTraining) {
          projectSatisfactionStaffNames(project).forEach((name) => {
            const prev = before.staffScores?.[name];
            const next = staffScores[name];
            if (prev !== next)
              appendProjectHistoryChange(
                historyEvent,
                `人员满意度（${name}）`,
                prev == null ? "未填写" : `${prev}分`,
                `${next}分`,
                "满意度",
              );
          });
        }
        const attachmentIds = projectSatisfactionAttachments(project).map(file => file.id);
        if (JSON.stringify(before.attachmentIds || []) !== JSON.stringify(attachmentIds))
          appendProjectHistorySummary(historyEvent, `满意度附件：${attachmentIds.length}个文件`, "满意度");
        project.satisfaction = {
          projectScore,
          staffScores,
          attachmentIds,
          updatedAt: operationTime,
        };
        pruneProjectStaffScores(project);
        const stageBeforeSatisfaction = project.stage;
        normalizeProjectLifecycle(project, historyEvent, operationTime);
        if (
          stageBeforeSatisfaction !== "已完成" &&
          project.stage === "已完成"
        )
          project.completionPrerequisitesCompletedAt = operationTime;
        commitProjectHistoryEvent(historyEvent);
        renderPage();
      }
      function paymentVoucherFilesHtml() {
        if (!pendingPaymentVoucherFiles.length) return '<span class="panel-sub">未选择凭证文件</span>';
        return pendingPaymentVoucherFiles.map((file) => `<span class="tag">${escapeHtml(file.name)}</span>`).join(" ");
      }
      function paymentRecordId(project) {
        const ids = projectPaymentRecords(project).map(record => String(record.id || "")).filter(Boolean);
        const max = ids.map(id => Number(id.replace(/\D/g, ""))).filter(Number.isFinite).reduce((value, item) => Math.max(value, item), 0);
        return `RC${DEMO_TODAY.slice(0, 4)}${String(max + 1).padStart(6, "0")}`;
      }
      function openProjectPaymentModal(projectId = selectedProjectId) {
        const project = projectById(projectId);
        if (!project || !canRegisterProjectPayment(project)) return;
        selectedProjectId = project.id;
        pendingPaymentVoucherFiles = [];
        const target = projectPaymentTargetAmount(project);
        const received = projectPaymentReceivedAmount(project);
        const remaining = projectPaymentRemainingAmount(project);
        const records = projectPaymentRecords(project);
        openModal(
          `<div class="modal-head"><div class="modal-title">登记项目回款</div><button class="icon-btn close" data-close>×</button></div>` +
          `<form id="projectPaymentForm" class="project-config-form" novalidate><div class="modal-body">` +
          `<div class="form-group"><div class="form-label">${escapeHtml(project.name)}</div><div class="list-sub">${escapeHtml(project.id)} · ${escapeHtml(projectCurrentOwner(project))}</div></div>` +
          `<div class="detail-grid project-payment-summary"><div class="detail-item"><label>待回款总额（含税，万元）</label><div>${formatProjectAmount(target)}</div></div><div class="detail-item"><label>累计已回款（含税，万元）</label><div>${formatProjectAmount(received)}</div></div><div class="detail-item"><label>本次可登记上限（含税，万元）</label><div>${formatProjectAmount(remaining)}</div></div></div>` +
          `<div class="form-group"><label class="form-label" for="projectPaymentAmount"><span class="required-marker">*</span>本次回款金额（含税，万元）</label><div class="input-suffix"><input class="input" id="projectPaymentAmount" type="number" min="0.000001" step="0.000001" placeholder="请输入本次到账金额"><span>万元</span></div><div class="field-error" id="err-projectPaymentAmount"></div></div>` +
          `<div class="form-group"><label class="form-label" for="projectPaymentVoucher"><span class="required-marker">*</span>回款凭证文件</label><input class="input" id="projectPaymentVoucher" type="file" multiple accept=".jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx"><div class="list-sub" id="projectPaymentVoucherFiles">未选择凭证文件</div><div class="field-error" id="err-projectPaymentVoucher"></div></div>` +
          `<div class="form-group"><label class="form-label" for="projectPaymentNote">备注（选填）</label><textarea class="input" id="projectPaymentNote" rows="3" placeholder="可补充本次回款说明"></textarea></div>` +
          (records.length ? `<div class="form-group"><div class="form-label">历史登记</div><div class="table-wrap project-payment-table"><table><thead><tr><th>登记时间</th><th>金额（万元）</th><th>凭证</th><th>备注</th></tr></thead><tbody>${records.map(record => `<tr><td>${escapeHtml(record.recordedAt || "—")}</td><td>${formatProjectAmount(record.amount)}</td><td>${(record.vouchers || []).map(file => escapeHtml(file.name)).join("、") || "—"}</td><td>${escapeHtml(record.note || "—")}</td></tr>`).join("")}</tbody></table></div></div>` : "") +
          `</div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">保存回款登记</button></div></form>`,
        );
        $("#projectPaymentVoucher")?.addEventListener("change", (event) => {
          pendingPaymentVoucherFiles = [...(event.target.files || [])];
          const host = $("#projectPaymentVoucherFiles");
          if (host) host.innerHTML = paymentVoucherFilesHtml();
        });
        $("#projectPaymentForm").onsubmit = (event) => {
          event.preventDefault();
          submitProjectPayment(project.id);
        };
      }
      function submitProjectPayment(projectId) {
        const project = projectById(projectId);
        if (!project || !canRegisterProjectPayment(project)) return toast("当前项目不可登记回款");
        const amount = parseWanMoney($("#projectPaymentAmount")?.value?.trim() || "");
        const remaining = projectPaymentRemainingAmount(project);
        let valid = true;
        if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) {
          $("#err-projectPaymentAmount").textContent = `请输入大于0且不超过剩余待回款${formatProjectAmount(remaining)}万元的金额`;
          valid = false;
        }
        const voucherError = validateAttachmentFiles(pendingPaymentVoucherFiles, true);
        if (voucherError) {
          $("#err-projectPaymentVoucher").textContent = voucherError;
          valid = false;
        }
        if (!valid) return;
        const operationTime = projectNow();
        const record = {
          id: paymentRecordId(project),
          amount,
          note: $("#projectPaymentNote")?.value?.trim() || "",
          vouchers: pendingPaymentVoucherFiles.map((file, index) => ({
            id: `RCF-${project.id}-${Date.now()}-${index}`,
            name: file.name,
            size: file.size,
            kind: amountConfirmationFileKind(file),
          })),
          recordedBy: currentUser.name,
          recordedAt: operationTime,
        };
        project.paymentRecords = [...projectPaymentRecords(project), record];
        const before = projectPaymentReceivedAmount(project) - amount;
        const after = projectPaymentReceivedAmount(project);
        const historyEvent = createProjectHistoryEvent(project, "登记项目回款", { time: operationTime });
        appendProjectHistoryChange(historyEvent, "累计已回款（含税，万元）", formatProjectAmount(before), formatProjectAmount(after), "时间与金额");
        appendProjectHistorySummary(historyEvent, `本次登记 ${formatProjectAmount(amount)} 万元；凭证 ${record.vouchers.map(file => file.name).join("、")}${record.note ? `；备注 ${record.note}` : ""}`, "时间与金额");
        normalizeProjectLifecycle(project, historyEvent, operationTime);
        commitProjectHistoryEvent(historyEvent);
        const paymentCompleted = projectPaymentComplete(project);
        if (currentPage === "project-payments" && paymentCompleted) projectPaymentTab = "completed";
        closeOverlay();
        renderPage();
        toast(paymentCompleted ? "回款已登记，待回款已完成" : "回款已登记");
      }
      function projectPaymentQuickOptionsHtml(keyword = "") {
        const normalized = keyword.trim().toLowerCase();
        const projectsForSearch = projectPaymentRegistrationProjects("pending").filter((project) => {
          if (!normalized) return true;
          const customer = projectPaymentListCustomer(project);
          return `${project.id}${project.name}${customer}${projectCurrentOwner(project)}`.toLowerCase().includes(normalized);
        });
        if (!projectsForSearch.length) return '<div class="association-option-empty">没有匹配的待登记项目</div>';
        return projectsForSearch.map((project) => `<button class="association-option" type="button" role="option" data-project-payment-quick="${escapeHtml(project.id)}"><strong>${escapeHtml(project.id)} · ${escapeHtml(project.name)}</strong><span>${escapeHtml(projectPaymentListCustomer(project))} · 剩余 ${formatProjectAmount(projectPaymentRemainingAmount(project))} 万元</span></button>`).join("");
      }
      function openProjectPaymentQuickRegister() {
        if (!canAccessPage("project-payments")) return;
        openModal(`<div class="modal-head"><div class="modal-title">快捷登记回款</div><button class="icon-btn close" data-close>×</button></div><div class="modal-body"><div class="form-group association-combobox project-payment-quick-picker"><label class="form-label" for="projectPaymentQuickSearch">选择项目</label><input class="input" id="projectPaymentQuickSearch" type="search" role="combobox" aria-expanded="false" aria-controls="projectPaymentQuickOptions" autocomplete="off" placeholder="搜索项目编号、名称或客户公司"><div class="association-options" id="projectPaymentQuickOptions" role="listbox" hidden></div></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" id="projectPaymentQuickContinue" type="button" disabled>继续登记</button></div>`);
        const search = $("#projectPaymentQuickSearch");
        const options = $("#projectPaymentQuickOptions");
        const continueButton = $("#projectPaymentQuickContinue");
        let selectedProjectId = "";
        const hideOptions = () => {
          if (!options) return;
          options.hidden = true;
          search?.setAttribute("aria-expanded", "false");
        };
        const showOptions = (keyword = "") => {
          if (!options) return;
          options.innerHTML = projectPaymentQuickOptionsHtml(keyword);
          options.hidden = false;
          search?.setAttribute("aria-expanded", "true");
          options.querySelectorAll("[data-project-payment-quick]").forEach((button) => {
            button.onclick = () => {
              const project = projectById(button.dataset.projectPaymentQuick);
              if (!project) return;
              selectedProjectId = project.id;
              search.value = `${project.id} · ${project.name}`;
              continueButton.disabled = false;
              hideOptions();
            };
          });
        };
        search?.addEventListener("focus", () => showOptions(search.value));
        search?.addEventListener("input", (event) => {
          selectedProjectId = "";
          if (continueButton) continueButton.disabled = true;
          showOptions(event.target.value);
        });
        continueButton?.addEventListener("click", () => {
          if (!selectedProjectId) return;
          closeOverlay();
          openProjectPaymentModal(selectedProjectId);
        });
      }
      function projectAmountConfirmationCustomerName(project) {
        return project?.customerSnapshot?.name || customers.find((item) => String(item.id) === String(project?.customerId))?.name || "—";
      }
      function projectAmountConfirmationPlatformCompanyName(project) {
        return project?.companyName || platformCompanies.find((item) => String(item.id) === String(project?.companyId))?.name || "—";
      }
      function projectAmountConfirmationInfoHtml(project) {
        const reference = projectAmountConfirmationReference(project);
        const fields = [
          ["项目名称", project?.name || "—"],
          ["客户名称", projectAmountConfirmationCustomerName(project)],
          ["项目类型", project?.type || "—"],
          ["资源类型", project?.resourceType || "—"],
          ["合作形式", projectCooperationLabel(project?.cooperation) || "—"],
        ];
        if (project?.cooperation === "走账合作") {
          fields.push(["平台公司名称", projectAmountConfirmationPlatformCompanyName(project)]);
          fields.push(["管理费比例", reference.managementFeeRate == null ? "—" : formatConfigPercent(reference.managementFeeRate)]);
        }
        return fields.map(([label, value]) => `<div class="project-amount-confirmation-info-item"><span class="project-amount-confirmation-info-label">${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong></div>`).join("");
      }
      function openProjectAmountConfirmationModal() {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canAccessPage("project-detail") || !projectIsVisibleToCurrentUser(project) || !canConfirmProjectAmount(project)) return;
        const pending = pendingProjectAmountApproval(project);
        if (pending) return openApprovalDetail(pending.id);
        pendingAmountConfirmationFiles = [];
        const reference = projectAmountConfirmationReference(project);
        const initialFinalSettlementAmount = projectSettlementAmountFromFinalProjectAmount(project, reference.projectAmount);
        const terminationReference = project.stage === "已中止" && project.terminationInvolvesSettlement
          ? `<div class="project-amount-confirmation-note">中止应结算金额（含税，万元）：${formatProjectAmount(project.terminationSettlementAmount)}，仅作参考</div>`
          : "";
        const formulaText = projectSettlementFormulaText(project.cooperation);
        openModal(
          `<div class="modal-head"><div class="modal-title">确认项目金额</div><button class="icon-btn close" data-close>×</button></div>` +
            `<form id="projectAmountConfirmationForm" class="project-config-form project-amount-confirmation-form" novalidate><div class="modal-body project-amount-confirmation-body">` +
            `<section class="project-amount-confirmation-context"><div class="section-title">原项目信息</div><div class="project-amount-confirmation-info">${projectAmountConfirmationInfoHtml(project)}</div></section>` +
            `<div class="project-amount-confirmation-columns">` +
            `<section class="project-amount-confirmation-panel"><div class="section-title">原金额</div><div class="project-amount-confirmation-field"><div class="form-label">原项目金额（含税，万元）</div><div class="project-amount-confirmation-value">${formatProjectAmount(reference.projectAmount)}</div><div class="list-sub">与客户签合同的金额</div></div><div class="project-amount-confirmation-field"><div class="form-label">原结账金额（含税，万元）</div><div class="project-amount-confirmation-value">${formatProjectAmount(reference.settlementAmount)}</div><div class="list-sub">按原管理费规则计算的结账金额</div>${terminationReference}</div></section>` +
            `<section class="project-amount-confirmation-panel"><div class="section-title">最终金额</div><div class="form-group"><label class="form-label" for="projectFinalProjectAmount"><span class="required-marker">*</span>最终项目金额（含税，万元）</label><input class="input" id="projectFinalProjectAmount" type="number" min="0" step="0.000001" value="${wanMoneyInput(reference.projectAmount)}"><div class="field-error" id="err-finalProjectAmount"></div></div><div class="project-amount-confirmation-field is-calculated"><div class="form-label">最终结账金额（含税，万元）</div><div class="project-amount-confirmation-value" id="projectFinalSettlementAmountPreview">${initialFinalSettlementAmount == null ? "—" : formatProjectAmount(initialFinalSettlementAmount)}</div><div class="list-sub">${escapeHtml(formulaText || "按合作形式计算")}</div></div></section>` +
            `</div>` +
            `<div id="projectAmountConfirmationDifferenceFields" class="hidden">` +
            `<div class="form-group"><label class="form-label" for="projectAmountConfirmationReason"><span class="required-marker">*</span>金额不一致说明</label><textarea class="input" id="projectAmountConfirmationReason" rows="3" placeholder="请填写最终项目金额与原项目金额的差异原因"></textarea><div class="field-error" id="err-amountConfirmationReason"></div></div>` +
            `<div class="form-group"><label class="form-label" for="projectAmountConfirmationAttachment">金额确认附件（选填）</label><input class="input" id="projectAmountConfirmationAttachment" type="file" multiple accept=".jpg,.jpeg,.png,.gif,.webp,.mp4,.mov,.webm,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"><div class="list-sub" id="projectAmountConfirmationFiles">未选择附件</div></div>` +
            approvalPeopleHtml("project-settlement","project",project.id) +
            `</div>` +
            `</div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">确认金额</button></div></form>`,
        );
        const amountInput = $("#projectFinalProjectAmount");
        amountInput?.addEventListener("input", () => refreshAmountConfirmationDifferenceFields(project));
        refreshAmountConfirmationDifferenceFields(project);
        $("#projectAmountConfirmationAttachment")?.addEventListener("change", (event) => {
          pendingAmountConfirmationFiles = [...(event.target.files || [])];
          const host = $("#projectAmountConfirmationFiles");
          if (host) host.innerHTML = amountConfirmationAttachmentsHtml();
        });
        $("#projectAmountConfirmationForm").onsubmit = (event) => {
          event.preventDefault();
          submitProjectAmountConfirmation();
        };
      }
      function submitProjectAmountConfirmation() {
        const project = projectById(selectedProjectId);
        if (!project || !canConfirmProjectAmount(project)) return toast("当前项目不可确认金额");
        const pending = pendingProjectAmountApproval(project);
        if (pending) return toast("该项目已有未结束的金额审批");
        const raw = $("#projectFinalProjectAmount")?.value?.trim() || "";
        const finalProjectAmount = parseWanMoney(raw);
        const reference = projectAmountConfirmationReference(project);
        const finalSettlementAmount = projectSettlementAmountFromFinalProjectAmount(project, finalProjectAmount);
        if (raw === "" || !Number.isFinite(finalProjectAmount) || finalProjectAmount < 0 || !Number.isFinite(Number(reference.projectAmount)) || reference.projectAmount == null || finalSettlementAmount == null) {
          $("#err-finalProjectAmount").textContent = "请填写不小于0且最多6位小数的最终项目金额";
          return;
        }
        const differs = round2(finalProjectAmount) !== round2(reference.projectAmount);
        const reason = differs ? ($("#projectAmountConfirmationReason")?.value?.trim() || "") : "";
        if (differs && !reason) {
          $("#err-amountConfirmationReason").textContent = "最终项目金额与原项目金额不一致，请填写说明";
          return;
        }
        const operationTime = projectNow();
        const attachments = differs ? pendingAmountConfirmationFiles.map((file, index) => ({
          id: `AMT-${project.id}-${Date.now()}-${index}`,
          name: file.name, size: file.size, kind: amountConfirmationFileKind(file),
          addedBy: currentUser.name, addedAt: operationTime,
        })) : [];
        const amountConfirmation = {
          amount: finalSettlementAmount,
          finalProjectAmount,
          finalSettlementAmount,
          reference: { ...reference }, stage: project.stage,
          reason, attachments, submittedBy: currentUser.name, submittedAt: operationTime,
        };
        if (differs && !approvalDirect()) {
          return submitBusinessApproval({
            templateKey: "project-settlement", title: `项目金额确认 · ${project.name}`,
            targetKind: "project", targetId: project.id, targetObject: `${project.id} · ${project.name}`, reason,
            formData: {
              projectId: project.id,
              projectName: project.name,
              customerName: projectAmountConfirmationCustomerName(project),
              projectType: project.type,
              resourceType: project.resourceType,
              cooperation: projectCooperationLabel(project.cooperation),
              ...(project.cooperation === "走账合作" ? {
                platformCompanyName: projectAmountConfirmationPlatformCompanyName(project),
                managementFeeRate: reference.managementFeeRate == null ? "" : String(reference.managementFeeRate),
              } : {}),
              originalProjectAmount: wanMoneyInput(reference.projectAmount),
              originalSettlementAmount: wanMoneyInput(reference.settlementAmount),
              finalProjectAmount: wanMoneyInput(finalProjectAmount),
              finalSettlementAmount: wanMoneyInput(finalSettlementAmount),
              ...(project.stage === "已中止" ? { terminationSettlementReference: wanMoneyInput(project.terminationSettlementAmount) } : {}),
              reason,
              ...(attachments.length ? { attachments: attachments.map((file) => file.name).join("、") } : {}),
            },
            extra: { amountConfirmation },
          });
        }
        confirmProjectSettlementAmount(project, amountConfirmation);
        closeOverlay();
        renderPage();
        toast("金额已确认，已生成待回款待办");
      }
      function confirmProjectSettlementAmount(project, submission, approval = null) {
        const operationTime = approval?.decidedAt || submission.submittedAt;
        const finalProjectAmount = Number.isFinite(Number(submission.finalProjectAmount)) ? Number(submission.finalProjectAmount) : null;
        const finalSettlementAmount = Number.isFinite(Number(submission.finalSettlementAmount)) ? Number(submission.finalSettlementAmount) : Number(submission.amount);
        const historyEvent = createProjectHistoryEvent(project, "确认项目金额", { time: operationTime });
        historyEvent.operator = submission.submittedBy;
        if (finalProjectAmount != null) appendProjectHistoryChange(historyEvent, "最终项目金额（含税，万元）", "待确认", formatProjectAmount(finalProjectAmount), "时间与金额");
        appendProjectHistoryChange(historyEvent, "最终结账金额（含税，万元）", "待确认", formatProjectAmount(finalSettlementAmount), "时间与金额");
        if (submission.reason) appendProjectHistoryChange(historyEvent, "金额不一致说明", "—", submission.reason, "时间与金额");
        if (approval) appendProjectHistorySummary(historyEvent, `审批：${approval.code}；处理人：${approval.decidedBy}；通过时间：${approval.decidedAt}`, "时间与金额");
        if (finalProjectAmount != null) project.finalProjectAmount = finalProjectAmount;
        project.finalSettlementAmount = finalSettlementAmount;
        project.finalReceivableAmount = finalSettlementAmount;
        project.amountConfirmationReason = submission.reason;
        project.amountConfirmationAttachments = submission.attachments;
        project.amountConfirmedBy = submission.submittedBy;
        project.amountConfirmedAt = operationTime;
        if (approval) project.amountConfirmationApprovalCode = approval.code;
        normalizeProjectLifecycle(project, historyEvent, operationTime);
        commitProjectHistoryEvent(historyEvent);
      }
      function openProjectDeliveryModal() {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canAccessPage("project-detail") || !projectIsVisibleToCurrentUser(project) || !canConfirmProjectDelivery(project) || project.deliveryConfirmed) return;
        const context = projectMaterialOperationContext(project);
        openModal(`<div class="modal-head"><div class="modal-title">确认 AI 软件项目交付</div><button class="icon-btn close" data-close>×</button></div><div class="modal-body"><label class="form-label" for="projectActualDelivery"><span class="required-marker">*</span>实际交付时间</label><input class="input" id="projectActualDelivery" type="datetime-local" min="${project.startTime.replace(' ', 'T')}" max="${projectNow().slice(0,16).replace(' ', 'T')}" value=""><div class="field-error" id="err-actualDelivery"></div></div><div class="modal-foot"><button class="btn" data-close>取消</button><button class="btn btn-primary" id="confirmProjectDelivery">确认交付</button></div>`);
        $("#confirmProjectDelivery").onclick = () => {
          if (projectMaterialOperationContextIsCurrent(context)) handleProjectConfirmDelivery();
        };
      }
      function handleProjectConfirmDelivery() {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canAccessPage("project-detail") || !projectIsVisibleToCurrentUser(project) || !canConfirmProjectDelivery(project) || project.deliveryConfirmed)
          return;
        const operationTime = projectNow();
        const actual = ($("#projectActualDelivery")?.value || "").replace("T", " ");
        const value = projectMomentValue(actual);
        const validDate = Number.isFinite(value) && new Date(value).toISOString().slice(0,16).replace("T", " ") === actual;
        if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(actual) || !validDate || actual < project.startTime || actual > operationTime.slice(0,16)) {
          $("#err-actualDelivery").textContent = "请填写项目开始至当前时间内的实际交付时间";
          return;
        }
        const historyEvent = createProjectHistoryEvent(
          project,
          "确认项目交付",
          { operator: currentUser.name, time: operationTime },
        );
        project.actualDeliveryTime = actual;
        appendProjectHistoryChange(historyEvent, "实际交付时间", "未填写", actual, "时间与金额");
        project.deliveryConfirmed = true;
        project.deliveryConfirmedBy = currentUser.name;
        project.deliveryConfirmedAt = operationTime;
        normalizeProjectLifecycle(project, historyEvent, operationTime);
        commitProjectHistoryEvent(historyEvent);
        closeOverlay();
        renderPage();
      }
      function submitProjectDelete(projectId) {
        const project = projectById(projectId);
        if (!project || !canDeleteProject(project) || isProjectDeleted(project)) {
          closeOverlay();
          return toast("当前项目已不存在或无权删除");
        }
        const now = projectNow();
        project.deletedAt = now;
        project.deletedBy = currentUser.name;
        project.deletedStage = project.stage;
        project.deletedAmount = project.amount;
        const historyEvent = createProjectHistoryEvent(project, "删除项目", { time: now });
        appendProjectHistoryFact(historyEvent, "删除状态", "正常记录", "已删除");
        appendProjectHistoryFact(historyEvent, "原项目阶段", project.stage, project.stage);
        commitProjectHistoryEvent(historyEvent);
        closeOverlay();
        currentPage = "projects";
        selectedProjectId = "";
        window.history.replaceState(null, "", "#projects");
        renderPage();
        toast("项目已删除，历史记录已保留");
      }
      function openProjectDeleteModal(projectId = selectedProjectId) {
        const project = projectById(projectId);
        if (!project || !canDeleteProject(project) || isProjectDeleted(project)) return;
        openModal(`<div class="modal-head project-modal-head"><div class="modal-title">删除项目</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><form id="projectDeleteForm" class="project-config-form" novalidate><div class="modal-body project-modal-body"><p class="role-note danger-note">确认删除“${escapeHtml(project.name)}”（${escapeHtml(project.id)}）？删除后项目从正常列表、当前统计、立项候选和框架额度中排除，原编号、阶段、资料、历史及商机关联保留。</p></div><div class="modal-foot project-modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-danger" type="submit">确认删除</button></div></form>`);
        document.querySelector("#projectDeleteForm").onsubmit = (event) => {
          event.preventDefault();
          submitProjectDelete(projectId);
        };
      }
      function submitProjectCancel() {
        const project = projectById(selectedProjectId);
        if (!project) {
          closeOverlay();
          return;
        }
        normalizeProjectLifecycle(project);
        if (!canCancelProject(project)) {
          closeOverlay();
          renderPage();
          return;
        }
        const reason = ($("#projectCancelReason")?.value || "").trim();
        if (reason.length < 5 || reason.length > 500) {
          const el = $("#err-cancelReason");
          if (el) el.textContent = "取消原因需填写 5-500 字";
          return;
        }
        if (!approvalDirect()) {
          return submitBusinessApproval({
            templateKey: "project-cancel", title: `取消项目 · ${project.name}`,
            formData: { projectId: project.id, reason }, reason,
            targetObject: `项目 · ${project.name}`, targetKind: "project", targetId: project.id,
          });
        }
        applyProjectCancellation(project, reason, currentUser.name);
        closeOverlay();
        renderPage();
      }
      function applyProjectCancellation(project, reason, operator) {
        const oldStage = project.stage;
        const operationTime = projectNow();
        project.cancelReason = reason;
        project.cancelledOwner = projectCurrentOwner(project);
        project.cancelledBy = operator;
        project.cancelledAt = operationTime;
        project.stage = "已取消";
        project.todos = [];
        const historyEvent = createProjectHistoryEvent(project, "取消项目", {
          operator, reason,
          time: operationTime,
        });
        appendProjectHistoryChange(
          historyEvent,
          "项目状态",
          oldStage,
          "已取消",
          "状态变更",
        );
        appendProjectHistoryFact(historyEvent, "触发摘要", "有权人确认取消");
        commitProjectHistoryEvent(historyEvent);
      }
      function openProjectCancelModal() {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canCancelProject(project)) return;
        openModal(
          `<div class="modal-head project-modal-head"><div class="modal-title">确认取消项目</div><button class="icon-btn close" data-close>×</button></div>` +
            '<form id="projectCancelForm" class="project-config-form"><div class="modal-body project-modal-body">' +
            '<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>取消原因</label><textarea class="input" id="projectCancelReason" rows="3" maxlength="500"></textarea><div class="field-error" id="err-cancelReason"></div></div>' +
            approvalPeopleHtml("project-cancel","project",project.id) +
            `</div><div class="modal-foot project-modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">${approvalDirect() ? "确认取消项目" : "提交审批"}</button></div></form>`,
        );
        $("#projectCancelForm").onsubmit = (event) => {
          event.preventDefault();
          submitProjectCancel();
        };
      }
      function projectTerminationCheckoutPreview(project, amount) {
        if (project.cooperation === "走账合作" && (project.snapshot?.managementFeeRate == null || project.snapshot.managementFeeRate === "")) return null;
        return projectSettlementAmountFromFinalProjectAmount(project, amount);
      }
      function applyProjectTermination(project, reason, settles, amount, checkout, operator) {
        const time = projectNow();
        const event = createProjectHistoryEvent(project,"中止项目",{operator,reason,time});
        appendProjectHistoryChange(event,"项目状态",project.stage,"已中止","状态变更");
        Object.assign(project, {
          stage:"已中止", terminatedOwner:projectCurrentOwner(project), terminatedAt:time, terminatedBy:operator, terminationReason:reason,
          terminationInvolvesSettlement:settles, terminationProjectAmount:settles ? amount : null,
          terminationSettlementAmount:settles ? checkout : null, todos:settles ? ["金额确认"] : [],
        });
        commitProjectHistoryEvent(event);
        normalizeProjectLifecycle(project);
      }
      function submitProjectTermination() {
        const project = projectById(selectedProjectId);
        if (!project) {
          closeOverlay();
          return;
        }
        normalizeProjectLifecycle(project);
        if (!canTerminateProject(project)) {
          closeOverlay();
          renderPage();
          return;
        }
        const settlementChoice = document.querySelector(
          'input[name="projectTerminationSettlement"]:checked',
        )?.value;
        const amountRaw = ($("#projectTerminationAmount")?.value || "").trim();
        const reason = ($("#projectTerminationReason")?.value || "").trim();
        const settlementError = $("#err-terminationSettlement");
        const amountError = $("#err-terminationAmount");
        const reasonError = $("#err-terminationReason");
        if (settlementError) settlementError.textContent = "";
        if (amountError) amountError.textContent = "";
        if (reasonError) reasonError.textContent = "";
        let invalid = false;
        if (!settlementChoice) {
          if (settlementError)
            settlementError.textContent = "请选择是否涉及金额结算";
          invalid = true;
        }
        const involvesSettlement = settlementChoice === "yes";
        const amountFormatValid = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(
          amountRaw,
        );
        const amount = parseWanMoney(amountRaw);
        if (
          involvesSettlement &&
          (!amountRaw || !amountFormatValid || !Number.isFinite(amount) || amount <= 0)
        ) {
          if (amountError)
            amountError.textContent = "请填写大于 0 且最多6位小数的项目金额（含税，万元）";
          invalid = true;
        }
        if (reason.length < 5 || reason.length > 500) {
          if (reasonError) reasonError.textContent = "中止原因需填写 5-500 字";
          invalid = true;
        }
        if (project.resourceType === "框架服务" && involvesSettlement && !invalid) {
          if (Math.round(amount * 100) > Math.round(projectFrameworkUsage(project.frameworkId, project.id).available * 100)) {
            if (amountError) amountError.textContent = "框架待使用金额不足";
            invalid = true;
          }
        }
        const checkout = involvesSettlement && !invalid ? projectTerminationCheckoutPreview(project, amount) : null;
        if (involvesSettlement && !invalid && checkout == null) {
          if (amountError) amountError.textContent = "项目管理费比例不可用，请核实后重试";
          invalid = true;
        }
        if (invalid) return;

        if (approvalDirect()) {
          applyProjectTermination(project, reason, involvesSettlement, amount, checkout, currentUser.name);
          closeOverlay(); renderPage(); return toast("项目已中止");
        }
        submitBusinessApproval({
          templateKey: "project-terminate",
          title: `中止项目 · ${project.name}`,
          formData: {
            projectId: project.id,
            settlement: involvesSettlement ? "是" : "否",
            ...(involvesSettlement ? { terminationProjectAmount: amountRaw, settlementAmount: wanMoneyInput(checkout) } : {}),
            reason,
          },
          reason,
          targetObject: `项目 · ${project.name}`,
          targetKind: "project",
          targetId: project.id,
          extra: {
            terminationInvolvesSettlement: involvesSettlement,
            terminationProjectAmount: involvesSettlement ? amount : null,
            terminationSettlementAmount: involvesSettlement ? checkout : null,
            previousProjectStage: project.stage,
            projectOwner: projectCurrentOwner(project),
          },
        });
      }
      function openProjectTerminationModal() {
        const project = projectById(selectedProjectId);
        if (!project) return;
        normalizeProjectLifecycle(project);
        if (!canTerminateProject(project)) return;
        const originalFields = [
          ["项目编号", project.id],
          ["项目名称", project.name],
          ["客户公司", projectCustomerFacts(project)?.name || "—"],
          ["项目类型", project.type],
          ["开始时间", project.startTime],
          ["结束时间", project.endTime],
          ["合作形式", projectCooperationLabel(project.cooperation)],
          ...(project.cooperation === "走账合作" ? [["管理费比例", formatConfigPercent(project.snapshot?.managementFeeRate)]] : []),
          ["项目金额（含税，万元）", formatProjectAmount(project.amount)],
          ["结账金额（含税，万元）", formatProjectAmount(project.settlementAmount)],
        ];
        const originalInfo = originalFields.map(([label, value]) =>
          `<div class="detail-item"><label>${escapeHtml(label)}</label><div>${escapeHtml(value || "—")}</div></div>`
        ).join("");
        openModal(
          '<div class="modal-head project-modal-head"><div class="modal-title">中止项目</div><button class="icon-btn close" data-close>×</button></div>' +
            '<form id="projectTerminationForm" class="project-config-form" novalidate><div class="modal-body project-modal-body project-termination-compare">' +
            `<section class="project-termination-original" aria-label="项目原有信息"><h3>项目原有信息</h3><div class="project-termination-facts">${originalInfo}</div></section>` +
            '<section class="project-termination-current" aria-label="本次中止结算"><h3>本次中止结算</h3>' +
            '<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>是否涉及金额结算</label><div class="choice-grid"><label class="check-row"><input type="radio" name="projectTerminationSettlement" value="yes"><span>是</span></label><label class="check-row"><input type="radio" name="projectTerminationSettlement" value="no"><span>否</span></label></div><div class="field-error" id="err-terminationSettlement"></div></div>' +
            '<div class="form-group" id="projectTerminationAmountGroup" style="display:none"><label class="form-label" for="projectTerminationAmount"><span class="required-marker" aria-hidden="true">*</span>项目金额（含税，万元）</label><input class="input" id="projectTerminationAmount" type="number" min="0.000001" step="0.000001" value=""><div class="field-error" id="err-terminationAmount"></div></div>' +
            '<div class="form-group" id="projectTerminationCheckoutGroup" style="display:none"><label class="form-label">结账金额（含税，万元）</label><div class="input readonly" id="projectTerminationCheckoutAmount">—</div><div class="list-sub">平台合作按项目费率扣除管理费，其他合作形式的结账金额等于项目金额</div></div>' +
            '<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>中止原因</label><textarea class="input" id="projectTerminationReason" rows="3" maxlength="500"></textarea><div class="field-error" id="err-terminationReason"></div></div>' +
            '</section>' + approvalPeopleHtml("project-terminate","project",project.id) + '</div><div class="modal-foot project-modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">' + (approvalDirect() ? "确认中止" : "提交审批") + '</button></div></form>',
        );
        const updateSettlementFields = () => {
          const choice = document.querySelector(
            'input[name="projectTerminationSettlement"]:checked',
          )?.value;
          const group = $("#projectTerminationAmountGroup");
          const amountInput = $("#projectTerminationAmount");
          if (group) group.style.display = choice === "yes" ? "" : "none";
          if (choice !== "yes" && amountInput) amountInput.value = "";
          const settlementError = $("#err-terminationSettlement");
          const amountError = $("#err-terminationAmount");
          if (settlementError) settlementError.textContent = "";
          if (amountError) amountError.textContent = "";
          const checkoutGroup = $("#projectTerminationCheckoutGroup");
          if (checkoutGroup) checkoutGroup.style.display = choice === "yes" ? "" : "none";
          const checkoutAmount = $("#projectTerminationCheckoutAmount");
          const amount = parseWanMoney(amountInput?.value?.trim() || "");
          if (checkoutAmount)
            checkoutAmount.textContent = choice === "yes" && Number.isFinite(amount)
              ? formatProjectAmount(projectTerminationCheckoutPreview(project, amount))
              : "—";
        };
        document
          .querySelectorAll('input[name="projectTerminationSettlement"]')
          .forEach((input) => (input.onchange = updateSettlementFields));
        $("#projectTerminationAmount").oninput = updateSettlementFields;
        $("#projectTerminationForm").onsubmit = (event) => {
          event.preventDefault();
          submitProjectTermination();
        };
      }
      function bindProjectFormEvents() {
        document.querySelectorAll("[data-project-create]").forEach((button) => {
          button.onclick = () => {
            currentPage = "project-create";
            window.history.replaceState(null, "", "#project-create");
            renderPage();
          };
        });
        document.querySelectorAll("[data-project-edit]").forEach((button) => {
          button.onclick = () => {
            currentPage = "project-edit";
            window.history.replaceState(null, "", "#project-edit");
            renderPage();
          };
        });
        document.querySelectorAll("[data-project-cancel]").forEach((button) => {
          button.onclick = () => {
            if (currentPage === "project-edit") {
              currentPage = "project-detail";
              window.history.replaceState(null, "", "#project-detail");
            } else {
              currentPage = "projects";
              window.history.replaceState(null, "", "#projects");
            }
            renderPage();
          };
        });
        const form = $("#projectForm");
        if (!form) return;
        bindInstructorSelects(form);
        bindIndependentCourseControls();
        const editing = currentPage === "project-edit";
        const editingProject = editing ? projectById(selectedProjectId) : null;
        if (editingProject) normalizeProjectLifecycle(editingProject);
        const editMode = editing ? projectEditMode(editingProject) : null;
        const stageEdit =
          editMode === "in-progress" || editMode === "delivered";
        if (stageEdit) {
          refreshProjectTeacherCandidates();
          if (editMode === "in-progress") {
            const stageEnd = $("#pfStageEnd");
            const confirmedDays = $("#pfDays");
            if (stageEnd)
              stageEnd.onchange = () => {
                refreshProjectFormDays(editingProject.startTime);
                refreshStageProjectAmounts(editingProject);
                refreshProjectTeacherCandidates();
              };
            if (confirmedDays)
              confirmedDays.oninput = () => {
                confirmedDays.dataset.userEdited = "true";
                refreshStageProjectAmounts(editingProject);
              };
            refreshStageProjectAmounts(editingProject);
          }
          form.onsubmit = (event) => {
            event.preventDefault();
            handleProjectFormSubmit(editing);
          };
          return;
        }
        if (!editing) $("#pfOpportunity").onchange = refreshProjectFormDynamics;

        const resourceSelect = $("#pfResource");
        if (resourceSelect) {
          resourceSelect.onchange = () => {
            if (!editing) { refreshProjectFormDynamics(); return; }
            const resourceType = resourceSelect.value;
            const fixedCooperation = resourceType === "平台师资合作" ? "师资合作" : "";
            $("#pfCooperation").innerHTML =
              '<option value="">请选择合作形式</option>' +
              projectCooperationOptions(resourceType, editingProject)
                .map((item) => `<option value="${item}">${projectCooperationLabel(item, true)}</option>`)
                .join("");
            $("#pfCooperation").value = fixedCooperation || (resourceType === "独立项目" ? "独立交付" : "");
            $("#pfCooperation").disabled = !resourceType || Boolean(fixedCooperation);
            refreshProjectFormDynamics();
          };
        }
        const packageSelect = $("#pfPackage");
        if (packageSelect) {
          packageSelect.onchange = () => {
            const pkg = projectPackages.find(
              (item) => item.id === packageSelect.value,
            );
            $("#pfDirection").innerHTML =
              '<option value="">请选择课程</option>' +
              (pkg?.directions || [])
                .map((item) => `<option value="${item.intro}">${item.intro}</option>`)
                .join("");
            $("#pfDirection").value = "";
            refreshProjectFormAmounts();
            refreshProjectTeacherCandidates();
          };
        }
        const cooperationSelect = $("#pfCooperation");
        if (cooperationSelect)
          cooperationSelect.onchange = refreshProjectFormDynamics;
        const amountInput = $("#pfAmount");
        if (amountInput) amountInput.oninput = refreshProjectFormAmounts;
        $("#pfManagementFeeRate").oninput = refreshProjectFormAmounts;
        ["#pfDirection", "#pfCompany"].forEach((selector) => {
          const el = $(selector);
          if (el) el.onchange = () => { refreshProjectFormAmounts(); refreshProjectTeacherCandidates(); };
        });
        const confirmedDays = $("#pfDays");
        if (confirmedDays)
          confirmedDays.oninput = () => {
            confirmedDays.dataset.userEdited = "true";
            refreshProjectFormAmounts();
          };
        const startEl = $("#pfStart");
        const endEl = $("#pfEnd");
        if (startEl)
          startEl.onchange = () => {
            refreshProjectFormDays();
            refreshProjectFormAmounts();
            refreshProjectTeacherCandidates();
          };
        if (endEl)
          endEl.onchange = () => {
            refreshProjectFormDays();
            refreshProjectFormAmounts();
            refreshProjectTeacherCandidates();
          };
        const customerSelect = $("#pfCustomer");
        if (customerSelect && !editing) {
          customerSelect.onchange = refreshProjectFormDynamics;
        }
        refreshProjectFormDynamics();
        form.onsubmit = (event) => {
          event.preventDefault();
          handleProjectFormSubmit(editing);
        };
      }

      function refreshProjectFrameworkOptions() {
        const select = $("#pfFramework");
        if (!select) return;
        const selected = select.value;
        select.innerHTML = projectFrameworkOptions($("#pfCustomer")?.value, selected, currentPage === "project-edit" ? selectedProjectId : "");
      }
      function bindProjectFrameworkEvents() {
        const set=filters=>{frameworkListFilterState={actor:currentUser,filters};if(unifiedTablePaginationStates['m11-frameworks'])unifiedTablePaginationStates['m11-frameworks'].page=1;};
        bindListFilterForm('frameworkListFilters',set,()=>set({}),[['from','to']]);
        document.querySelectorAll("[data-framework-projects]").forEach(button => {
          button.onclick = () => {
            const framework = projectFrameworks.find(item => item.id === button.dataset.frameworkProjects);
            if (!framework || !projectFrameworkCanView(framework)) return;
            const rows = projectFrameworkProjects(framework.id).map(project => {
              const stage = computeProjectStageAndTodos(project).stage;
              const settledTermination = stage === "已中止" && project.terminationInvolvesSettlement;
              const usageStatus = ["已立项", "进行中"].includes(stage) ? "冻结" : ["已交付", "已完成"].includes(stage) || settledTermination ? "已使用" : "不占用";
              const settlementNote = settledTermination ? `<div class="list-sub">结算占用（含税）：${formatProjectAmount(project.terminationSettlementAmount)}万元</div>` : "";
              return `<tr><td>${escapeHtml(project.id)}</td><td style="white-space:normal;overflow-wrap:anywhere">${escapeHtml(project.name)}</td><td>${formatProjectAmount(project.amount)}</td><td>${escapeHtml(stage)}</td><td>${usageStatus}${settlementNote}</td></tr>`;
            }).join("");
            openModal(`<div class="modal-head project-modal-head"><div class="modal-title">关联项目</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><div class="modal-body project-modal-body project-framework-projects"><div class="table-wrap"><table><thead><tr><th style="width:20%">项目编号</th><th style="width:27%">项目名称</th><th style="width:17%">项目金额（含税，万元）</th><th style="width:11%">主阶段</th><th style="width:25%">额度占用状态</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="empty">暂无关联项目</td></tr>'}</tbody></table></div></div><div class="modal-foot"><button class="btn" data-close>关闭</button></div>`);
          };
        });
        document.querySelectorAll("[data-framework-edit]").forEach(button => {
          button.onclick = () => openProjectFrameworkForm(button.dataset.frameworkEdit);
        });
        document.querySelectorAll("[data-framework-toggle]").forEach(button => {
          const actor = currentUser, account = currentAccountKey();
          button.onclick = () => {
            if (actor !== currentUser || account !== currentAccountKey()) return;
            setProjectFrameworkStatus(button.dataset.frameworkToggle, button.dataset.frameworkNext);
          };
        });
        const button = $("#addProjectFramework");
        if (button) button.onclick = () => openProjectFrameworkForm();
      }
      function setProjectFrameworkStatus(frameworkId, nextStatus) {
        if (!isProjectConfigAdmin() || !["启用", "停用"].includes(nextStatus)) return;
        const framework = projectFrameworks.find(item => item.id === frameworkId);
        if (!framework) return;
        if (projectFrameworkStatus(framework) === "已到期") {
          toast("框架已到期，不可编辑或恢复"); renderPage(); return;
        }
        if (framework.status === nextStatus) return;
        framework.status = nextStatus;
        renderPage();
      }
      function openProjectFrameworkForm(frameworkId = "") {
        if (!isProjectConfigAdmin()) return;
        const framework = frameworkId ? projectFrameworks.find(item => item.id === frameworkId) : null;
        if (frameworkId && !framework) return;
        if (framework && projectFrameworkStatus(framework) === "已到期") {
          toast("框架已到期，不可编辑或恢复"); return;
        }
        const actor = currentUser, account = currentAccountKey();
        let submitted = false;
        const customer = framework ? customers.find(item => item.id === framework.customerId) : null;
        const customerInput = framework
          ? `<input class="input" type="text" value="${escapeHtml(customer?.name || "—")}" readonly><input id="fwCustomer" type="hidden" value="${framework.customerId}">`
          : `<select class="input" id="fwCustomer"><option value="">请选择客户公司</option>${customers.filter(item => !item.archived).map(item => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join("")}</select>`;
        openModal(`<div class="modal-head project-modal-head"><div class="modal-title">${framework ? "编辑框架" : "新增框架"}</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><form id="projectFrameworkForm" class="project-config-form project-framework-form" novalidate><div class="modal-body project-modal-body"><div class="form-grid">${framework ? projectFormFieldHtml("fwCode", "框架编号", `<input class="input" value="${escapeHtml(framework.code)}" readonly>`) : ""}${projectFormFieldHtml("fwName", "框架名称", `<input class="input" id="fwName" value="${escapeHtml(framework?.name || "")}">`, true)}${projectFormFieldHtml("fwCustomer", "客户公司", customerInput, true)}${projectFormFieldHtml("fwAmount", "框架金额（含税，万元）", `<input class="input" id="fwAmount" type="number" min="0.000001" step="0.000001" value="${framework ? wanMoneyInput(framework.amount) : ""}">`, true)}${projectFormFieldHtml("fwFrom", "开始日期", `<input class="input" id="fwFrom" type="date" value="${framework?.validFrom || ""}">`, true)}${projectFormFieldHtml("fwTo", "到期日期", `<input class="input" id="fwTo" type="date" value="${framework?.validTo || ""}">`, true)}</div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" type="submit">保存</button></div></form>`);
        $("#projectFrameworkForm").onsubmit = event => {
          event.preventDefault();
          if (submitted || actor !== currentUser || account !== currentAccountKey() || !isProjectConfigAdmin()) return;
          if (framework && !projectFrameworks.includes(framework)) return;
          if (framework && projectFrameworkStatus(framework) === "已到期") {
            toast("框架已到期，不可编辑或恢复"); return;
          }
          const name = $("#fwName").value.trim(), customerId = Number($("#fwCustomer").value);
          const amount = parseWanMoney($("#fwAmount").value.trim()), validFrom = $("#fwFrom").value, validTo = $("#fwTo").value;
          const errors = {};
          if (!name) errors.fwName = "请填写框架名称";
          else if (projectFrameworks.some(item => item !== framework && item.name.trim() === name)) errors.fwName = "框架名称已存在";
          if (framework ? customerId !== framework.customerId : !customers.some(item => item.id === customerId && !item.archived)) errors.fwCustomer = framework ? "客户公司不可修改" : "请选择客户公司";
          if (!Number.isFinite(amount) || amount <= 0) errors.fwAmount = "请填写大于0的框架金额";
          else if (framework && Math.round(amount * 100) < Math.round(projectFrameworkUsage(framework.id).used * 100)) errors.fwAmount = "框架金额不得小于已占用金额";
          if (!validFrom || !validTo) errors.fwTo = "请选择开始日期和到期日期";
          else if (!Number.isFinite(Date.parse(validFrom)) || !Number.isFinite(Date.parse(validTo)) || validFrom > validTo) errors.fwTo = "开始日期不得晚于到期日期";
          else if (framework) {
            const linked = projectFrameworkProjects(framework.id);
            if (linked.some(project => validFrom > project.startTime.slice(0, 10))) errors.fwFrom = "开始日期不得晚于已关联项目的最早开始日期";
            if (linked.some(project => validTo < project.endTime.slice(0, 10))) errors.fwTo = "到期日期不得早于已关联项目的最晚结束日期";
          }
          ["fwName", "fwCustomer", "fwAmount", "fwFrom", "fwTo"].forEach(field => { $("#err-" + field).textContent = errors[field] || ""; });
          if (Object.keys(errors).length) return;
          if (framework) Object.assign(framework, { name, amount, validFrom, validTo });
          else {
            const sequence = Math.max(0, ...projectFrameworks.map(item => Number(item.id.slice(2)))) + 1;
            projectFrameworks.push({ id: "FW" + String(sequence).padStart(3, "0"), code: nextProjectFrameworkCode(), name, customerId, amount, validFrom, validTo, status: "启用" });
          }
          submitted = true;
          closeOverlay(); renderPage();
        };
      }
