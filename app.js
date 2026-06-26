const storageKey = "supermart-task-hub-v1";
const todayKey = new Date().toISOString().slice(0, 10);

const state = loadState();
let selectedCall = "morning";
let pendingDoneTaskId = null;
let isAdmin = sessionStorage.getItem("supermart-admin") === "true";
const adminPin = "admin123";

const suggestedTasks = [
  { name: "Check expiry dates in dairy section", team: "Fresh Produce" },
  { name: "Rotate stock using FIFO", team: "Stock Room" },
  { name: "Clean entrance and basket area", team: "Housekeeping" },
  { name: "Count cash float before opening", team: "Billing" },
  { name: "Refill fast-moving snacks aisle", team: "Stock Room" },
  { name: "Verify price tags for offers", team: "Billing" },
  { name: "Sanitize checkout counters", team: "Housekeeping" },
  { name: "Check vegetable freshness", team: "Fresh Produce" }
];

const sampleData = {
  teams: ["Fresh Produce", "Billing", "Stock Room", "Housekeeping"],
  employees: [
    { id: crypto.randomUUID(), name: "Priya Shah", mobile: "+91 98765 43210", employeeId: "SM-1042", idDetails: "Aadhaar verified", team: "Fresh Produce" },
    { id: crypto.randomUUID(), name: "Rahul Nair", mobile: "+91 99887 77665", employeeId: "SM-1180", idDetails: "PAN verified", team: "Billing" },
    { id: crypto.randomUUID(), name: "Asha Menon", mobile: "+91 91234 56789", employeeId: "SM-1212", idDetails: "Aadhaar verified", team: "Stock Room" }
  ],
  tasks: [
    { id: crypto.randomUUID(), name: "Check vegetable freshness", team: "Fresh Produce", assignee: "Priya Shah", due: "08:30", status: "Todo" },
    { id: crypto.randomUUID(), name: "Open billing counters", team: "Billing", assignee: "Rahul Nair", due: "09:00", status: "In Progress" },
    { id: crypto.randomUUID(), name: "Unload morning stock delivery", team: "Stock Room", assignee: "Asha Menon", due: "10:00", status: "Todo" }
  ],
  issues: [],
  calls: {},
  messages: [],
  meetings: [
    { id: crypto.randomUUID(), title: "Evening sales handover", team: "Billing", dateTime: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16), link: "https://meet.google.com/" }
  ]
};

function loadState() {
  const saved = localStorage.getItem(storageKey);
  const fallback = { teams: [], employees: [], tasks: [], issues: [], calls: {}, messages: [], meetings: [] };
  if (!saved) return fallback;
  return { ...fallback, ...JSON.parse(saved) };
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function byId(id) {
  return document.getElementById(id);
}

function setTodayTitle() {
  const date = new Date();
  byId("todayTitle").textContent = date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric"
  });
  byId("callDate").textContent = todayKey;
}

function init() {
  setTodayTitle();
  bindNavigation();
  bindForms();
  bindDoneDialog();
  bindAdminDialog();
  ensureTodayCalls();
  render();
}

function bindNavigation() {
  document.querySelectorAll(".nav-tab").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".nav-tab").forEach((tab) => tab.classList.remove("active"));
      document.querySelectorAll(".view").forEach((view) => view.classList.remove("active-view"));
      button.classList.add("active");
      byId(button.dataset.view).classList.add("active-view");
    });
  });

  document.querySelectorAll(".segment").forEach((button) => {
    button.addEventListener("click", () => {
      selectedCall = button.dataset.call;
      document.querySelectorAll(".segment").forEach((segment) => segment.classList.remove("active"));
      button.classList.add("active");
      renderAttendance();
    });
  });
}

