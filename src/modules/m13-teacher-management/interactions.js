      function teacherValidDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value; }
      function teacherCanSchedule(teacher, item = null) {
        return teacherCanView(teacher) && (teacherIsFacultySupervisor() || hasOperationPermission("teachers.unavailable")) && (teacherCanManage(teacher) || (teacherIsSelf(teacher) && (!item || item.createdBy === teacherEmployee()?.code)));
      }
      function teacherCanCreate() { return teacherIsAdmin() || teacherIsFacultySupervisor() || (hasPermission("teachers") && hasOperationPermission("teachers.manage") && teacherScopes().length > 0); }
      function teacherFeeError(fee) {
        if (fee == null) return "";
        return !["number", "string"].includes(typeof fee) || !Number.isFinite(Number(fee)) || Number(fee) < 0 || !/^(\d{1,6})(\.\d{1,2})?$/.test(String(fee)) ? "课酬须为非负金额、最多6位整数、最多两位小数" : "";
      }
      function teacherQuoteError(value, required, basis = "") {
        const empty = value => value == null || value === "";
        const fields = [["untaxedFee", "不含税价", "UntaxedFee"], ["taxRate", "税率", "TaxRate"], ["fee", "含税价", "Fee"]];
        for (const [key, label, quoteField] of fields) {
          const raw = value?.[key];
          if (empty(raw)) { if (required) return { error: `请填写${label}`, quoteField }; continue; }
          const valid = key === "taxRate"
            ? ["number", "string"].includes(typeof raw) && /^\d{1,3}(\.\d{1,2})?$/.test(String(raw)) && Number(raw) >= 0 && Number(raw) <= 100
            : !teacherFeeError(raw);
          if (!valid) return { error: key === "taxRate" ? "税率须为0%～100%、最多两位小数" : `${label}须为非负金额、最多6位整数、最多两位小数`, quoteField };
        }
        if (fields.some(([key]) => empty(value?.[key]))) return null;
        const untaxed = Number(value.untaxedFee), taxed = Number(value.fee), rate = Number(value.taxRate);
        const forward = round2(untaxed * (1 + rate / 100)) === taxed, reverse = round2(taxed / (1 + rate / 100)) === untaxed;
        const consistent = basis === "taxed" ? reverse : basis === "untaxed" ? forward : forward || reverse;
        return consistent ? null : { error: "不含税价、税率与含税价不一致，请调整后保存", quoteField: "Fee" };
      }
      function teacherNormalizeRoleFees(input, internal, teachingTypes = []) {
        if (input != null && (typeof input !== "object" || Array.isArray(input))) return { error: "课酬格式不正确" };
        const fees = {};
        for (const type of TEACHER_TEACHING_TYPES) {
          const row = input?.[type];
          if (row != null && (typeof row !== "object" || Array.isArray(row))) return { error: "课酬格式不正确" };
          fees[type] = {};
          for (const [key, label] of teacherFeeKinds(internal)) {
            const value = row?.[key];
            if (value != null && (typeof value !== "object" || Array.isArray(value))) return { error: "课酬格式不正确" };
            const error = teacherQuoteError(value, teachingTypes.includes(type), value?._basis);
            if (error) return { ...error, error: `${type} · ${label}：${error.error}`, feeType: type, feeKind: key };
            fees[type][key] = Object.fromEntries(["untaxedFee", "taxRate", "fee"].map(field => [field, value?.[field] == null || value[field] === "" ? null : Number(value[field])]));
          }
        }
        return { fees };
      }
      function teacherTypeRemovalImpact(teacher, draft) {
        const removedTypes = teacher.teachingTypes.filter((type) => !draft.teachingTypes.includes(type));
        const removedDirections = teacher.directions.filter(id=>!draft.directions.includes(id));
        if (!removedTypes.length && !removedDirections.length) return null;
        const linked = projects.filter((project) => !isProjectDeleted(project) && project.type === "培训项目" && teacherProjectIds(project).includes(teacher.id)).map((project) => ({ id: project.id, name: project.name, stage: computeProjectStageAndTodos(project).stage, owner: projectCurrentOwner(project), ecosystem: isEcosystemProject(project) }));
        return { removedTypes, removedDirections, projects: linked, key: JSON.stringify({ teacherId: teacher.id, version: teacher.version, removedTypes, removedDirections, projects: linked }) };
      }
      function teacherTypeRemovalConfirmHtml(impact) {
        return `<div class="modal-head"><div class="modal-title">确认调整授课能力</div><button class="icon-btn close" data-close aria-label="返回修改">×</button></div><div class="modal-body"><p>即将取消：${[...impact.removedTypes,...impact.removedDirections.map(teacherDirectionName)].map(escapeHtml).join("、")}。</p><p>已创建项目保留原已选人员并继续执行；后续新项目及新增、替换人员按更新后的授课类型筛选。</p><div class="section-title">已关联项目</div><div class="table-wrap"><table class="teacher-type-projects"><thead><tr><th>项目名称</th><th>当前阶段</th><th>项目负责人</th></tr></thead><tbody>${impact.projects.map((project) => `<tr><td>${escapeHtml(project.name)}</td><td>${escapeHtml(project.stage)}</td><td>${escapeHtml(project.owner)}${project.ecosystem ? "（生态负责人）" : ""}</td></tr>`).join("") || '<tr><td colspan="3"><div class="empty">暂无关联项目</div></td></tr>'}</tbody></table></div></div><div class="modal-foot"><button class="btn" type="button" data-close>返回修改</button><button class="btn btn-primary" type="button" id="teacherTypeConfirmSave">确认保存</button></div>`;
      }
      function openTeacherTypeRemovalConfirm(impact, onConfirm, onCancel) {
        openModal(teacherTypeRemovalConfirmHtml(impact));
        document.querySelectorAll("#modalLayer [data-close], #modalLayer .modal-mask").forEach((button) => button.onclick = onCancel);
        $("#teacherTypeConfirmSave").onclick = () => onConfirm(impact.key);
      }
      function teacherPortraitError(portrait) {
        if (portrait == null) return "";
        if (typeof portrait !== "object" || typeof portrait.name !== "string" || typeof portrait.source !== "string" || typeof portrait.size !== "number" || !Number.isInteger(portrait.size)) return "证件照文件不可用，请重新上传";
        const ext = fileExtension(portrait.name || "");
        if (![".jpg", ".jpeg", ".png"].includes(ext) || portrait.type !== (ext === ".png" ? "image/png" : "image/jpeg")) return "证件照仅支持JPG、JPEG或PNG图片";
        if (!portrait.size || portrait.size > 20 * 1024 * 1024) return "证件照须为非空图片，且不超过20MB";
        if (!portrait.name || portrait.name.length > 200) return "文件名长度需为1-200字";
        if (DANGEROUS_FILE_EXTENSIONS.includes(fileExtension(portrait.name.slice(0,portrait.name.lastIndexOf("."))))) return "禁止双扩展名伪装";
        if (!String(portrait.source || "").startsWith(`data:${portrait.type};base64,`)) return "证件照文件不可用，请重新上传";
        try {
          const bytes = atob(portrait.source.split(",")[1]);
          if (bytes.length !== portrait.size || !fileHeaderMatches(ext, Uint8Array.from(bytes.slice(0,32),c=>c.charCodeAt(0)))) return "证件照文件内容与类型不匹配";
        } catch { return "证件照文件不可用，请重新上传"; }
        return "";
      }
      async function teacherPreparePortrait(file) {
        if (file.size > 20 * 1024 * 1024) return {error:"证件照不超过20MB"};
        try {
          const result = await validateProjectFile(file,{kinds:["image"]});
          if (!result.ok) return {error:result.reason};
          const bytes = new Uint8Array(await file.arrayBuffer());let binary="";
          for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
          const portrait={name:file.name,type:file.type,size:file.size,source:`data:${file.type};base64,${btoa(binary)}`};
          const error=teacherPortraitError(portrait);return error?{error}:{portrait};
        } catch { return {error:"文件读取失败，请重试"}; }
      }
      function teacherSaveProfile(id, draft, typeRemovalKey = "") {
        const existing = id ? teacherById(id) : null;
        if (id ? !teacherCanManage(existing) : !teacherCanCreate()) return { error: "无权维护该老师" };
        if (existing && draft.version !== existing.version) return { error: "资料已更新，请重新打开后编辑" };
        const portrait = draft.portrait === undefined ? existing?.portrait || null : draft.portrait;
        const portraitError = teacherPortraitError(portrait);if(portraitError)return {error:portraitError,field:"tfPortrait"};
        const type = existing?.type || draft.type;
        const scopes = teacherIsAdmin() || teacherIsFacultySupervisor() ? Object.keys(TEACHER_SCOPE_NAMES) : teacherScopes();
        if (!["内部", "外部"].includes(type) || (type === "内部" && !scopes.includes("internal"))) return { error: "请选择有权维护的老师来源" };
        const cooperationType = type === "外部" ? draft.cooperationType ?? "" : "";
        if ((type === "外部" && cooperationType !== "" && !TEACHER_COOPERATION_TYPES.includes(cooperationType)) || (type === "内部" && draft.cooperationType)) return { error: "请选择有效的合作属性", field: "tfCooperationType" };
        const employeeCode = existing?.employeeCode || draft.employeeCode;
        const employee = employees.find((item) => item.code === employeeCode);
        if (type === "内部" && (!employee || !employeeHasRole(employee, "老师") || teachers.some((teacher) => teacher.id !== id && teacher.employeeCode === employeeCode))) return { error: "请选择尚未建档的老师角色员工" };
        const name = type === "内部" ? employee.name : String(draft.name || "").trim();
        const phone = type === "内部" ? employee.phone : String(draft.phone || "").trim();
        const wechat = String(draft.wechat || "").trim();
        if (!name) return { error: "请填写老师姓名", field: "tfName" };
        if (type==="内部" && !phone) return { error: "请填写手机号", field: "tfphone" };
        if (phone && !/^1[3-9]\d{9}$/.test(phone)) return { error: "请填写有效手机号", field: "tfphone" };
        if (wechat && (wechat.length > 64 || /[\u0000-\u001f\u007f]/.test(wechat))) return { error: "微信号须为1-64字且不能包含控制字符", field: "tfwechat" };
        if (draft.gender && !TEACHER_GENDERS.includes(draft.gender)) return { error: "请选择有效性别", field: "tfGender" };
        if (!TEACHER_EDUCATIONS.includes(draft.education)) return { error: "请选择有效学历", field: "tfEducation" };
        if (!Array.isArray(draft.directions) || !draft.directions.length || draft.directions.some((direction) => !teacherCourseOptions().some((item) => item.id === direction))) return { error: "请至少选择一项有效教学方向", field: "tfDirectionPicker" };
        if (!Array.isArray(draft.teachingTypes) || !draft.teachingTypes.length || draft.teachingTypes.some((item) => !TEACHER_TEACHING_TYPES.includes(item))) return { error: "请至少选择一项有效授课类型" };
        if (!teacherValidResidence(draft.residenceProvince, draft.residenceCity)) return { error: "请选择有效的常驻省份和城市" };
        if (draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email)) return { error: "邮箱格式不正确" };
        const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
        if (draft.birthDate && (!teacherValidDate(draft.birthDate) || draft.birthDate > today)) return { error: "请填写有效且不晚于今天的出生日期" };
        let channels = [], inactiveChannels = [];
        if (type === "外部") {
          const incoming = draft.channels || [];
          if (!Array.isArray(incoming) || incoming.some((channel) => !["agency", "personal"].includes(channel.kind) || !scopes.includes(channel.kind))) return { error: "无权修改该合作渠道" };
          const hidden = (existing?.channels || []).filter((channel) => !scopes.includes(channel.kind));
          const known=[...(existing?.channels||[]), ...(existing?.inactiveChannels||[])];
          const invalid=incoming.some(c=>c.id && !known.some(old=>old.id===c.id && old.kind===c.kind));
          if (invalid) return {error:"渠道已变化，请重新打开老师档案"};
          const ids = incoming.map((channel) => channel.id).filter(Boolean);
          if (ids.length !== new Set(ids).size) return { error: "渠道关联不正确" };
          channels = [...hidden.map((channel) => ({ ...channel })), ...incoming.map((channel, index) => ({ id: channel.id || `CH-${id || 'new'}-${Date.now()}-${index}`, kind: channel.kind, agencyName: channel.kind === "agency" ? String(channel.agencyName || "").trim() : "", contact: channel.kind === "agency" ? String(channel.contact || "").trim() : "", phone: channel.kind === "agency" ? String(channel.phone || "").trim() : "", wechat: channel.kind === "agency" ? String(channel.wechat || "").trim() : "", email: channel.kind === "agency" ? String(channel.email || "").trim() : "", roleFees: channel.roleFees }))];
          if (!channels.length || channels.filter(c=>c.kind==="personal").length>1)
            return {error:"请至少选择一个合作渠道，个人合作不可重复",field:"tfChannelKinds"};
          if (channels.some(c=>c.kind==="personal") && !phone)
            return {error:"个人合作须填写老师本人手机号",field:"tfphone"};
          // 仅启用渠道参与项目取价和权限匹配。停用保留上次已保存的数据和原 ID。
          inactiveChannels=known.filter(old=>!channels.some(c=>c.id===old.id));
          if (inactiveChannels.some(c=>c.kind==="personal") && channels.some(c=>c.kind==="personal"))
            return {error:"请恢复已有个人合作渠道",field:"tfChannelKinds"};
          for (const [channelIndex, channel] of channels.filter((item) => scopes.includes(item.kind)).entries()) {
            if (channel.kind === "agency" && !channel.agencyName) return { error: "请填写机构名称", channelIndex };
            if (channel.kind==="agency" && !channel.contact) return {error:"请填写机构联系人",channelIndex};
            if (channel.kind==="agency" && !channel.phone) return {error:"请填写机构联系电话",channelIndex};
            if (channel.phone && (!/^[+\d\s()-]{5,30}$/.test(channel.phone) || channel.phone.replace(/\D/g,"").length<5)) return { error: "机构联系电话格式不正确", channelIndex };
            if (channel.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(channel.email)) return { error: "机构联系人邮箱格式不正确", channelIndex };
            const normalized = teacherNormalizeRoleFees(channel.roleFees, false, draft.teachingTypes); if (normalized.error) return { ...normalized, channelIndex };
            channel.roleFees = normalized.fees;
            if (!teacherIsFacultySupervisor() && !hasFieldPermission("teacher_fee_view")) {
              const before = known.find((item) => item.id === channel.id);
              if (JSON.stringify(channel.roleFees) !== JSON.stringify(teacherNormalizeRoleFees(before?.roleFees, false).fees)) return { error: "无权修改课酬" };
            }
          }
        }
        if (existing && !teacherIsFacultySupervisor() && !hasFieldPermission("teacher_contact_view")) {
          const changedContact = ["email", "wechat", ...(type === "外部" ? ["phone"] : [])].some(key => String(draft[key] || "") !== String(existing[key] || ""));
          const changedChannelContact = channels.some(channel => {
            const before = [...existing.channels,...(existing.inactiveChannels||[])].find(item => item.id === channel.id);
            return ["contact", "phone", "email", "wechat"].some(key => String(channel[key] || "") !== String(before?.[key] || ""));
          });
          if (changedContact || changedChannelContact) return { error: "无权修改完整联系方式" };
        }
        let roleFees;
        if (type === "内部") {
          const normalized = teacherNormalizeRoleFees(draft.roleFees, true, draft.teachingTypes); if (normalized.error) return normalized;
          roleFees = normalized.fees;
          if (!teacherIsFacultySupervisor() && !hasFieldPermission("teacher_fee_view") && JSON.stringify(roleFees) !== JSON.stringify(teacherNormalizeRoleFees(existing?.roleFees, true).fees)) return { error: "无权修改课酬" };
        }
        const confirmation = existing ? teacherTypeRemovalImpact(existing, draft) : null;
        if (confirmation && confirmation.key !== typeRemovalKey) return { typeRemovalConfirmation: confirmation };
        const newId = existing?.id || `T${String(Math.max(0, ...teachers.map((teacher) => Number(teacher.id.slice(1)) || 0)) + 1).padStart(3, "0")}`;
        const payload = { id: newId, type, portrait: portrait ? {...portrait} : null, employeeCode: type === "内部" ? employeeCode : "", name, phone: type === "内部" ? "" : phone, intro: String(draft.intro || "").trim(), gender: String(draft.gender || ""), birthDate: draft.birthDate || "", education: String(draft.education || "").trim(), email: String(draft.email || "").trim(), wechat, directions: [...new Set(draft.directions)], teachingTypes: [...new Set(draft.teachingTypes)], residenceProvince: draft.residenceProvince, residenceCity: draft.residenceCity, channels, ...(type === "内部" ? { roleFees } : { cooperationType, inactiveChannels }), version: (existing?.version || 0) + 1 };
        // 教学表单无结算价写权限，合并保存当下的财务值，不采用草稿快照。
        if (type === "内部") preserveSettlementFees(roleFees, existing);
        if (existing) Object.assign(existing, payload);
        else teachers.push({ ...payload, status: type === "外部" ? "停用" : "启用", resumes: [], materials: [], unavailable: [] });
        return { teacher: teacherById(newId) };
      }
      function teacherSaveUnavailable(teacherId, itemId, start, end, reason, expectedVersion) {
        const teacher = teacherById(teacherId), old = teacher?.unavailable.find((item) => item.id === itemId);
        if (!teacherCanSchedule(teacher, old) || (itemId && !old)) return { error: "无权维护该不可用日期" };
        if (expectedVersion != null && teacher.version !== expectedVersion) return { error: "排期已更新，请重新打开" };
        if (!teacherValidDate(start) || !teacherValidDate(end) || start > end) return { error: "请填写有效的起止日期，结束不得早于开始" };
        if (typeof reason !== "string" || !reason.trim()) return { error: "请填写备注/原因" };
        reason = reason.trim();
        const conflicts = teacherProjectBookings(teacherId).filter((project) => teacherDatesOverlap(start, end, teacherDate(project.startTime), teacherDate(project.endTime)));
        if (conflicts.length) return { error: "与已安排项目冲突，请先调整项目：" + conflicts.map((project) => project.id).join("、") };
        if (old) Object.assign(old, { start, end, reason });
        else teacher.unavailable.push({ id: `U-${Date.now()}-${teacher.version}`, start, end, reason, createdBy: teacherEmployee()?.code || "YJ007" });
        teacher.version++; return { teacher };
      }
      function teacherDeleteUnavailable(teacherId, itemId) {
        const teacher = teacherById(teacherId), item = teacher?.unavailable.find((entry) => entry.id === itemId);
        if (!item || !teacherCanSchedule(teacher, item)) return { error: "无权删除该不可用日期" };
        teacher.unavailable = teacher.unavailable.filter((entry) => entry !== item); teacher.version++; return { teacher };
      }
      function teacherSetStatus(id, expectedStatus) {
        const teacher = teacherById(id);
        if (!teacherCanManage(teacher) || !hasOperationPermission("teachers.status")) return { error: "无权变更老师状态" };
        if (teacher.status !== expectedStatus) return { error: "老师状态已更新，请刷新" };
        const blocking = teacherProjectBookings(id).filter((project) => ["已立项", "进行中"].includes(computeProjectStageAndTodos(project).stage));
        if (teacher.status === "启用" && blocking.length) return { error: "请先替换未开始或进行中项目的老师：" + blocking.map((project) => project.id).join("、") };
        if (teacher.status === "停用" && !teacherHasAgreement(teacher)) return {error:"请先补齐合作协议后再启用"};
        teacher.status = teacher.status === "启用" ? "停用" : "启用"; teacher.version++; return { teacher };
      }
      function teacherRefresh(id = "") { closeAllOverlays(); renderPage(); if (id && !teacherPersonalScheduleView() && currentPage !== "teacher-schedule" && teacherCanView(teacherById(id))) openTeacherDetail(id); }
      function openTeacherDetail(id) {
        const teacher = teacherById(id); if (!teacherCanView(teacher)) return toast("无权查看该老师");
        openDrawer(teacherDetailHtml(teacher)); bindTeacherEvents();
      }
      function teacherProjectProfileContext() {
        const project = currentPage === "project-edit" ? projectById(selectedProjectId) : null;
        if (project) return canEditProject(project) ? project : null;
        return currentPage === "project-create" && hasOperationPermission("projects.create") ? { creating: true } : null;
      }
      function openProjectTeacherProfile(id, returnToPicker = null) {
        const teacher = teacherById(id), context = teacherProjectProfileContext();
        if (!context || !teacher || teacher.status !== "启用") return toast("无权查看该老师");
        if (returnToPicker) {
          openModal(teacherDetailHtml(teacher,true));
          $("#modalLayer .modal").classList.add("project-teacher-profile-modal");
          document.querySelectorAll("#modalLayer [data-close], #modalLayer .modal-mask").forEach(button=>button.onclick=returnToPicker);
          $("#modalLayer .drawer-foot button").textContent="返回选择";
        } else openDrawer(teacherDetailHtml(teacher, true));
        bindTeacherPortraits();
      }
      function teacherInput(label, id, value = "", type = "text", extra = "") {
        return `<label class="form-group"><span class="form-label">${label}</span><input class="input" id="${id}" type="${type}" value="${escapeHtml(value)}" ${extra}></label>`;
      }
      function teacherSelect(label, id, value, options, required = false) {
        return `<label class="form-group"><span class="form-label">${label}</span><select class="input" id="${id}" ${required ? 'required' : ''}><option value="">${required ? '请选择' : '请选择（可留空）'}</option>${options.map((item) => `<option ${value === item ? "selected" : ""}>${escapeHtml(item)}</option>`).join("")}</select></label>`;
      }
      function teacherDirectionPicker(teacher) {
        return `<div class="form-group full"><span class="form-label">教学方向 *</span><div class="multi-select teacher-direction-picker" id="tfDirectionPicker"><button type="button" class="multi-select-trigger" id="tfDirectionToggle" aria-expanded="false" aria-controls="tfDirectionPanel"><span id="tfDirectionLabel">请选择教学方向（可多选）</span><span>⌄</span></button><div class="multi-select-menu teacher-direction-panel hidden" id="tfDirectionPanel"><input class="input" id="tfDirectionSearch" type="search" placeholder="搜索教学方向" aria-label="搜索教学方向"><div class="teacher-direction-options">${teacherCourseOptions().map((direction) => `<label class="choice-item" data-teacher-direction-option><input type="checkbox" data-teacher-direction value="${direction.id}" ${teacher?.directions.includes(direction.id) ? "checked" : ""}><span>${escapeHtml(teacherDirectionName(direction.id))}</span></label>`).join("")}<div class="empty" id="tfDirectionEmpty" hidden>无匹配教学方向</div></div></div></div><div class="teacher-direction-selected" id="tfDirectionSelected" aria-live="polite"></div></div>`;
      }
      function teacherRoleFeeForm(prefix, fees, internal) {
        const kind = internal ? "standard" : "reference", label = internal ? "对外标准报价" : "渠道参考报价";
        const note = internal ? "对外标准报价用于师资对外合作和项目报价参考。" : "参考报价用于当前合作渠道的选师及项目报价参考。";
        return `<div class="form-group full"><span class="form-label">${label}</span><div class="list-sub">${note}</div><div class="list-sub">不含税价、税率、含税价均必填，填写任意两项计算第三项；价格单位元/天，税率填6表示6%，双0价格须手填税率。</div><div class="table-wrap"><table class="teacher-fee-table" data-teacher-fee-table><thead><tr><th>授课类型</th><th>不含税价（元/天） *</th><th>税率（%） *</th><th>含税价（元/天） *</th></tr></thead><tbody>${TEACHER_TEACHING_TYPES.map((type, index) => {
          const value = fees?.[type]?.[kind], id = prefix + index + kind;
          return `<tr data-teacher-fee-type="${type}" data-quote-prefix="${id}" data-quote-validation-basis="${value && !teacherQuoteError(value, true, "taxed") && teacherQuoteError(value, true, "untaxed") ? "taxed" : "untaxed"}" hidden><th>${type}</th>${[["untaxedFee","UntaxedFee","不含税价"],["taxRate","TaxRate","税率"],["fee","Fee","含税价"]].map(([field,suffix,title]) => `<td><input class="input" id="${id}${suffix}" type="number" min="0" max="${field === "taxRate" ? 100 : 999999.99}" step="0.01" required data-teacher-quote-field="${field}" aria-label="${type}${label}${title}（${field === "taxRate" ? "%" : "元/天"}）" placeholder="必填" value="${escapeHtml(value?.[field] ?? "")}"></td>`).join("")}</tr>`;
        }).join("")}</tbody></table></div></div>`;
      }
      function teacherQuoteInputNumber(input, field) {
        if (!input || input.value.trim() === "") return null;
        const raw = input.value.trim();
        if (field === "taxRate" ? !/^\d{1,3}(\.\d{1,2})?$/.test(raw) || Number(raw) > 100 : teacherFeeError(raw)) return null;
        return Number(raw);
      }
      function teacherRecalculateQuote(row, source) {
        const input = field => row.querySelector(`[data-teacher-quote-field="${field}"]`);
        const value = field => teacherQuoteInputNumber(input(field), field);
        if (source !== "taxRate") row.dataset.quoteBasis = source === "fee" ? "taxed" : "untaxed";
        if (value(source) == null) return;
        const untaxed = value("untaxedFee"), taxed = value("fee"), rate = value("taxRate");
        if (rate == null) {
          if (input("taxRate").value.trim() !== "") return;
          if (source !== "taxRate" && untaxed != null && untaxed > 0 && taxed != null) {
            const derived = round2((taxed / untaxed - 1) * 100);
            if (derived >= 0 && derived <= 100) { input("taxRate").value = derived.toFixed(2); row.dataset.quoteValidationBasis = "untaxed"; }
          }
          return;
        }
        const basis = row.dataset.quoteBasis || "untaxed";
        row.dataset.quoteValidationBasis = basis;
        const result = basis === "taxed" ? taxed == null ? null : round2(taxed / (1 + rate / 100)) : untaxed == null ? null : round2(untaxed * (1 + rate / 100));
        if (result != null && result >= 0 && result <= 999999.99) input(basis === "taxed" ? "untaxedFee" : "fee").value = result.toFixed(2);
      }
      function teacherBindQuoteInputs(form) {
        form.querySelectorAll("[data-teacher-quote-field]").forEach(input => {
          input.oninput = () => teacherRecalculateQuote(input.closest("[data-teacher-fee-type]"), input.dataset.teacherQuoteField);
        });
      }
      function teacherSyncFeeTypes(form) {
        const selected = new Set([...form.querySelectorAll("[data-teacher-type]:checked")].map((input) => input.value));
        form.querySelectorAll("[data-teacher-fee-type]").forEach((row) => row.hidden = !selected.has(row.dataset.teacherFeeType));
        form.querySelectorAll("[data-teacher-fee-table]").forEach((table) => table.hidden = !selected.size);
        const empty = form.querySelector("[data-teacher-fee-empty]");
        if (empty) empty.hidden = Boolean(selected.size);
      }
      function teacherReadRoleFees(prefix, internal, before) {
        return Object.fromEntries(TEACHER_TEACHING_TYPES.map((type, index) => [type, Object.fromEntries(teacherFeeKinds(internal).map(([key]) => {
          const id = prefix + index + key, fee = $("#" + id + "Fee");
          return [key, !fee ? before?.[type]?.[key] || { fee: null } : {
            untaxedFee: $("#" + id + "UntaxedFee").value.trim(), taxRate: $("#" + id + "TaxRate").value.trim(), fee: fee.value.trim(), _basis: fee.closest("[data-teacher-fee-type]").dataset.quoteValidationBasis || fee.closest("[data-teacher-fee-type]").dataset.quoteBasis || "untaxed"
          }];
        }))]));
      }
      function teacherContactInput(label, key, value, prefix = "tf") {
        return teacherInput(label, prefix + key, "", key === "email" ? "email" : "text", `data-teacher-contact="${key}" data-unchanged="true" placeholder="${escapeHtml(value ? maskTeacherContact(value, key) + '（留空保持原值）' : key === 'phone' ? (prefix === 'tf' ? '请输入手机号' : '请输入机构联系电话') : '选填')}"`);
      }
      function teacherChannelForm(channel = {}, index = 0) {
        const prefix = "tc" + index;
        return `<section class="teacher-channel-card teacher-channel-editor" data-teacher-channel-row data-channel-id="${escapeHtml(channel.id || "")}" data-channel-kind="${channel.kind || "agency"}" data-channel-prefix="${prefix}"><div class="teacher-channel-head"><strong data-channel-title>${channel.kind === "personal" ? "个人合作" : escapeHtml(channel.agencyName || "机构合作")}</strong><button type="button" class="btn btn-sm" data-remove-teacher-channel>${channel.id?"停用":"移除"}</button></div><div class="form-grid teacher-channel-body">${(teacherIsFacultySupervisor() || hasFieldPermission("teacher_fee_view")) ? teacherRoleFeeForm(prefix, channel.roleFees, false) : ""}${channel.kind !== "personal" ? teacherInput("机构名称 *", prefix + "Agency", channel.agencyName || "") + teacherInput("联系人 *", prefix + "Contact", channel.contact || "") + teacherContactInput("联系电话 *", "phone", channel.phone, prefix) + teacherContactInput("联系人微信号", "wechat", channel.wechat, prefix) + teacherContactInput("联系人邮箱", "email", channel.email, prefix) : ""}</div></section>`;
      }
      function teacherChannelKindsHtml(teacher,scopes) {
        return `<div class="form-group full" id="tfChannelKinds"><span class="form-label">合作渠道 *</span>
          <div class="teacher-form-actions">${[["personal","个人合作"],["agency","机构合作"]].filter(([kind])=>scopes.includes(kind)).map(([kind,label])=>
            `<label class="teacher-channel-choice"><input type="checkbox" data-channel-choice="${kind}" ${teacher?.channels.some(c=>c.kind===kind)?"checked":""}> ${label}</label>`).join("")}</div>
          <span class="list-sub" id="tfChannelHelp"></span></div>`;
      }
      function openTeacherForm(id = "") {
        const teacher = id ? teacherById(id) : null;
        if (id ? !teacherCanManage(teacher) : !teacherCanCreate()) return toast("无权维护老师");
        const actor = currentUser, expectedVersion = teacher?.version;
        const scopes = teacherHasGlobalScope() ? Object.keys(TEACHER_SCOPE_NAMES) : teacherScopes();
        const type = teacher?.type || (scopes.includes("internal") ? "内部" : "外部");
        const employeeOptions = employees.filter((employee) => employeeHasRole(employee, "老师") && (!teachers.some((item) => item.employeeCode === employee.code) || employee.code === teacher?.employeeCode));
        openModal(`<div class="modal-head"><div class="modal-title">${teacher ? "编辑老师 · " + escapeHtml(teacherName(teacher)) : "新增老师"}</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><form id="teacherForm" novalidate>
          <div class="tabs teacher-profile-tabs" role="tablist" aria-label="老师档案页签">${[["basic","基本信息"],["fees","课酬与渠道"],["materials","资料附件"]].map(([key,label])=>`<button type="button" role="tab" class="tab ${key==='basic'?'active':''}" data-profile-tab="${key}" aria-selected="${key==='basic'}">${label}</button>`).join('')}</div>
          <div class="modal-body teacher-form"><div class="form-grid" data-profile-panel="basic"><div class="form-group full"><span class="form-label">证件照（选填）</span><div class="teacher-portrait-editor"><div id="tfPortraitPreview">${teacherPortraitHtml(teacher)}</div><div><label class="btn btn-sm teacher-upload-label">上传证件照<input id="tfPortrait" type="file" accept=".jpg,.jpeg,.png" aria-label="上传证件照"></label> <button class="btn btn-sm" type="button" id="tfPortraitRemove" ${teacher?.portrait ? "" : "hidden"}>移除</button><div class="list-sub">JPG、JPEG、PNG，不超过20MB</div><div class="field-error" id="tfPortraitError" role="alert"></div></div></div></div><label class="form-group"><span class="form-label">老师来源 *</span><select class="input" id="tfType" ${teacher ? "disabled" : ""}>${["内部", "外部"].filter((item) => item === "内部" ? scopes.includes("internal") : scopes.some((scope) => scope !== "internal")).map((item) => `<option ${type === item ? "selected" : ""}>${item}</option>`).join("")}</select></label>${teacherChannelKindsHtml(teacher,scopes)}<div id="tfCooperationGroup">${teacherSelect("合作属性", "tfCooperationType", teacher?.cooperationType || "", TEACHER_COOPERATION_TYPES)}</div><label class="form-group" id="tfEmployeeGroup"><span class="form-label">关联员工 *</span><select class="input" id="tfEmployee" ${teacher ? "disabled" : ""}><option value="">请选择老师角色员工</option>${employeeOptions.map((employee) => `<option value="${employee.code}" ${teacher?.employeeCode === employee.code ? "selected" : ""}>${escapeHtml(employee.name)}（${employee.code}）</option>`).join("")}</select></label>${teacherInput("老师姓名 *", "tfName", teacher ? teacherName(teacher) : "")}${teacherContactInput("手机号 *", "phone", teacher && teacherRawContact(teacher, "phone"))}${teacherContactInput("微信号", "wechat", teacher?.wechat)}${teacherSelect("性别", "tfGender", teacher?.gender || "", TEACHER_GENDERS)}${teacherSelect("学历 *", "tfEducation", teacher?.education || "", TEACHER_EDUCATIONS, true)}${teacherInput("出生日期", "tfBirth", teacher?.birthDate || "", "date")}${teacherContactInput("邮箱", "email", teacher?.email)}<div class="form-group full"><span class="form-label">授课类型 *</span><div class="choice-grid">${TEACHER_TEACHING_TYPES.map((item) => `<label class="choice-item"><input type="checkbox" data-teacher-type value="${item}" ${teacher?.teachingTypes.includes(item) ? "checked" : ""}><span>${item}</span></label>`).join("")}</div></div><label class="form-group"><span class="form-label">常驻省份 *</span><select class="input" id="tfResidenceProvince"><option value="">请选择省份</option>${Object.keys(administrativeDivisions).map((province) => `<option ${teacher?.residenceProvince === province ? "selected" : ""}>${escapeHtml(province)}</option>`).join("")}</select></label><label class="form-group"><span class="form-label">常驻城市 *</span><select class="input" id="tfResidenceCity"></select></label>${teacherDirectionPicker(teacher)}<label class="form-group full"><span class="form-label">简介</span><textarea class="input" id="tfIntro" rows="2">${escapeHtml(teacher?.intro || "")}</textarea></label></div><div class="form-grid" data-profile-panel="fees" hidden>${teacherIsFacultySupervisor() || hasFieldPermission("teacher_fee_view") ? '<div class="form-group full" data-teacher-fee-empty hidden><div class="list-sub">请先选择授课类型，才能填写对应报价。</div><div><button type="button" class="btn btn-sm" id="tfChooseFeeTypes">选择授课类型</button></div></div>' : ""}<div id="tfInternalFeeGroup" class="teacher-form-section">${teacherIsFacultySupervisor() || hasFieldPermission("teacher_fee_view") ? teacherRoleFeeForm("tfInternal", teacher?.roleFees, true) : ""}</div><div id="tfChannelsGroup" class="form-group full"><div class="teacher-form-actions"><button type="button" class="btn btn-sm" id="tfChooseChannels">选择合作渠道</button><button type="button" class="btn btn-sm" id="tfAddAgency">添加合作机构</button><div id="tfRestoreAgencies"></div></div><div id="tfChannels">${(teacher?.channels || []).filter(channel=>scopes.includes(channel.kind)).map(teacherChannelForm).join("")}</div></div></div><div data-profile-panel="materials" hidden>${teacherProfileMaterialsEditor(teacher)}</div></div>
          <div class="modal-foot"><div class="field-error teacher-form-error" id="tfError" role="alert"></div><button type="button" class="btn" data-close>取消</button><button type="submit" class="btn btn-primary" id="tfSave">保存</button></div></form>`);
        $("#modalLayer .modal").classList.add("teacher-profile-modal");
        const form = $("#teacherForm");
        const profileUploads = [], profileRemoved = new Set();
        let profileMaterialRevision = 0;
        let profilePortrait = teacher?.portrait || null, portraitRead = 0, portraitPending = false;
        const renderPortrait=()=>{$("#tfPortraitPreview").innerHTML=teacherPortraitHtml({...teacher,name:teacher?teacherName(teacher):$("#tfName")?.value||"老师",portrait:profilePortrait});$("#tfPortraitRemove").hidden=!profilePortrait;bindTeacherPortraits(form);};
        bindTeacherPortraits(form);
        $("#tfPortrait").onchange=async event=>{
          const file=event.target.files[0];if(!file)return;event.target.value="";
          const revision=++portraitRead;profileMaterialRevision++;portraitPending=true;$("#tfSave").disabled=true;
          const result=await teacherPreparePortrait(file);
          if(revision!==portraitRead||$("#teacherForm")!==form||currentUser!==actor)return;
          portraitPending=false;$("#tfSave").disabled=false;$("#tfPortraitError").textContent=result.error||"";
          if(!result.error){profilePortrait=result.portrait;renderPortrait();}
        };
        $("#tfPortraitRemove").onclick=()=>{portraitRead++;profileMaterialRevision++;portraitPending=false;profilePortrait=null;$("#tfSave").disabled=false;$("#tfPortraitError").textContent="";renderPortrait();};
        const showProfileTab = (key) => {
          form.querySelectorAll('[data-profile-panel]').forEach(panel=>panel.hidden=panel.dataset.profilePanel!==key);
          form.querySelectorAll('[data-profile-tab]').forEach(button=>{button.classList.toggle('active',button.dataset.profileTab===key);button.setAttribute('aria-selected',String(button.dataset.profileTab===key));});
        };
        form.querySelectorAll('[data-profile-tab]').forEach(button=>button.onclick=()=>showProfileTab(button.dataset.profileTab));
        const chooseFeeTypes = $("#tfChooseFeeTypes");
        if (chooseFeeTypes) chooseFeeTypes.onclick = () => { showProfileTab("basic"); const first = form.querySelector("[data-teacher-type]"); first?.closest(".form-group")?.scrollIntoView({ block: "center" }); first?.focus(); };
        const renderProfileUploads = () => {
          form.querySelectorAll('[data-profile-pending]').forEach(list=>{list.innerHTML=profileUploads.map((item,index)=>({item,index})).filter(({item})=>item.category===list.dataset.profilePending).map(({item,index})=>`<div class="teacher-profile-file"><span>${escapeHtml(item.file.name)} <span class="list-sub">待上传 · ${formatFileSize(item.file.size)}</span></span><button type="button" class="link" data-remove-pending="${index}">移除</button></div>`).join('');});
          form.querySelectorAll('[data-remove-pending]').forEach(button=>button.onclick=()=>{profileUploads.splice(Number(button.dataset.removePending),1);profileMaterialRevision++;renderProfileUploads();});
        };
        form.querySelectorAll('[data-profile-upload]').forEach(input=>input.onchange=()=>{[...input.files].forEach(file=>profileUploads.push({category:input.dataset.profileUpload,file}));input.value='';profileMaterialRevision++;renderProfileUploads();});
        form.querySelectorAll('[data-profile-remove-file]').forEach(button=>button.onclick=()=>{profileMaterialRevision++;const fid=button.dataset.profileRemoveFile;if(profileRemoved.has(fid))profileRemoved.delete(fid);else profileRemoved.add(fid);button.textContent=profileRemoved.has(fid)?'撤销移除':'移除';button.closest('[data-profile-file]').classList.toggle('teacher-file-removed',profileRemoved.has(fid));});
        const restoreProfile = () => { $("#modalLayer").replaceChildren(...profileNodes);bindOverlay(); };
        const profileNodes = [...$("#modalLayer").childNodes];
        form.querySelectorAll('[data-profile-preview]').forEach(button=>button.onclick=()=>openTeacherMaterial(id,button.dataset.profilePreview,false,false,restoreProfile));
        form.querySelectorAll('[data-profile-download]').forEach(button=>button.onclick=()=>openTeacherMaterial(id,button.dataset.profileDownload,true));
        form.querySelectorAll("[data-teacher-type]").forEach((input) => input.onchange = () => teacherSyncFeeTypes(form));
        const directionPanel = $("#tfDirectionPanel"), directionToggle = $("#tfDirectionToggle");
        const setDirectionOpen = (open) => { directionPanel.classList.toggle("hidden", !open); directionToggle.setAttribute("aria-expanded", String(open)); };
        directionToggle.onclick = () => setDirectionOpen(directionToggle.getAttribute("aria-expanded") !== "true");
        form.onclick = (event) => { if (!event.target.closest("#tfDirectionPicker")) setDirectionOpen(false); };
        form.onkeydown = (event) => { if (event.key === "Escape") setDirectionOpen(false); };
        const updateDirections = () => {
          const selected = [...form.querySelectorAll("[data-teacher-direction]:checked")];
          $("#tfDirectionLabel").textContent = selected.length ? `已选 ${selected.length} 项教学方向` : "请选择教学方向（可多选）";
          $("#tfDirectionSelected").innerHTML = selected.map((input) => `<span class="teacher-direction-token"><span>${escapeHtml(teacherDirectionName(input.value))}</span><button type="button" data-remove-teacher-direction="${input.value}" aria-label="移除${escapeHtml(teacherDirectionName(input.value))}">×</button></span>`).join("");
          form.querySelectorAll("[data-remove-teacher-direction]").forEach((button) => button.onclick = () => { form.querySelector(`[data-teacher-direction][value="${button.dataset.removeTeacherDirection}"]`).checked = false; updateDirections(); });
        };
        form.querySelectorAll("[data-teacher-direction]").forEach((input) => input.onchange = updateDirections);
        $("#tfDirectionSearch").oninput = () => {
          const query = $("#tfDirectionSearch").value.trim().toLowerCase();
          const rows = [...form.querySelectorAll("[data-teacher-direction-option]")];
          rows.forEach((row) => row.hidden = !row.textContent.toLowerCase().includes(query));
          $("#tfDirectionEmpty").hidden = rows.some((row) => !row.hidden);
        };
        updateDirections();
        const updateResidence = (city = "") => { $("#tfResidenceCity").innerHTML = '<option value="">请选择城市</option>' + Object.keys(administrativeDivisions[$("#tfResidenceProvince").value] || {}).map((item) => `<option ${item === city ? "selected" : ""}>${escapeHtml(item)}</option>`).join(""); };
        $("#tfResidenceProvince").onchange = () => updateResidence(); updateResidence(teacher?.residenceCity);
        const choices=[...form.querySelectorAll("[data-channel-choice]")];
        const checked=kind=>choices.some(input=>input.dataset.channelChoice===kind && input.checked);
        const channelRows=()=>[...form.querySelectorAll("[data-teacher-channel-row]")];
        const activeRows=()=>channelRows().filter(row=>!row.hidden);
        const hiddenAgency=teacher?.channels.some(c=>c.kind==="agency" && !scopes.includes("agency"));
        const hiddenPersonal=teacher?.channels.some(c=>c.kind==="personal" && !scopes.includes("personal"));
        let channelIndex = (teacher?.channels.length || 0) + 1;
        const updateType = () => {
          const internal = $("#tfType").value === "内部";
          $("#tfEmployeeGroup").style.display = internal ? "" : "none";
          $("#tfCooperationGroup").style.display = internal ? "none" : "";
          $("#tfChannelKinds").hidden=internal;
          choices.forEach(input=>input.disabled=internal);
          $("#tfCooperationType").disabled = internal;
          $("#tfName").disabled = internal; $("#tfphone").disabled = internal;
          $("#tfInternalFeeGroup").style.display = internal ? "contents" : "none";
          $("#tfChannelsGroup").style.display = internal ? "none" : "";
          if (internal) { const employee = employees.find((item) => item.code === $("#tfEmployee").value); $("#tfName").value = employee?.name || ""; $("#tfphone").value = employee ? displayEmployeePhone(employee) : ""; }
          else { $("#tfName").value = teacher?.name || ""; $("#tfphone").value = ""; }
        };

        const bindRows = () => {
          form.querySelectorAll("[data-remove-teacher-channel]").forEach(button=>button.onclick=()=>{
            const row=button.closest("[data-teacher-channel-row]");
            const kind=row.dataset.channelKind;
            if (activeRows().filter(r=>r.dataset.channelKind===kind).length===1) {
              choices.find(input=>input.dataset.channelChoice===kind).checked=false;
            } else if (row.dataset.channelId) row.dataset.paused="true";
            else row.remove();
            syncChannels();
          });
          document.querySelectorAll("[data-teacher-channel-row]").forEach((row) => {
            const agency = row.querySelector("#" + row.dataset.channelPrefix + "Agency");
            if (agency) agency.oninput = () => row.querySelector("[data-channel-title]").textContent = agency.value.trim() || "机构合作";
          });
          document.querySelectorAll("[data-teacher-contact]").forEach((input) => input.oninput = () => input.dataset.unchanged = "false");
          teacherSyncFeeTypes(form);
          teacherBindQuoteInputs(form);
        }; bindRows();
        const addChannel=channel=>{
          $("#tfChannels").insertAdjacentHTML("beforeend",teacherChannelForm(channel,channelIndex++));
          bindRows();
          return $("#tfChannels").lastElementChild;
        };
        function syncChannels() {
          const internal=$("#tfType").value==="内部";
          const required=internal || hiddenPersonal || checked("personal");
          $("#tfphone").closest("label").querySelector(".form-label").textContent=required?"手机号 *":"手机号（选填）";
          $("#tfChannelHelp").textContent=(required?"个人合作须填写老师本人手机号。":checked("agency") || hiddenAgency ? "仅机构合作时，老师本人联系方式可留空。" : "请至少选择一个合作渠道。")
            + (teacher?"取消勾选并保存后，重新勾选可恢复原资料和报价。":"");
          for (const kind of ["personal","agency"]) {
            if (internal || !checked(kind)) continue;
            const rows=channelRows().filter(row=>row.dataset.channelKind===kind);
            for (const old of teacher?.inactiveChannels||[]) {
              if (old.kind!==kind || rows.some(row=>row.dataset.channelId===old.id)) continue;
              const row=addChannel(old);
              if (rows.length) row.dataset.paused="true";
            }
            if (!channelRows().some(row=>row.dataset.channelKind===kind)) addChannel({kind});
          }
          const restore=$("#tfRestoreAgencies");
          restore.replaceChildren();
          for (const row of channelRows()) {
            const enabled=!internal && checked(row.dataset.channelKind);
            row.hidden=!enabled || row.dataset.paused==="true";
            if (enabled && row.dataset.paused==="true") {
              const button=document.createElement("button");
              button.type="button";button.className="link";
              button.textContent="恢复 "+row.querySelector("[data-channel-title]").textContent;
              button.onclick=()=>{delete row.dataset.paused;syncChannels();};
              restore.append(button);
            }
          }
          $("#tfAddAgency").hidden=internal || !checked("agency");
          $("#tfChooseChannels").hidden=internal || !!activeRows().length;
        }
        choices.forEach(input=>input.onchange=syncChannels);
        $("#tfChooseChannels").onclick=()=>{showProfileTab("basic");choices[0]?.focus();};
        $("#tfAddAgency").onclick=()=>{
          if (!checked("agency")) return;
          const row=addChannel({kind:"agency"});
          row.scrollIntoView({block:"nearest"});row.querySelector("input")?.focus({preventScroll:true});
        };
        $("#tfType").onchange=$("#tfEmployee").onchange=()=>{updateType();syncChannels();};
        updateType();syncChannels();
        $("#teacherForm").onsubmit = async (event) => {
          event.preventDefault();
          if (portraitPending) return;
          if ($("#teacherForm") !== form || currentUser !== actor || (teacher ? !teacherCanManage(teacher) : !teacherCanCreate())) return toast("权限已变化，请重新打开");
          const get = (selector) => $(selector)?.value.trim() || "";
          const contactValue = (prefix, key, original) => { const input = $("#" + prefix + key); return input?.dataset.unchanged === "true" ? original || "" : input?.value.trim() || ""; };
          const channels = activeRows().map((row) => {
            const prefix = row.dataset.channelPrefix, before = [...(teacher?.channels||[]),...(teacher?.inactiveChannels||[])].find(item=>item.id===row.dataset.channelId);
            return { id: row.dataset.channelId, kind: row.dataset.channelKind, agencyName: get("#" + prefix + "Agency"), contact: get("#" + prefix + "Contact"), ...Object.fromEntries(["phone", "email", "wechat"].map((key) => [key, contactValue(prefix, key, before?.[key])])), roleFees: teacherReadRoleFees(prefix, false, before?.roleFees) };
          });
          const draft = { version: expectedVersion, portrait: profilePortrait, type: get("#tfType"), cooperationType: get("#tfType") === "外部" ? get("#tfCooperationType") : "", employeeCode: get("#tfEmployee"), name: get("#tfName"), phone: contactValue("tf", "phone", teacher && teacherRawContact(teacher, "phone")), email: contactValue("tf", "email", teacher?.email), wechat: contactValue("tf", "wechat", teacher?.wechat), gender: get("#tfGender"), birthDate: get("#tfBirth"), education: get("#tfEducation"), intro: get("#tfIntro"), directions: [...document.querySelectorAll("[data-teacher-direction]:checked")].map((input) => input.value), channels, teachingTypes: [...document.querySelectorAll("[data-teacher-type]:checked")].map((input) => input.value), residenceProvince: get("#tfResidenceProvince"), residenceCity: get("#tfResidenceCity"), roleFees: teacherReadRoleFees("tfInternal", true, teacher?.roleFees) };
          $("#tfSave").disabled = true;
          const materialRevision = profileMaterialRevision;
          let fileError = await teacherValidateProfileMaterials(teacher, [...profileUploads], new Set(profileRemoved));
          if(materialRevision !== profileMaterialRevision) fileError = "资料选择已变化，请重新保存";
          if ($("#teacherForm") !== form || currentUser !== actor || (teacher ? !teacherCanManage(teacher) : !teacherCanCreate())) return;
          if (fileError) { $("#tfError").textContent = fileError; $("#tfSave").disabled = false; showProfileTab('materials'); return; }
          const editorLayer = $("#modalLayer"), editorNodes = [...editorLayer.childNodes];
          const restoreEditor = () => { editorLayer.replaceChildren(...editorNodes); bindOverlay(); $("#tfSave").disabled = false; };
          const save = (confirmationKey = "") => {
            if (currentUser !== actor || (teacher ? !teacherCanManage(teacher) : !teacherCanCreate())) { restoreEditor(); $("#tfError").textContent = "权限已变化，请重新打开"; return; }
            const attachmentError = teacherProfileMaterialAccessError(teacher,profileUploads,profileRemoved);
            if(attachmentError){restoreEditor();$("#tfError").textContent=attachmentError;showProfileTab('materials');return;}
            const result = teacherSaveProfile(id, draft, confirmationKey);
            if (result.error) {
              restoreEditor(); $("#tfError").textContent = result.error;
              const channel = Number.isInteger(result.channelIndex) ? activeRows()[result.channelIndex] : null;
              const feeId = result.feeType ? (channel?.dataset.channelPrefix || "tfInternal") + TEACHER_TEACHING_TYPES.indexOf(result.feeType) + result.feeKind + result.quoteField : "";
              const target = feeId ? $("#" + feeId) : channel || (result.field ? $("#" + result.field) : null);
              showProfileTab(Number.isInteger(result.channelIndex) || result.feeType || (!result.field && /课酬|渠道|报价|税率/.test(result.error)) ? "fees" : "basic");
              if (target) { if (result.field === "tfDirectionPicker") { setDirectionOpen(true); directionToggle.focus?.(); } target.scrollIntoView?.({ block: "nearest" }); if (target.matches?.("input, select")) target.focus(); }
              return;
            }
            if (result.typeRemovalConfirmation) { openTeacherTypeRemovalConfirm(result.typeRemovalConfirmation, save, restoreEditor); return; }
            profileUploads.forEach(({category,file},index)=>{const fileId=`TM-${result.teacher.id}-${Date.now()}-${index}`;teacherResumeFiles.set(fileId,file);(category==='简历'?result.teacher.resumes:result.teacher.materials).push({id:fileId,category,name:file.name,type:file.type,size:file.size,addedBy:actor.name});});
            result.teacher.resumes=result.teacher.resumes.filter(file=>!profileRemoved.has(file.id));result.teacher.materials=result.teacher.materials.filter(file=>!profileRemoved.has(file.id));profileRemoved.forEach(fid=>teacherResumeFiles.delete(fid));
            teacherRefresh(); toast("老师资料已保存");
          };
          save();
        };
      }
      function openTeacherAvailability() {
        if (currentPage !== "teacher-schedule" || !teacherWorkActorActive() || !teacherScheduleContext().managing) return;
        const actor = currentUser;
        openModal(teacherAvailabilityHtml());
        const form = $("#teacherAvailabilityForm");
        const startField = $("#teacherFreeStart"), endField = $("#teacherFreeEnd");
        const error = $("#teacherFreeError"), results = $("#teacherFreeResults");
        $("#teacherFreeClear").onclick = () => {
          startField.value = endField.value = "";
          error.textContent = results.innerHTML = "";
          startField.focus?.();
        };
        form.onsubmit = event => {
          event.preventDefault();
          if (form !== $("#teacherAvailabilityForm")) return;
          if (currentUser !== actor || currentPage !== "teacher-schedule" || !teacherWorkActorActive()) {
            closeOverlay();
            return;
          }
          const { managing, selected } = teacherScheduleContext();
          if (!managing) {
            closeOverlay();
            return;
          }
          const start = startField.value, end = endField.value;
          if (!teacherValidDate(start) || !teacherValidDate(end)) {
            error.textContent = "请填写有效的开始日期和结束日期";
            return;
          }
          if (start > end) {
            error.textContent = "结束日期不能早于开始日期";
            return;
          }
          const checked = new Set(Array.from(form.querySelectorAll('input[name="teacherFreeType"]:checked'), input => input.value));
          if (!checked.size) {
            error.textContent = "请至少选择一种授课类型";
            return;
          }
          const types = TEACHER_TEACHING_TYPES.filter(type => checked.has(type));
          if (types.length !== checked.size) {
            error.textContent = "请选择有效的授课类型";
            return;
          }
          error.textContent = "";
          results.innerHTML = teacherAvailabilityResultsHtml(selected, start, end, types);
        };
        startField.focus?.();
      }
      function openTeacherUnavailable(teacherId = "", itemId = "") {
        const teacher = teacherById(teacherId), item = teacher?.unavailable.find((entry) => entry.id === itemId);
        const choosing = !teacherId && teacherManagementScheduleEntry();
        const candidates = choosing ? teacherScheduleCreateCandidates() : [];
        if (choosing ? !candidates.length : !teacherCanSchedule(teacher, item)) return toast("无权维护该不可用日期");
        const version = teacher?.version, actor = currentUser;
        const versions = new Map(candidates.map((candidate) => [candidate.id, candidate.version]));
        const picker = choosing ? `<label class="form-group full"><span class="form-label">老师 *</span><select class="input" id="tuTeacher" required><option value="">请选择老师</option>${candidates.map((candidate) => `<option value="${candidate.id}">${escapeHtml(teacherName(candidate))}</option>`).join("")}</select></label>` : "";
        openModal(`<div class="modal-head"><div class="modal-title">${item ? "编辑" : "登记"}不可用日期</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><form id="teacherUnavailableForm" novalidate><div class="modal-body"><div class="form-grid">${picker}${teacherInput("开始日期 *", "tuStart", item?.start || "", "date", "required")}${teacherInput("结束日期 *", "tuEnd", item?.end || "", "date", "required")}<label class="form-group full"><span class="form-label">备注/原因 *</span><textarea class="input" id="tuReason" rows="3" required>${escapeHtml(item ? item.reason : "")}</textarea></label><div class="field-error full" id="tuError" role="alert"></div></div></div><div class="modal-foot"><button type="button" class="btn" data-close>取消</button><button type="submit" class="btn btn-primary">保存</button></div></form>`);
        $("#teacherUnavailableForm").onsubmit = (event) => {
          event.preventDefault(); if (currentUser !== actor) return;
          const selectedId = choosing ? $("#tuTeacher").value : teacherId;
          if (choosing && !selectedId) { $("#tuError").textContent = "请选择老师"; return; }
          if (choosing && (!versions.has(selectedId) || !teacherScheduleCreateCandidates().some((candidate) => candidate.id === selectedId))) { $("#tuError").textContent = "无权维护该不可用日期"; return; }
          const result = teacherSaveUnavailable(selectedId, itemId, $("#tuStart").value, $("#tuEnd").value, $("#tuReason").value, choosing ? versions.get(selectedId) : version);
          if (result.error) $("#tuError").textContent = result.error;
          else { teacherRefresh(selectedId); toast("不可用日期已保存"); }
        };
      }
      function teacherConfirm(title, text, onConfirm) {
        openModal(`<div class="modal-head"><div class="modal-title">${title}</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><div class="modal-body"><p>${escapeHtml(text)}</p><div class="field-error" id="teacherConfirmError" role="alert"></div></div><div class="modal-foot"><button class="btn" data-close>取消</button><button class="btn btn-primary" id="teacherConfirm">确认</button></div>`);
        $("#teacherConfirm").onclick = onConfirm;
      }
      function teacherSaveScopes(code, scopes) {
        if (!teacherCanConfigureScopes()) return "无权维护教学管理范围";
        const facultyManagers = employees.filter((employee) => employeeHasRole(employee, "教学管理人员") && employeeDepartmentNames(employee).includes("师资管理部"));
        const allowedManagers = teacherHasGlobalScope() ? employees.filter((employee) => employeeHasRole(employee, "教学管理人员")) : facultyManagers;
        if (!allowedManagers.some((employee) => employee.code === code)) return teacherHasGlobalScope() ? "请选择教学管理人员" : "请选择师资管理部的教学管理人员";
        if (!Array.isArray(scopes) || scopes.some((scope) => !Object.hasOwn(TEACHER_SCOPE_NAMES, scope))) return "教学管理范围不正确";
        teachingManagementAssignments[code] = [...new Set(scopes)]; return "";
      }
      function openTeacherScopes() {
        if (!teacherCanConfigureScopes()) return;
        const actor = currentUser;
        const managers = teacherHasGlobalScope() ? employees.filter((employee) => employeeHasRole(employee, "教学管理人员")) : employees.filter((employee) => employeeHasRole(employee, "教学管理人员") && employeeDepartmentNames(employee).includes("师资管理部"));
        openModal(`<div class="modal-head"><div class="modal-title">教学管理范围</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><form id="teacherScopesForm"><div class="modal-body"><label class="form-group"><span class="form-label">教学管理人员</span><select class="input" id="tsEmployee">${managers.map((employee) => `<option value="${employee.code}">${escapeHtml(employee.name)}</option>`).join("")}</select></label><div id="tsChoices" class="choice-grid"></div><div class="field-error" id="tsError"></div></div><div class="modal-foot"><button type="button" class="btn" data-close>取消</button><button type="submit" class="btn btn-primary">保存</button></div></form>`);
        const update = () => $("#tsChoices").innerHTML = Object.entries(TEACHER_SCOPE_NAMES).map(([key, name]) => `<label class="choice-item"><input type="checkbox" value="${key}" ${(teachingManagementAssignments[$("#tsEmployee").value] || []).includes(key) ? "checked" : ""}><span>${name}</span></label>`).join("");
        $("#tsEmployee").onchange = update; update();
        $("#teacherScopesForm").onsubmit = (event) => { event.preventDefault(); if (currentUser !== actor) return toast("权限已变化，请重新打开"); const error = teacherSaveScopes($("#tsEmployee").value, [...document.querySelectorAll("#tsChoices input:checked")].map((input) => input.value)); if (error) $("#tsError").textContent = error; else { teacherRefresh(); toast("教学管理范围已保存"); } };
      }
      function teacherSampleResumeBlob() {
        const stream = "BT /F1 18 Tf 50 760 Td (Training teacher resume) Tj ET";
        const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
        let pdf = "%PDF-1.4\n", offsets = [0];
        objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
        const xref = pdf.length; pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((offset) => String(offset).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
        return new Blob([pdf], { type: "application/pdf" });
      }
      function teacherResumeBlob(teacher, file) { return teacherResumeFiles.get(file.id) || (file.id === "CV001" ? teacherSampleResumeBlob() : null); }
      function openTeacherResume(teacherId, fileId, download = false) {
        const teacher = teacherById(teacherId), file = teacher?.resumes.find((item) => item.id === fileId);
        if (!file || !teacherCanResume(teacher, download ? "download" : "view")) return toast("无权访问该简历");
        const blob = teacherResumeBlob(teacher, file); if (!blob) return toast("简历文件暂不可用，请重试");
        const url = URL.createObjectURL(blob);
        if (download) { const link = document.createElement("a"); link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return; }
        const ext = fileExtension(file.name), canPreview = [".jpg", ".jpeg", ".png", ".pdf"].includes(ext);
        openModal(`<div class="modal-head"><div class="modal-title">简历预览</div><button class="icon-btn close" data-close aria-label="关闭">×</button></div><div class="modal-body teacher-resume-preview">${canPreview ? ext === ".pdf" ? `<iframe id="teacherResumeContent" title="${escapeHtml(file.name)}"></iframe>` : `<img id="teacherResumeContent" alt="${escapeHtml(file.name)}">` : `<div class="detail-grid">${teacherInfoHtml("文件名", file.name)}${teacherInfoHtml("类型", ext)}${teacherInfoHtml("大小", formatFileSize(file.size))}${teacherInfoHtml("上传人", file.addedBy)}</div>`}</div><div class="modal-foot"><button class="btn" data-close>关闭</button>${teacherCanResume(teacher, "download") ? '<button class="btn btn-primary" id="trDownload">下载</button>' : ""}</div>`);
        if (canPreview) $("#teacherResumeContent").src = url;
        const button = $("#trDownload"); if (button) button.onclick = () => openTeacherResume(teacherId, fileId, true);
        document.querySelectorAll("#modalLayer [data-close], #modalLayer .modal-mask").forEach((node) => node.addEventListener("click", () => URL.revokeObjectURL(url), { once: true }));
      }
      function teacherDeleteResume(teacherId, fileId, expectedVersion) {
        const teacher = teacherById(teacherId);
        if (!teacherCanManage(teacher) || !teacherCanResume(teacher, "delete")) return { error: "无权删除该简历" };
        if (teacher.version !== expectedVersion || !teacher.resumes.some((file) => file.id === fileId)) return { error: "简历已更新，请重新打开" };
        teacher.resumes = teacher.resumes.filter((file) => file.id !== fileId); teacherResumeFiles.delete(fileId); teacher.version++;
        return { teacher };
      }
      document.addEventListener("click", (event) => {
        const picker = $("#teacherSchedulePicker");
        if (picker?.open && !picker.contains(event.target)) picker.open = false;
      }, true);
      function bindTeacherEvents() {
        bindTeacherPortraits();
        bindTeacherCatalogMaterials();
        bindTeacherWorkEvents();
        if ($("#teacherScheduleCreate")) $("#teacherScheduleCreate").onclick = () => openTeacherUnavailable();
        const filters = $("#teacherListFilterForm");
        if (filters) {
          const province = filters.querySelector('[data-teacher-list-filter="province"]');
          const city = filters.querySelector('[data-teacher-list-filter="city"]');
          province.onchange = () => city.innerHTML = teacherListCityOptions(province.value);
          const apply = (next) => {
            if (!canAccessPage("teachers") || !hasOperationPermission("teachers.view") || teacherPersonalScheduleView()) return;
            teacherListState = { actor: currentUser, filters: next };
            const pagination = unifiedTablePaginationStates["m13-teachers"]; if (pagination) pagination.page = 1;
            renderPage();
          };
          filters.onsubmit = (event) => {
            event.preventDefault();
            if (!canAccessPage("teachers") || !hasOperationPermission("teachers.view") || teacherPersonalScheduleView()) return;
            apply(Object.fromEntries([...filters.querySelectorAll("[data-teacher-list-filter]")].map((input) => [input.dataset.teacherListFilter, input.value.trim()])));
          };
          $("#teacherListReset").onclick = () => apply(teacherEmptyListFilters());
        }
        if ($("#teacherAvailabilityOpen")) $("#teacherAvailabilityOpen").onclick = openTeacherAvailability;
        if ($("#teacherScheduleMonth")) $("#teacherScheduleMonth").onchange = (event) => {
          if (!/^\d{4}-\d{2}$/.test(event.target.value) || !teacherValidDate(event.target.value + "-01")) return;
          teacherScheduleContext(); teacherScheduleState.month = event.target.value; renderPage();
        };
        document.querySelectorAll("[data-teacher-schedule-view]").forEach((button) => button.onclick = () => {
          if (!teacherScheduleContext().managing || !["calendar", "gantt"].includes(button.dataset.teacherScheduleView)) return;
          teacherScheduleState.view = button.dataset.teacherScheduleView; renderPage();
        });
        const refreshTeacherScheduleFilter = () => {
          const scrollTop = $("#teacherScheduleOptions")?.scrollTop || 0;
          renderPage();
          const picker = $("#teacherSchedulePicker");
          if (picker) { picker.open = true; $("#teacherScheduleOptions").scrollTop = scrollTop; }
        };
        if ($("#teacherScheduleAll")) $("#teacherScheduleAll").onchange = (event) => {
          if (!teacherScheduleContext().managing) return;
          teacherScheduleState.selected = event.target.checked ? null : []; refreshTeacherScheduleFilter();
        };
        document.querySelectorAll("[data-teacher-schedule-filter]").forEach((input) => input.onchange = () => {
          const context = teacherScheduleContext(); if (!context.managing) return;
          const selected = new Set(context.selected.map((teacher) => teacher.id));
          if (input.checked && context.available.some((teacher) => teacher.id === input.dataset.teacherScheduleFilter)) selected.add(input.dataset.teacherScheduleFilter);
          else selected.delete(input.dataset.teacherScheduleFilter);
          teacherScheduleState.selected = [...selected]; refreshTeacherScheduleFilter();
        });
        document.querySelectorAll("[data-teacher-schedule-item]").forEach((button) => button.onclick = () => openTeacherScheduleItem(button.dataset.teacherId, button.dataset.scheduleKind, button.dataset.teacherScheduleItem));
        if ($("#teacherCreate")) $("#teacherCreate").onclick = () => openTeacherForm();
        if ($("#teacherScopeManage")) $("#teacherScopeManage").onclick = openTeacherScopes;
        document.querySelectorAll("[data-teacher-detail]").forEach((button) => button.onclick = () => openTeacherDetail(button.dataset.teacherDetail));
        document.querySelectorAll("[data-project-teacher-profile]").forEach((button) => button.onclick = () => openProjectTeacherProfile(button.dataset.projectTeacherProfile));
        document.querySelectorAll("[data-teacher-edit]").forEach((button) => button.onclick = () => openTeacherForm(button.dataset.teacherEdit));
        document.querySelectorAll("[data-teacher-unavailable]").forEach((button) => button.onclick = () => openTeacherUnavailable(button.dataset.teacherUnavailable, button.dataset.unavailableId || ""));
        document.querySelectorAll("[data-teacher-remove-unavailable]").forEach((button) => button.onclick = () => { const actor = currentUser; teacherConfirm("删除不可用日期", "确认删除该不可用日期？", () => { if (currentUser !== actor) return; const result = teacherDeleteUnavailable(button.dataset.teacherRemoveUnavailable, button.dataset.unavailableId); if (result.error) $("#teacherConfirmError").textContent = result.error; else { teacherRefresh(result.teacher.id); toast("不可用日期已删除"); } }); });
        document.querySelectorAll("[data-teacher-status]").forEach((button) => button.onclick = () => { const teacher = teacherById(button.dataset.teacherStatus), expected = teacher?.status, actor = currentUser; if (!teacherCanManage(teacher)) return; teacherConfirm(expected === "启用" ? "停用老师" : "恢复老师", `${expected === "启用" ? "停用" : "恢复"}${teacherName(teacher)}？`, () => { if (currentUser !== actor) return; const result = teacherSetStatus(teacher.id, expected); if (result.error) $("#teacherConfirmError").textContent = result.error; else { teacherRefresh(); toast(expected === "启用" ? "老师已停用" : "老师已恢复"); } }); });
        document.querySelectorAll("[data-teacher-reveal]").forEach((button) => button.onclick = () => { const teacher = teacherById(button.dataset.teacherReveal); if (!teacherCanFullContact(teacher)) return toast("无权查看完整联系方式"); const target = button.previousElementSibling; target.innerHTML = [["phone", "手机号"], ["email", "邮箱"], ["wechat", "微信号"]].map(([key, label]) => teacherInfoHtml(label, teacherRawContact(teacher, key))).join(""); button.remove(); });
        document.querySelectorAll("[data-teacher-channel-reveal]").forEach((button) => button.onclick = () => { const teacher = teacherById(button.dataset.teacherChannelReveal), channel = teacher?.channels.find((item) => item.id === button.dataset.channelId); if (!channel || !teacherCanFullContact(teacher) || !teacherCanChannel(teacher, channel)) return toast("无权查看渠道联系方式"); button.previousElementSibling.innerHTML = teacherInfoHtml("联系人", channel.contact) + [["phone", "联系电话"], ["wechat", "联系人微信号"], ["email", "联系人邮箱"]].map(([key, label]) => teacherInfoHtml(label, channel[key])).join("") + (teacherCanFee(teacher, channel) ? teacherRoleFeesHtml(channel.roleFees, false, teacher.teachingTypes) : ""); button.remove(); });
        document.querySelectorAll("[data-teacher-resume-delete]").forEach((button) => button.onclick = () => {
          const teacher = teacherById(button.dataset.teacherResumeDelete), actor = currentUser, version = teacher?.version;
          if (!teacherCanManage(teacher) || !teacherCanResume(teacher, "delete")) return;
          teacherConfirm("删除简历", "确认删除该简历？", () => {
            if (currentUser !== actor) return;
            const result = teacherDeleteResume(teacher.id, button.dataset.resumeId, version);
            if (result.error) $("#teacherConfirmError").textContent = result.error;
            else { teacherRefresh(teacher.id); toast("简历已删除"); }
          });
        });
        document.querySelectorAll("[data-teacher-resume]").forEach((button) => button.onclick = () => openTeacherResume(button.dataset.teacherResume, button.dataset.resumeId, button.hasAttribute("data-resume-download")));
      }

      function preserveSettlementFees(fees,existing) {
        for (const role of TEACHER_TEACHING_TYPES)
          fees[role].settlement=existing?.roleFees?.[role]?.settlement || {fee:null};
      }
      function teacherPriceVersion(t) {
        return JSON.stringify([t.employeeCode,t.teachingTypes,t.priceChanges?.length||0,teacherPriceRoles(t).map(role=>teacherPriceValue(t,role))]);
      }
      function saveTeacherPrices(id,actor,version,values) {
        const t=teacherById(id);
        if (!canWriteTeacherPrices() || currentUser!==actor || t?.type!=="内部") return "当前账号无权维护内部结算价";
        if (teacherPriceVersion(t)!==version) return "老师信息或结算价已变更，请重新打开";
        const changes=[];
        for (const role of teacherPriceRoles(t)) {
          const before=teacherPriceValue(t,role);
          const raw=String(values[role]??"").trim();
          if (!raw && before==null) continue;
          const error=teacherFeeError(raw);
          if (error) return role+" · "+error;
          if (Number(raw)!==before) changes.push({role,before,after:Number(raw)});
        }
        if (!changes.length) return "请填写或修改结算价";
        const time=recordCreatedAt();
        for (const change of changes) {
          t.roleFees ||= {};
          t.roleFees[change.role] ||= {};
          t.roleFees[change.role].settlement={fee:change.after};
          Object.assign(change,{time,actor:actor.name});
        }
        t.priceChanges=[...changes,...(t.priceChanges||[])];
        return "";
      }
      function openTeacherPriceEditor(id) {
        const t=teacherById(id);
        if (!canWriteTeacherPrices() || t?.type!=="内部") return;
        const actor=currentUser,version=teacherPriceVersion(t),roles=teacherPriceRoles(t);
        const [name,dept,directions]=teacherPriceProfile(t);
        const fields=roles.map((role,i)=>`<div class="form-group"><label for="teacherPrice${i}">${role}（元/天）</label>
          <input id="teacherPrice${i}" class="input" inputmode="decimal" placeholder="未维护" value="${teacherPriceValue(t,role)??""}"></div>`).join("");
        openModal(`<div class="modal-head"><div class="modal-title">维护内部结算价</div><button class="icon-btn close" data-close>×</button></div>
          <form id="teacherPriceForm"><div class="modal-body"><strong>${name} · ${dept}</strong><p class="list-sub">${directions}</p>
          <div class="form-grid">${fields}</div><p class="list-sub">结算价按天填写，最多两位小数。缺价的授课类型需补齐后才能确认项目课酬。</p>
          <div id="teacherPriceError" role="alert" class="form-error"></div></div>
          <div class="modal-foot"><button type="button" class="btn" data-close>取消</button><button class="btn btn-primary" type="submit">保存</button></div></form>`);
        const form=$("#teacherPriceForm");
        form.onsubmit=e=>{
          e.preventDefault();
          if ($("#teacherPriceForm")!==form) return;
          const error=saveTeacherPrices(id,actor,version,Object.fromEntries(roles.map((role,i)=>[role,$("#teacherPrice"+i).value])));
          if (error) return $("#teacherPriceError").textContent=error;
          const filter=$("#teacherPriceFilter")?.value;
          closeOverlay();renderPage();
          if (filter && $("#teacherPriceFilter")) {
            $("#teacherPriceFilter").value=filter;
            $("#teacherPriceFilter").onchange();
          }
          toast("内部结算价已保存");
        };
      }
      function openTeacherPriceHistory(id) {
        const t=teacherById(id);
        if (!canReadTeacherPrices() || t?.type!=="内部") return;
        const rows=(t.priceChanges||[]).map(c=>`<tr><td>${escapeHtml(c.time)}</td><td>${escapeHtml(c.role)}</td><td>${teacherPriceText(c.before)}</td><td>${teacherPriceText(c.after)}</td><td>${escapeHtml(c.actor)}</td></tr>`).join("");
        openModal(`<div class="modal-head"><div class="modal-title">${escapeHtml(teacherName(t))} · 结算价变更记录</div><button class="icon-btn close" data-close>×</button></div>
          <div class="modal-body">${projectFinanceTable(["维护时间","授课类型","原价（元/天）","新价（元/天）","维护人"],rows,"暂无变更记录")}</div>`);
      }
      function bindTeacherPrices() {
        document.querySelectorAll("[data-fill-price]").forEach(b=>b.onclick=()=>openTeacherPriceEditor(b.dataset.fillPrice));
        document.querySelectorAll("[data-price-history]").forEach(b=>b.onclick=()=>openTeacherPriceHistory(b.dataset.priceHistory));
        const filter=$("#teacherPriceFilter");
        if (filter) filter.onchange=()=>{
          let count=0;
          document.querySelectorAll("[data-price-row]").forEach(row=>{
            row.hidden=!!filter.value && row.dataset.priceRow!==filter.value;
            if (!row.hidden) count++;
          });
          $("#priceNoRows").hidden=!!count || !filter.value;
        };
      }
