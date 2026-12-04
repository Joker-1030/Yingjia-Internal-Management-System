      // Use the original KPI target snapshot; responsibility changes only regroup its customers.
      function coverageCampaignCompanies(campaign) {
        const targets = campaign.targets || {};
        const matches = (values, value) => !values?.length || values.includes(value);
        return customers.filter(company => !company.archived &&
          matches(targets.industries, company.industry) &&
          matches(targets.groups, company.group) &&
          matches(targets.companyLevels, company.level) &&
          (!campaign.targetCompany || company.name === campaign.targetCompany));
      }
      function coverageTaskCompanies(task) {
        const campaign = campaigns.find(item => item.id === task.campaignId);
        return campaign ? coverageCampaignCompanies(campaign).filter(company => customerOwnerName(company) === task.pm) : [];
      }
      function regroupCoverageForResponsibilityChange(changedCustomers, effectiveAt) {
        campaigns.filter(campaign => campaign.category === "关键人覆盖 KPI" &&
          campaign.endDate >= DEMO_TODAY && coverageCampaignCompanies(campaign).some(company => changedCustomers.includes(company)))
          .forEach(campaign => {
            const previousRows = campaign.coverageExecutions || [];
            const groups = new Map();
            coverageCampaignCompanies(campaign).forEach(company => {
              const owner = customerOwnerName(company);
              if (changedCustomers.includes(company) && !responsibilityReceiverIsValid(company, regionForCompany(company), owner)) throw new Error(`${company.name} 无有效接收人`);
              if (!groups.has(owner)) groups.set(owner, []);
              groups.get(owner).push(company);
            });
            const rows = [...groups].map(([owner, companies]) => {
              const covered = companies.filter(company => contacts.some(person => contactIsActive(person) &&
                person.company === company.name &&
                (!campaign.targets?.levels?.length || campaign.targets.levels.includes(person.level)) &&
                (!campaign.targetDepartmentId || person.departmentAtomId === campaign.targetDepartmentId) &&
                (!campaign.targetPositionId || person.positionAtomId === campaign.targetPositionId)));
              const denominator = companies.length, numerator = covered.length;
              const required = Math.ceil(denominator * campaign.targetCoverageRate / 100);
              const previous = previousRows.find(row => row.owner === owner);
              return { owner, region: companies[0].region, denominator, numerator, required,
                targetRate: campaign.targetCoverageRate,
                currentRate: Math.round(numerator / denominator * 1000) / 10,
                status: numerator >= required ? "已达标" : "待完成",
                firstReachedAt: previous?.firstReachedAt && previous.firstReachedAt !== "—" ? previous.firstReachedAt : numerator >= required ? effectiveAt : "—",
                uncovered: companies.filter(company => !covered.includes(company)).map(company => company.name).join("、") || "—",
                updatedAt: effectiveAt };
            });
            const campaignTasks = tasks.filter(task => task.campaignId === campaign.id && task.type === "关键人覆盖 KPI" && !["cancelled", "expired"].includes(task.status));
            campaignTasks.filter(task => !groups.has(task.pm) && task.status !== "done").forEach(task => {
              task.status = "cancelled";
              task.closeReason = "客户责任变更";
              task.closedAt = effectiveAt;
            });
            rows.forEach(row => {
              let task = campaignTasks.find(item => item.pm === row.owner);
              if (!task) {
                const theme = taskThemes.find(item => item.key === `campaign:${campaign.id}`);
                if (!theme) throw new Error("覆盖 KPI 父任务不存在");
                task = { id: Math.max(Date.now(), ...tasks.map(item => Number(item.id) || 0)) + 1,
                  campaignId: campaign.id, parentTaskCode: theme.code, executionCode: nextTaskExecutionCode(theme.code),
                  type: campaign.category, title: `${campaign.name} - ${row.owner}`, person: "公司 + 职级 + 部门 + 岗位覆盖 KPI 待办",
                  company: campaign.targetCompany || "全部目标公司", due: campaign.endDate,
                  requirement: campaign.description, source: "manual", createdAt: effectiveAt };
                tasks.push(task);
              }
              // Finished executions are historical evidence; never rewrite their snapshots.
              if (task.status === "done") return;
              Object.assign(task, { pm: row.owner, region: row.region,
                executorRole: customerResponsibilityRole(groups.get(row.owner)[0]),
                coverageNumerator: row.numerator, coverageDenominator: row.denominator,
                targetCoverageRate: row.targetRate, updatedAt: effectiveAt,
                status: row.status === "已达标" ? "done" : "pending",
                completionType: row.status === "已达标" ? "kpi_achieved" : "",
                completedAt: row.status === "已达标" ? task.completedAt || effectiveAt : "" });
            });
            campaign.coverageExecutions = rows;
            campaign.total = rows.length;
            campaign.done = rows.filter(row => row.status === "已达标").length;
            campaign.updatedAt = effectiveAt;
          });
      }

      function addDays(dateString, days) {
        const [year, month, day] = dateString.split("-").map(Number);
        const d = new Date(Date.UTC(year, month - 1, day));
        d.setUTCDate(d.getUTCDate() + Number(days));
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      }
      function maintenanceBeijingTime(now = new Date()) {
        return new Intl.DateTimeFormat("sv-SE", {
          timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
          hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
        }).format(now).replace(",", "");
      }

      function regularTaskContact(task) {
        return contacts.find((person) => person.company === task.company &&
          (task.personId ? person.id === task.personId : person.name === task.person));
      }

      function pendingCancellationRenewal(task, person) {
        const renewal = task.cancellationRenewal;
        return task.status === "cancelled" && renewal && !renewal.processed &&
          task.personId === person.id && task.company === person.company &&
          renewal.employmentStart === (person.effectiveDate || person.createdAt || "");
      }

      function applyDueCancellationRenewals(today = datePart(maintenanceBeijingTime())) {
        for (const task of tasks) {
          const renewal = task.cancellationRenewal;
          if (!renewal || renewal.processed || renewal.startDate > today) continue;
          const person = regularTaskContact(task);
          const company = person && customers.find((item) => item.name === person.company);
          if (!person || !pendingCancellationRenewal(task, person) || !company ||
              String(company.id) !== renewal.companyId || !contactIsActive(person) ||
              !responsibilityReceiverIsValid(company, regionForCompany(company), customerOwnerName(company))) {
            renewal.processed = true;
            continue;
          }
          ensureRegularTask(person, renewal.startDate, false, { sourceTask: task, renewal, today });
          renewal.processed = true;
        }
      }

      function ensureRegularTask(person, baseDate = DEMO_TODAY, first = false, cancellation = null) {
        const company = customers.find((item) => item.name === person.company);
        if (!company || (!cancellation && tasks.some((task) => pendingCancellationRenewal(task, person)))) return false;
        const duplicate = tasks.some(
          (t) =>
            (t.personId ? t.personId === person.id : t.person === person.name) &&
            t.company === person.company &&
            t.type === "常规维系" &&
            (cancellation ? ["pending", "overdue", "paused"].includes(t.status) &&
              (!t.employmentStart || t.employmentStart === cancellation.renewal.employmentStart) :
              !["done", "cancelled"].includes(t.status)),
        );
        if (duplicate) return false;
        const theme = ensureTaskTheme({
          key: "regular:global",
          type: "常规维系",
          name: "关键人定期维系计划",
          source: "system",
        });
        const parentTaskCode = cancellation?.sourceTask.parentTaskCode || theme.code;
        const level = cancellation?.renewal.level || person.level;
        const cycleDays = cancellation?.renewal.cycleDays || maintenanceConfig.cycles[level] || 30;
        const due = addDays(baseDate, cycleDays);
        tasks.push({
          id: cancellation ? Math.max(0, Date.now(), ...tasks.map((task) => Number(task.id) || 0)) + 1 : Date.now() + Math.floor(Math.random() * 1000),
          parentTaskCode,
          executionCode: nextTaskExecutionCode(parentTaskCode),
          source: "system",
          type: "常规维系",
          title: `联系${person.name}，开展${first ? "首次" : "周期"}维系`,
          personId: person.id,
          person: person.name,
          company: person.company,
          pm: customerOwnerName(company),
          executorRole: customerResponsibilityRole(company),
          region: person.region,
          due,
          status: cancellation && due < cancellation.today ? "overdue" : "pending",
          level,
          ...(cancellation ? {
            createdAt: `${cancellation.today} 00:00:00`,
            employmentStart: cancellation.renewal.employmentStart,
            renewedFromTaskId: cancellation.sourceTask.id,
            cycleDays,
          } : {}),
          requirement:
            maintenanceConfig.requirements[person.level] ||
            "完成客户沟通并记录反馈与下一步行动。",
        });
        return true;
      }

      function datePart(value) {
        return String(value || "").slice(0, 10);
      }

      function dayDiff(from, to) {
        if (!from || !to || to <= from) return 0;
        return Math.ceil(
          (new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) /
            86400000,
        );
      }

      function taskLateCompletionPolicy(task) {
        if (!task) return { allowed: false, cutoff: "" };
        if (task.type === "常规维系")
          return { allowed: true, cutoff: "" };
        if (task.type === "专项维系") {
          const campaign = campaigns.find((item) => item.id === task.campaignId);
          return {
            allowed: Boolean(campaign?.allowLateCompletion),
            cutoff: campaign?.lateCompletionEndDate || "",
          };
        }
        if (["生日关怀", "节假日关怀"].includes(task.type)) {
          const ruleType = task.type === "生日关怀" ? "birthday" : "holiday";
          const rule = ruleData.find(
            (item) =>
              item.type === ruleType &&
              item.status === "启用" &&
              (item.levels === "全部职级" ||
                String(item.levels).split(/[、,，]/).includes(task.level)),
          );
          const allowed = false;
          const days = 0;
          return {
            allowed,
            cutoff:
              task.lateCompletionEndDate ||
              (allowed && days > 0 ? addDays(task.due, days) : ""),
          };
        }
        return { allowed: false, cutoff: "" };
      }

      function lateCompletionBlockReason(task, actualDate) {
        if (!task || actualDate <= task.due) return "";
        const policy = taskLateCompletionPolicy(task);
        if (!policy.allowed) return `${task.type}不允许逾期补完成`;
        if (policy.cutoff && actualDate > policy.cutoff)
          return `已超过补完成截止日期 ${policy.cutoff}`;
        return "";
      }

      function finalizeTaskCompletion(task, record, completionType) {
        const person = contacts.find((item) =>
          task.personId
            ? item.id === task.personId
            : item.name === task.person && item.company === task.company,
        );
        task.status = "done";
        task.completedAt = record.date;
        task.completionType = completionType;
        task.recordId = record.id;
        task.everOverdue = task.everOverdue || completionType !== "on_time";
        if (task.everOverdue && !task.firstOverdueAt)
          task.firstOverdueAt = addDays(task.due, 1);
        task.lateDays = dayDiff(task.due, record.date);
        task.entryDelayDays = dayDiff(record.date, datePart(record.createdAt));
        if (task.type === "常规维系" && person)
          ensureRegularTask(person, record.date);
        if (person) {
          person.last = record.date;
          person.status = "健康";
        }
      }

      function acceptLateEntry(task, record, reason, evidenceFiles) {
        record.lateEntryReason = reason.trim();
        record.evidenceFiles = evidenceFiles;
        record.entryDelayDays = dayDiff(record.date, datePart(record.createdAt));
        task.everOverdue = true;
        task.firstOverdueAt = task.firstOverdueAt || addDays(task.due, 1);
        task.entryDelayDays = record.entryDelayDays;
        maintenanceRecords.unshift(record);
        finalizeTaskCompletion(task, record, "late_entry_approved");
      }

      function openCompleteTask(id) {
        const t = tasks.find((x) => x.id === id);
        if (!t || !taskCanTakeAction(t))
          return toast("无权完成该任务");
        const actor = maintenanceActorSnapshot();
        const taskSnapshot = () => JSON.stringify([t.personId, t.person, t.company, t.pm, t.due, t.status]);
        const originalTask = taskSnapshot();
        const taskPerson = () => contacts.find((person) => t.personId ? person.id === t.personId : person.name === t.person && person.company === t.company);
        let submitted = false;
        openModal(
          `<div class="modal-head"><div class="modal-title">${currentUser.fullAccess ? "管理员代办完成" : "提交维系结果"}</div><button class="icon-btn close" data-close>×</button></div><form id="completeForm"><div class="modal-body"><div class="role-note">${t.title}<br>${t.company} · ${t.person} · 业务执行人 ${t.pm} · 截止 ${t.due}</div>${currentUser.fullAccess ? '<div class="form-group" style="margin-top:var(--space-4)"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>代办原因 <span class="panel-sub">5-500 字</span></label><textarea class="input" id="completeProxyReason" minlength="5" maxlength="500" required placeholder="说明管理员代办原因；不会改变业务执行人和 KPI 归属"></textarea></div>' : ""}<div class="form-grid">${maintenanceOpportunityPickerHtml("completeOpportunities")}<div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>维系方式</label><select class="input" id="completeMethod"><option>电话</option><option>微信</option><option>线下拜访</option><option>视频会议</option><option>邮件</option><option>其他</option></select></div><div class="form-group" id="completeOtherMethodGroup" style="display:none"><label class="form-label" for="completeOtherMethod"><span class="required-marker" aria-hidden="true">*</span>其他方式说明</label><input class="input" id="completeOtherMethod" minlength="2" maxlength="30" placeholder="请填写 2-30 字"></div><div class="form-group"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>实际维系日期</label><input class="input" id="completeDate" type="date" max="${DEMO_TODAY}" value="${DEMO_TODAY}" required></div><div class="form-group full"><div class="role-note" id="completionRecognition"></div></div><div class="form-group full" id="lateEntryReasonGroup"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>延迟登记原因</label><textarea class="input" id="lateEntryReason" minlength="5" maxlength="500" placeholder="说明为何未在任务截止前完成系统登记"></textarea></div><div class="form-group full" id="lateEntryEvidenceGroup"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>补录证明材料</label><label class="file-box">＋ 上传能证明实际维系日期的材料<input id="lateEntryEvidence" type="file" accept=".jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" hidden multiple></label><div class="list-sub" id="lateEntryEvidenceNames">至少上传一项</div></div><div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>沟通摘要</label><textarea class="input" id="completeSummary" minlength="5" maxlength="1000" required placeholder="记录本次沟通的重点内容"></textarea></div><div class="form-group full"><label class="form-label"><span class="required-marker" aria-hidden="true">*</span>客户反馈</label><textarea class="input" id="completeFeedback" minlength="5" maxlength="1000" required placeholder="记录客户的明确反馈"></textarea></div><div class="form-group full"><label class="form-label">下一步计划</label><textarea class="input" id="completeNext" maxlength="1000" placeholder="例如：8月18日前提交课程方案"></textarea></div><div class="form-group full"><label class="form-label">维系记录附件</label><label class="file-box">＋ 上传图片或办公文件（单文件≤20MB，最多9个，总计≤100MB）<input id="completeFiles" type="file" accept=".jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" hidden multiple></label></div></div></div><div class="modal-foot"><button class="btn" type="button" data-close>取消</button><button class="btn btn-primary" id="completeSubmit" type="submit">${currentUser.fullAccess ? "确认代办并完成" : "提交并完成任务"}</button></div></form>`,
        );
        const form = $("#completeForm");
        const opportunityPicker = bindMaintenanceOpportunityPicker("completeOpportunities", taskPerson);
        const syncOtherMethod = () => {
          const isOther = $("#completeMethod").value === "其他";
          $("#completeOtherMethodGroup").style.display = isOther ? "block" : "none";
          $("#completeOtherMethod").required = isOther;
          $("#completeOtherMethod").disabled = !isOther;
          $("#completeOtherMethod").setCustomValidity("");
        };
        $("#completeMethod").onchange = syncOtherMethod;
        $("#completeOtherMethod").oninput = () => $("#completeOtherMethod").setCustomValidity("");
        syncOtherMethod();
        const refreshRecognition = () => {
          const actualDate = $("#completeDate").value;
          const wasOverdue = t.status === "overdue" || t.everOverdue;
          const lateEntry = wasOverdue && actualDate <= t.due;
          const lateCompletion = actualDate > t.due;
          $("#lateEntryReasonGroup").style.display = lateEntry ? "block" : "none";
          $("#lateEntryEvidenceGroup").style.display = lateEntry ? "block" : "none";
          $("#lateEntryReason").required = lateEntry;
          $("#completeSubmit").textContent = lateEntry
            ? currentUser.fullAccess
              ? "确认代办并完成补录"
              : "确认补录并完成"
            : currentUser.fullAccess
              ? "确认代办并完成"
              : "提交并完成任务";
          if (lateEntry) {
            $("#completionRecognition").innerHTML = `<strong>认定：按期执行、逾期补录。</strong>提交后完成任务。`;
          } else if (lateCompletion) {
            const blockedReason = lateCompletionBlockReason(t, actualDate);
            $("#completionRecognition").innerHTML = blockedReason
              ? `<strong>${blockedReason}。</strong>可另行新增普通维系记录，但不能完成当前任务。`
              : `<strong>认定：逾期补完成。</strong>计入总完成率，不计入按期完成率。`;
          } else {
            $("#completionRecognition").innerHTML = `<strong>认定：按期完成。</strong>提交后直接完成任务。`;
          }
        };
        $("#completeDate").onchange = refreshRecognition;
        $("#lateEntryEvidence").onchange = () => {
          const names = Array.from($("#lateEntryEvidence").files).map(
            (file) => file.name,
          );
          $("#lateEntryEvidenceNames").textContent = names.length
            ? names.join("、")
            : "至少上传一项";
        };
        refreshRecognition();
        $("#completeForm").onsubmit = (e) => {
          e.preventDefault();
          if (submitted || $("#completeForm") !== form || actor !== maintenanceActorSnapshot() || !salesSupportActorActive() || originalTask !== taskSnapshot())
            return toast("表单已失效，请重新打开");
          const currentPerson = taskPerson();
          const company = customers.find((item) => item.name === currentPerson?.company);
          if (!tasks.includes(t) || !taskCanTakeAction(t) || !currentPerson || !contactIsActive(currentPerson) || !company || company.archived || currentPerson.company !== t.company)
            return toast("当前任务或关键人状态已变化，请重新打开");
          const opportunityIds = opportunityPicker.read(currentPerson);
          if (opportunityIds === null) return;
          const otherField = $("#completeOtherMethod");
          const otherMethod = otherField.value.trim();
          if ($("#completeMethod").value === "其他" && (otherMethod.length < 2 || otherMethod.length > 30)) {
            otherField.setCustomValidity("请填写 2-30 字其他方式说明");
            otherField.reportValidity();
            return;
          }
          const proxyReason = $("#completeProxyReason")?.value.trim() || "";
          if (currentUser.fullAccess && (proxyReason.length < 5 || proxyReason.length > 500))
            return toast("管理员代办原因需填写 5-500 字");
          const date = $("#completeDate").value,
            person = contacts.find((p) =>
              t.personId
                ? p.id === t.personId
                : p.name === t.person && p.company === t.company,
            );
          const completionFiles = Array.from($("#completeFiles").files);
          const completionFileError = validateAttachmentFiles(completionFiles);
          if (completionFileError) return toast(completionFileError);
          const createdAt = recordCreatedAt();
          const record = {
            id: Date.now(),
            taskId: t.id,
            opportunityIds,
            personId: person?.id,
            person: t.person,
            company: t.company,
            method: $("#completeMethod").value,
            otherMethod: $("#completeMethod").value === "其他" ? otherMethod : "",
            date,
            createdAt,
            summary: $("#completeSummary").value,
            feedback: $("#completeFeedback").value,
            next: $("#completeNext").value,
            pm: t.pm,
            region: t.region,
            createdBy: currentUser.name,
            createdByCode: employeeUsageEmployee()?.code || "",
            proxyOperator: currentUser.fullAccess ? currentUser.name : "",
            proxyReason,
            attachments: completionFiles.map((file) => file.name),
          };
          const wasOverdue = t.status === "overdue" || t.everOverdue;
          const lateEntry = wasOverdue && date <= t.due;
          if (lateEntry) {
            const evidenceUploads = Array.from($("#lateEntryEvidence").files);
            const evidenceError = validateAttachmentFiles(evidenceUploads, true);
            if (evidenceError) return toast(evidenceError);
            const evidenceFiles = evidenceUploads.map((file) => file.name);
            submitted = true;
            acceptLateEntry(
              t,
              record,
              $("#lateEntryReason").value,
              evidenceFiles,
            );
            closeAllOverlays();
            renderPage();
            return toast("逾期补录已保存，任务认定为按期完成");
          }
          const lateCompletion = date > t.due;
          const blockedReason = lateCompletionBlockReason(t, date);
          if (lateCompletion && blockedReason) {
            if (t.type !== "常规维系") t.status = "expired";
            t.everOverdue = true;
            t.firstOverdueAt = t.firstOverdueAt || addDays(t.due, 1);
            closeAllOverlays();
            renderPage();
            return toast(`${blockedReason}，任务保留为已过期未完成`);
          }
          submitted = true;
          maintenanceRecords.unshift(record);
          finalizeTaskCompletion(
            t,
            record,
            lateCompletion ? "late_completion" : "on_time",
          );
          closeAllOverlays();
          renderPage();
          toast(
            lateCompletion
              ? "维系记录已保存，任务认定为逾期补完成"
              : t.type === "常规维系"
              ? "维系记录已保存，任务已完成"
              : "维系记录已保存，任务已完成",
          );
        };
      }

      /* V1.1.0 product-review overrides: structured scopes and master-detail views. */