function bindForms() {
  byId("seedBtn").addEventListener("click", () => {
    if (!state.teams.length && !state.employees.length && !state.tasks.length) {
      Object.assign(state, structuredClone(sampleData));
      ensureTodayCalls();
      saveState();
      render();
      return;
    }
    alert("Sample data loads only when the app is empty.");
  });

  byId("teamForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const team = byId("teamName").value.trim();
    if (team && !state.teams.includes(team)) {
      state.teams.push(team);
      byId("teamName").value = "";
      saveState();
      render();
    }
  });

  byId("employeeForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.employees.push({
      id: crypto.randomUUID(),
      name: byId("employeeName").value.trim(),
      mobile: byId("employeeMobile").value.trim(),
      employeeId: byId("employeeId").value.trim(),
      idDetails: byId("employeeIdDetails").value.trim(),
      team: byId("employeeTeam").value
    });
    event.target.reset();
    ensureTodayCalls();
    saveState();
    render();
  });

  byId("taskForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!isAdmin) return;
    const editingTaskId = byId("editingTaskId").value;
    const payload = {
      name: byId("taskName").value.trim(),
      team: byId("taskTeam").value,
      assignee: byId("taskAssignee").value,
      due: byId("taskDue").value
    };
    if (editingTaskId) {
      const task = state.tasks.find((item) => item.id === editingTaskId);
      if (task) Object.assign(task, payload);
    } else {
      state.tasks.push({
        id: crypto.randomUUID(),
        ...payload,
        status: "Todo"
      });
    }
    resetTaskForm();
    saveState();
    render();
  });

  byId("cancelEditTaskBtn").addEventListener("click", resetTaskForm);

  byId("issueForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.issues.unshift({
      id: crypto.randomUUID(),
      taskId: byId("issueTask").value,
      memberId: byId("issueMember").value,
      text: byId("issueText").value.trim(),
      createdAt: new Date().toISOString(),
      resolved: false
    });
    event.target.reset();
    saveState();
    render();
  });

  byId("chatMember").addEventListener("change", renderChat);
  byId("privateCallBtn").addEventListener("click", () => {
    const member = getSelectedChatMember();
    if (member) alert(`Private call started with ${member.name}.`);
  });

  byId("messageForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const member = getSelectedChatMember();
    if (!member) return;
    state.messages.unshift({
      id: crypto.randomUUID(),
      memberId: member.id,
      text: byId("messageText").value.trim(),
      createdAt: new Date().toISOString()
    });
    byId("messageText").value = "";
    saveState();
    renderChat();
  });

  byId("meetingForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!isAdmin) return;
    state.meetings.push({
      id: crypto.randomUUID(),
      title: byId("meetingTitle").value.trim(),
      team: byId("meetingTeam").value,
      dateTime: byId("meetingDateTime").value,
      link: byId("meetingLink").value.trim()
    });
    event.target.reset();
    saveState();
    render();
  });
}

function bindAdminDialog() {
  byId("adminToggleBtn").addEventListener("click", () => {
    if (isAdmin) {
      isAdmin = false;
      sessionStorage.removeItem("supermart-admin");
      resetTaskForm();
      render();
      return;
    }
    byId("adminPin").value = "";
    byId("adminError").textContent = "";
    byId("adminDialog").showModal();
  });

  byId("cancelAdmin").addEventListener("click", () => byId("adminDialog").close());

  byId("adminForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (byId("adminPin").value !== adminPin) {
      byId("adminError").textContent = "Incorrect PIN.";
      return;
    }
    isAdmin = true;
    sessionStorage.setItem("supermart-admin", "true");
    byId("adminDialog").close();
    render();
  });
}

function bindDoneDialog() {
  byId("cancelDone").addEventListener("click", () => byId("doneDialog").close());
  byId("proofPhoto").addEventListener("change", (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      byId("proofPreview").innerHTML = `<img alt="Selected proof" src="${reader.result}" />`;
    };
    reader.readAsDataURL(file);
  });

  byId("doneForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const task = state.tasks.find((item) => item.id === pendingDoneTaskId);
    const file = byId("proofPhoto").files[0];
    if (!task || !file) return;
    const reader = new FileReader();
    reader.onload = () => {
      task.status = "Done";
      task.completedAt = byId("completedTime").value;
      task.proofPhoto = reader.result;
      pendingDoneTaskId = null;
      byId("doneDialog").close();
      byId("doneForm").reset();
      byId("proofPreview").innerHTML = "";
      saveState();
      render();
    };
    reader.readAsDataURL(file);
  });
}

function ensureTodayCalls() {
  state.calls[todayKey] ||= { morning: {}, evening: {} };
  state.employees.forEach((employee) => {
    state.calls[todayKey].morning[employee.id] ||= false;
    state.calls[todayKey].evening[employee.id] ||= false;
  });
}

function render() {
  ensureTodayCalls();
  renderAdminMode();
  renderMetrics();
  renderSelects();
  renderTeams();
  renderEmployees();
  renderSuggestions();
  renderTasks();
  renderAttendance();
  renderIssues();
  renderCallSummary();
  renderMeetings();
  renderRecentDone();
  renderChat();
}

function renderAdminMode() {
  document.body.classList.toggle("admin-mode", isAdmin);
  byId("adminBadge").textContent = isAdmin ? "Admin mode" : "Staff mode";
  byId("adminToggleBtn").textContent = isAdmin ? "Admin logout" : "Admin login";
}

function renderMetrics() {
  byId("employeeCount").textContent = state.employees.length;
  byId("teamCount").textContent = state.teams.length;
  byId("openTaskCount").textContent = state.tasks.filter((task) => task.status !== "Done").length;
  byId("blockageCount").textContent = state.issues.filter((issue) => !issue.resolved).length;
}

function renderSelects() {
  fillSelect("employeeTeam", state.teams, "Add a team first");
  fillSelect("taskTeam", state.teams, "Add a team first");
  fillSelect("taskAssignee", state.employees.map((employee) => employee.name), "Add an employee first");
  fillSelect("meetingTeam", state.teams, "All teams");
  fillSelect("chatMember", state.employees.map((employee) => employee.name), "Add an employee first", true);
  fillSelect("issueMember", state.employees.map((employee) => employee.name), "Add an employee first", true, "id");
  fillSelect("issueTask", state.tasks.map((task) => task.name), "Add a task first", true, "taskId");
}

function fillSelect(id, items, emptyText, keepById = false, mode = "value") {
  const select = byId(id);
  const current = select.value;
  select.innerHTML = "";
  if (!items.length) {
    select.innerHTML = `<option value="">${emptyText}</option>`;
    return;
  }
  if (mode === "id") {
    state.employees.forEach((employee) => select.add(new Option(employee.name, employee.id)));
  } else if (mode === "taskId") {
    state.tasks.forEach((task) => select.add(new Option(task.name, task.id)));
  } else {
    items.forEach((item) => select.add(new Option(item, item)));
  }
  if (keepById && [...select.options].some((option) => option.value === current)) select.value = current;
}

function renderTeams() {
  byId("teamList").innerHTML = state.teams.length
    ? state.teams.map((team) => `<span class="team-tag">${escapeHtml(team)}</span>`).join("")
    : `<p class="empty-state">No teams added yet.</p>`;
}

function renderEmployees() {
  byId("employeeList").innerHTML = state.employees.length
    ? state.employees.map((employee) => `
      <article class="person-card">
        <div>
          <strong>${escapeHtml(employee.name)}</strong>
          <div class="person-meta">
            <span>${escapeHtml(employee.mobile)}</span>
            <span>${escapeHtml(employee.employeeId)}</span>
            <span>${escapeHtml(employee.team || "No team")}</span>
            <span>${escapeHtml(employee.idDetails || "ID details pending")}</span>
          </div>
        </div>
        ${isAdmin ? `<button class="mini-btn warning" data-delete-employee="${employee.id}" type="button">Delete</button>` : ""}
      </article>
    `).join("")
    : `<p class="empty-state">Add employees with mobile number and ID details.</p>`;

  document.querySelectorAll("[data-delete-employee]").forEach((button) => {
    button.addEventListener("click", () => deleteEmployee(button.dataset.deleteEmployee));
  });
}

function renderSuggestions() {
  byId("suggestedTasks").innerHTML = suggestedTasks.map((task) => `
    <article class="suggestion-card">
      <div>
        <strong>${escapeHtml(task.name)}</strong>
        <span>${escapeHtml(task.team)}</span>
      </div>
      <button class="mini-btn" data-suggested-task="${escapeHtml(task.name)}" data-suggested-team="${escapeHtml(task.team)}" type="button">Add</button>
    </article>
  `).join("");

  document.querySelectorAll("[data-suggested-task]").forEach((button) => {
    button.addEventListener("click", () => {
      const preferredTeam = state.teams.includes(button.dataset.suggestedTeam) ? button.dataset.suggestedTeam : state.teams[0] || "";
      if (!isAdmin) return;
      state.tasks.push({
        id: crypto.randomUUID(),
        name: button.dataset.suggestedTask,
        team: preferredTeam,
        assignee: state.employees.find((employee) => employee.team === preferredTeam)?.name || state.employees[0]?.name || "",
        due: "",
        status: "Todo"
      });
      saveState();
      render();
    });
  });
}

function renderTasks() {
  const buckets = {
    Todo: byId("todoTasks"),
    "In Progress": byId("progressTasks"),
    Done: byId("doneTasks")
  };
  Object.values(buckets).forEach((bucket) => (bucket.innerHTML = ""));
  state.tasks.forEach((task) => buckets[task.status].insertAdjacentHTML("beforeend", taskCard(task)));
  byId("todoCount").textContent = state.tasks.filter((task) => task.status === "Todo").length;
  byId("progressCount").textContent = state.tasks.filter((task) => task.status === "In Progress").length;
  byId("doneCount").textContent = state.tasks.filter((task) => task.status === "Done").length;
  Object.entries(buckets).forEach(([status, bucket]) => {
    if (!bucket.innerHTML) bucket.innerHTML = `<p class="empty-state">No ${status.toLowerCase()} tasks.</p>`;
  });

  document.querySelectorAll("[data-move]").forEach((button) => {
    button.addEventListener("click", () => moveTask(button.dataset.task, button.dataset.move));
  });
  document.querySelectorAll("[data-delete-task]").forEach((button) => {
    button.addEventListener("click", () => deleteTask(button.dataset.deleteTask));
  });
  document.querySelectorAll("[data-edit-task]").forEach((button) => {
    button.addEventListener("click", () => editTask(button.dataset.editTask));
  });
}

function taskCard(task) {
  const statusClass = task.status.replace(/\s/g, "-");
  const proof = task.proofPhoto ? `<img alt="Proof for ${escapeHtml(task.name)}" src="${task.proofPhoto}" />` : "";
  return `
    <article class="task-card">
      <span class="status-chip status-${statusClass}">${task.status}</span>
      <strong>${escapeHtml(task.name)}</strong>
      <div class="task-meta">
        <span>${escapeHtml(task.team || "No team")}</span>
        <span>${escapeHtml(task.assignee || "Unassigned")}</span>
        <span>${task.due ? `Due ${escapeHtml(task.due)}` : "No due time"}</span>
        ${task.completedAt ? `<span>Done ${formatDateTime(task.completedAt)}</span>` : ""}
      </div>
      ${proof}
      <div class="task-actions">
        ${task.status !== "Todo" ? `<button class="mini-btn" data-task="${task.id}" data-move="Todo" type="button">Todo</button>` : ""}
        ${task.status !== "In Progress" ? `<button class="mini-btn" data-task="${task.id}" data-move="In Progress" type="button">In Progress</button>` : ""}
        ${task.status !== "Done" ? `<button class="mini-btn" data-task="${task.id}" data-move="Done" type="button">Done</button>` : ""}
        ${isAdmin ? `<button class="mini-btn" data-edit-task="${task.id}" type="button">Edit</button>` : ""}
        ${isAdmin ? `<button class="mini-btn warning" data-delete-task="${task.id}" type="button">Delete</button>` : ""}
      </div>
    </article>
  `;
}

function editTask(taskId) {
  if (!isAdmin) return;
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) return;
  byId("editingTaskId").value = task.id;
  byId("taskName").value = task.name;
  byId("taskTeam").value = task.team;
  byId("taskAssignee").value = task.assignee;
  byId("taskDue").value = task.due || "";
  byId("taskFormTitle").textContent = "Update Task";
  byId("saveTaskBtn").textContent = "Update task";
  byId("cancelEditTaskBtn").hidden = false;
}

function resetTaskForm() {
  byId("taskForm").reset();
  byId("editingTaskId").value = "";
  byId("taskFormTitle").textContent = "Add Task";
  byId("saveTaskBtn").textContent = "Add task";
  byId("cancelEditTaskBtn").hidden = true;
}

function moveTask(taskId, status) {
  const task = state.tasks.find((item) => item.id === taskId);
  if (!task) return;
  if (status === "Done") {
    pendingDoneTaskId = taskId;
    byId("doneTaskTitle").textContent = task.name;
    byId("completedTime").value = new Date().toISOString().slice(0, 16);
    byId("doneDialog").showModal();
    return;
  }
  task.status = status;
  delete task.completedAt;
  delete task.proofPhoto;
  saveState();
  render();
}

function deleteTask(taskId) {
  if (!isAdmin) return;
  const index = state.tasks.findIndex((task) => task.id === taskId);
  if (index >= 0) state.tasks.splice(index, 1);
  saveState();
  render();
}

function deleteEmployee(employeeId) {
  if (!isAdmin) return;
  const employee = state.employees.find((item) => item.id === employeeId);
  state.employees = state.employees.filter((item) => item.id !== employeeId);
  if (employee) {
    state.tasks.forEach((task) => {
      if (task.assignee === employee.name) task.assignee = "";
    });
    Object.values(state.calls).forEach((day) => {
      delete day.morning?.[employeeId];
      delete day.evening?.[employeeId];
    });
  }
  saveState();
  render();
}

function renderAttendance() {
  const call = state.calls[todayKey]?.[selectedCall] || {};
  byId("attendanceList").innerHTML = state.employees.length
    ? state.employees.map((employee) => `
      <article class="attendance-card">
        <div>
          <strong>${escapeHtml(employee.name)}</strong>
          <div class="person-meta"><span>${escapeHtml(employee.team || "No team")}</span></div>
        </div>
        <button class="mini-btn ${call[employee.id] ? "joined" : ""}" data-attendance="${employee.id}" type="button">
          ${call[employee.id] ? "Joined" : "Join"}
        </button>
      </article>
    `).join("")
    : `<p class="empty-state">Add employees to track status call attendance.</p>`;

  document.querySelectorAll("[data-attendance]").forEach((button) => {
    button.addEventListener("click", () => {
      const employeeId = button.dataset.attendance;
      state.calls[todayKey][selectedCall][employeeId] = !state.calls[todayKey][selectedCall][employeeId];
      saveState();
      render();
    });
  });
}

function renderCallSummary() {
  const call = state.calls[todayKey] || { morning: {}, evening: {} };
  const total = state.employees.length || 1;
  const morning = Object.values(call.morning || {}).filter(Boolean).length;
  const evening = Object.values(call.evening || {}).filter(Boolean).length;
  byId("callSummary").innerHTML = `
    <article class="call-card"><strong>Morning call</strong><p class="person-meta">${morning}/${total} joined</p></article>
    <article class="call-card"><strong>Evening call</strong><p class="person-meta">${evening}/${total} joined</p></article>
  `;
}

function renderIssues() {
  byId("issueList").innerHTML = state.issues.length
    ? state.issues.map((issue) => {
      const task = state.tasks.find((item) => item.id === issue.taskId);
      const member = state.employees.find((item) => item.id === issue.memberId);
      return `
        <article class="issue-card">
          <strong>${escapeHtml(task?.name || "General issue")}</strong>
          <p>${escapeHtml(issue.text)}</p>
          <div class="issue-meta">
            <span>${escapeHtml(member?.name || "Unknown member")}</span>
            <span>${new Date(issue.createdAt).toLocaleString()}</span>
          </div>
        </article>
      `;
    }).join("")
    : `<p class="empty-state">No blockages reported.</p>`;
}

function renderRecentDone() {
  const done = state.tasks.filter((task) => task.status === "Done").slice(-3).reverse();
  byId("recentDone").innerHTML = done.length
    ? done.map((task) => `
      <article class="activity-card">
        <strong>${escapeHtml(task.name)}</strong>
        <p class="person-meta">${task.completedAt ? formatDateTime(task.completedAt) : "Completed"}</p>
        ${task.proofPhoto ? `<img alt="Proof for ${escapeHtml(task.name)}" src="${task.proofPhoto}" />` : ""}
      </article>
    `).join("")
    : "No completed tasks yet.";
}

function renderMeetings() {
  const sorted = [...state.meetings].sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));
  const markup = sorted.length
    ? sorted.map((meeting) => `
      <article class="meeting-card">
        <div>
          <strong>${escapeHtml(meeting.title)}</strong>
          <div class="person-meta">
            <span>${escapeHtml(meeting.team || "All teams")}</span>
            <span>${formatDateTime(meeting.dateTime)}</span>
          </div>
        </div>
        <div class="task-actions">
          ${meeting.link ? `<a class="mini-btn" href="${escapeHtml(meeting.link)}" target="_blank" rel="noreferrer">Join</a>` : ""}
          ${isAdmin ? `<button class="mini-btn warning" data-delete-meeting="${meeting.id}" type="button">Delete</button>` : ""}
        </div>
      </article>
    `).join("")
    : `<p class="empty-state">No meetings scheduled.</p>`;

  byId("meetingList").innerHTML = markup;
  byId("meetingSummary").innerHTML = markup;

  document.querySelectorAll("[data-delete-meeting]").forEach((button) => {
    button.addEventListener("click", () => deleteMeeting(button.dataset.deleteMeeting));
  });
}

function deleteMeeting(meetingId) {
  if (!isAdmin) return;
  state.meetings = state.meetings.filter((meeting) => meeting.id !== meetingId);
  saveState();
  render();
}

function renderChat() {
  const member = getSelectedChatMember();
  byId("phoneLink").href = member?.mobile ? `tel:${member.mobile.replace(/\s/g, "")}` : "#";
  byId("messageThread").innerHTML = member
    ? state.messages
        .filter((message) => message.memberId === member.id)
        .map((message) => `
          <article class="message-card">
            <strong>Private note to ${escapeHtml(member.name)}</strong>
            <p>${escapeHtml(message.text)}</p>
            <div class="person-meta">${new Date(message.createdAt).toLocaleString()}</div>
          </article>
        `).join("") || `<p class="empty-state">No private messages yet.</p>`
    : `<p class="empty-state">Add an employee to start calls and messages.</p>`;
}

function getSelectedChatMember() {
  const selectedName = byId("chatMember").value;
  return state.employees.find((employee) => employee.name === selectedName) || state.employees[0];
}

function formatDateTime(value) {
  return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("service-worker.js").catch(() => {});
}

init();
