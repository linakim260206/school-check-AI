import {
  getState,
  addItem,
  updateItem,
  deleteItem,
  addSchedule,
  updateSchedule,
  deleteSchedule,
  addPractice,
  addFeedback,
  updateFeedback,
  updateProfileName,
  updateProfileAvatar,
  resetState,
  labels
} from "./data.js";
import { generateAzureOpenAIFeedback } from "./ai.js";

const views = ["dashboard", "materials", "schedule", "aiTutor", "feedback", "checklist", "settings"];
let scheduleRange = "today";
let editingMaterialId = null;
let editingScheduleId = null;

const refs = {
  menuNav: document.querySelector("#menuNav"),
  viewTitle: document.querySelector("#viewTitle"),
  userAvatarDisplay: document.querySelector("#userAvatarDisplay"),
  userNameDisplay: document.querySelector("#userNameDisplay"),
  heroStats: document.querySelector("#heroStats"),
  dashboardCards: document.querySelector("#dashboardCards"),
  materialForm: document.querySelector("#materialForm"),
  materialSubmitBtn: document.querySelector("#materialSubmitBtn"),
  materialCancelBtn: document.querySelector("#materialCancelBtn"),
  materialList: document.querySelector("#materialList"),
  materialSubjectFilter: document.querySelector("#materialSubjectFilter"),
  scheduleForm: document.querySelector("#scheduleForm"),
  scheduleSubmitBtn: document.querySelector("#scheduleSubmitBtn"),
  scheduleCancelBtn: document.querySelector("#scheduleCancelBtn"),
  scheduleList: document.querySelector("#scheduleList"),
  requestPermissionBtn: document.querySelector("#requestPermissionBtn"),
  practiceForm: document.querySelector("#practiceForm"),
  latestFeedback: document.querySelector("#latestFeedback"),
  feedbackList: document.querySelector("#feedbackList"),
  checklistPanels: document.querySelector("#checklistPanels"),
  profileNameForm: document.querySelector("#profileNameForm"),
  profileNameInput: document.querySelector("#profileNameInput"),
  profileAvatarInput: document.querySelector("#profileAvatarInput"),
  resetDataBtn: document.querySelector("#resetDataBtn")
};

function getProfileAvatar() {
  const raw = getState().profileAvatar;
  return (raw || "🧑‍🎓").toString().trim() || "🧑‍🎓";
}

function getProfileName() {
  const raw = getState().profileName;
  return (raw || "Kim Seo-yeon").toString().trim() || "Kim Seo-yeon";
}

function renderProfileName() {
  const name = getProfileName();
  const avatar = getProfileAvatar();
  refs.userAvatarDisplay.textContent = avatar;
  refs.userNameDisplay.textContent = name;
  refs.profileNameInput.value = name;
  refs.profileAvatarInput.value = avatar;
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${formatDate(value)} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function isToday(input) {
  const date = new Date(input);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function isWithinWeek(input) {
  const date = new Date(input);
  const now = new Date();
  const diff = date.getTime() - now.getTime();
  return diff >= -86400000 && diff <= 6 * 86400000;
}

function getUpcomingSchedules(state) {
  return [...state.schedules]
    .sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime))
    .filter((schedule) => new Date(schedule.dateTime) >= new Date());
}

function getUnCheckedFeedback(state) {
  return state.feedbacks.filter((feedback) => !feedback.checked);
}

function calcRate(done, total) {
  if (total === 0) return 0;
  return Math.round((done / total) * 100);
}

function clipSummary(text, maxLength = 72) {
  if (!text) return "요약 내용이 없습니다.";
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}...`;
}

function renderDashboard() {
  const state = getState();
  const profileName = getProfileName();
  const todayItems = state.items.filter((item) => isToday(item.dueDate) && !item.completed);
  const upcomingSchedules = getUpcomingSchedules(state).slice(0, 3);
  const uncheckedFeedback = getUnCheckedFeedback(state);
  const latestFeedbacks = state.feedbacks.slice(0, 3);

  const doneMaterials = state.items.filter((item) => item.completed).length;
  const doneSchedules = state.schedules.filter((schedule) => schedule.checked).length;
  const doneFeedbacks = state.feedbacks.filter((feedback) => feedback.checked).length;

  const materialRate = calcRate(doneMaterials, state.items.length);
  const scheduleRate = calcRate(doneSchedules, state.schedules.length);
  const feedbackRate = calcRate(doneFeedbacks, state.feedbacks.length);

  const combinedDone = doneMaterials + doneSchedules;
  const combinedTotal = state.items.length + state.schedules.length;
  const weeklyProgress = calcRate(combinedDone, combinedTotal);
  const pendingTotal = Math.max(combinedTotal - combinedDone, 0);

  refs.heroStats.innerHTML = `<small>Weekly Progress</small><strong>${Math.round(
    weeklyProgress
  )}%</strong><span>${doneMaterials}개 준비물 완료</span><div class="progress-track"><span style="width:${weeklyProgress}%"></span></div>`;

  refs.dashboardCards.innerHTML = `
    <article class="card stats-card">
      <div class="card-head">
        <h3>Quick Stats</h3>
      </div>
      <div class="stats-counters">
        <div class="counter-box"><small>Completed</small><strong>${combinedDone}</strong></div>
        <div class="counter-box"><small>Pending</small><strong>${pendingTotal}</strong></div>
      </div>
      <div class="meter-list">
        <div class="meter-row"><span>Materials</span><strong>${doneMaterials}/${state.items.length || 0}</strong><div class="progress-track"><span style="width:${materialRate}%"></span></div></div>
        <div class="meter-row"><span>Schedule</span><strong>${doneSchedules}/${state.schedules.length || 0}</strong><div class="progress-track"><span style="width:${scheduleRate}%"></span></div></div>
        <div class="meter-row"><span>AI Review</span><strong>${doneFeedbacks}/${state.feedbacks.length || 0}</strong><div class="progress-track"><span style="width:${feedbackRate}%"></span></div></div>
      </div>
    </article>

    <article class="card ai-progress-card">
      <div class="card-head">
        <h3>AI Tutor Progress</h3>
        <button class="text-link" data-open-view="aiTutor">Review</button>
      </div>
      <ul class="list">
        ${
          latestFeedbacks.length
            ? latestFeedbacks
                .map(
                  (feedback) => `<li class="list-item"><div class="list-top"><strong>피드백 #${feedback.id.slice(
                    -4
                  )}</strong><span class="badge ${feedback.checked ? "ok" : "warn"}">${
                    feedback.checked ? "완료" : "대기"
                  }</span></div><div class="list-meta">${escapeHtml(clipSummary(feedback.improvements))}</div></li>`
                )
                .join("")
            : "<li class=\"list-item\">AI 피드백 이력이 없습니다.</li>"
        }
      </ul>
    </article>

    <article class="card schedule-card">
      <div class="card-head">
        <h3>Schedule</h3>
        <button class="text-link" data-open-view="schedule">View all</button>
      </div>
      <ul class="list">
        ${
          upcomingSchedules.length
            ? upcomingSchedules
                .map(
                  (schedule) => `<li class="list-item"><div class="list-top"><strong>${escapeHtml(
                    schedule.title
                  )}</strong><span>${labels.scheduleType[schedule.type]}</span></div><div class="list-meta">${formatDateTime(
                    schedule.dateTime
                  )}</div></li>`
                )
                .join("")
            : "<li class=\"list-item\">등록된 일정이 없습니다.</li>"
        }
      </ul>
    </article>

    <article class="card attention-card">
      <h3>미확인 AI 피드백</h3>
      <p><strong>${uncheckedFeedback.length}개</strong>의 피드백이 남아 있어요.</p>
      <button class="primary" data-open-view="feedback">피드백 확인</button>
    </article>

    <article class="card">
      <h3>오늘 준비물</h3>
      <ul class="list">
        ${
          todayItems.length
            ? todayItems
                .map(
                  (item) => `<li class="list-item"><div class="list-top"><strong>${escapeHtml(
                    item.name
                  )}</strong><span>${escapeHtml(item.subject)}</span></div><div class="list-meta">${formatDate(
                    item.dueDate
                  )}</div></li>`
                )
                .join("")
            : "<li class=\"list-item\">오늘 준비물 일정이 없습니다.</li>"
        }
      </ul>
    </article>
  `;

  const greetingEl = document.querySelector("#view-dashboard .hero-card h2");
  if (greetingEl) {
    greetingEl.textContent = `안녕하세요, ${profileName}님`;
  }
}

function renderMaterialFilter() {
  const state = getState();
  const subjects = Array.from(new Set(state.items.map((item) => item.subject))).sort();
  const current = refs.materialSubjectFilter.value || "all";
  refs.materialSubjectFilter.innerHTML = ["<option value=\"all\">전체 과목</option>"]
    .concat(subjects.map((subject) => `<option value="${escapeHtml(subject)}">${escapeHtml(subject)}</option>`))
    .join("");
  refs.materialSubjectFilter.value = subjects.includes(current) || current === "all" ? current : "all";
}

function renderMaterials() {
  const state = getState();
  renderMaterialFilter();
  const filter = refs.materialSubjectFilter.value || "all";
  const list = state.items.filter((item) => (filter === "all" ? true : item.subject === filter));

  refs.materialList.innerHTML = list.length
    ? list
        .map(
          (item) => `
      <li class="list-item">
        <div class="list-top">
          <strong class="${item.completed ? "done" : ""}">${escapeHtml(item.name)}</strong>
          <div class="list-actions">
            <button class="icon-btn" data-action="edit-item" data-id="${item.id}">수정</button>
            <button class="icon-btn" data-action="toggle-item" data-id="${item.id}">${
            item.completed ? "취소" : "완료"
          }</button>
            <button class="icon-btn" data-action="delete-item" data-id="${item.id}">삭제</button>
          </div>
        </div>
        <div class="list-meta">${escapeHtml(item.subject)} | ${formatDate(item.dueDate)} | ${escapeHtml(item.note)}</div>
      </li>`
        )
        .join("")
    : "<li class=\"list-item\">조건에 맞는 준비물이 없습니다.</li>";
}

function getFilteredSchedules(state) {
  if (scheduleRange === "today") {
    return state.schedules.filter((schedule) => isToday(schedule.dateTime));
  }
  if (scheduleRange === "week") {
    return state.schedules.filter((schedule) => isWithinWeek(schedule.dateTime));
  }
  return state.schedules;
}

function renderSchedules() {
  const state = getState();
  const filtered = getFilteredSchedules(state).sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));

  refs.scheduleList.innerHTML = filtered.length
    ? filtered
        .map(
          (schedule) => `
      <li class="list-item">
        <div class="list-top">
          <strong class="${schedule.checked ? "done" : ""}">${escapeHtml(schedule.title)}</strong>
          <div class="list-actions">
            <button class="icon-btn" data-action="edit-schedule" data-id="${schedule.id}">수정</button>
            <button class="icon-btn" data-action="toggle-schedule" data-id="${schedule.id}">${
            schedule.checked ? "취소" : "확인"
          }</button>
            <button class="icon-btn" data-action="delete-schedule" data-id="${schedule.id}">삭제</button>
          </div>
        </div>
        <div class="list-meta">${labels.scheduleType[schedule.type]} | ${escapeHtml(schedule.subject)} | ${formatDateTime(
            schedule.dateTime
          )}</div>
      </li>`
        )
        .join("")
    : "<li class=\"list-item\">조건에 맞는 일정이 없습니다.</li>";

  document.querySelectorAll("[data-range]").forEach((button) => {
    button.classList.toggle("active", button.dataset.range === scheduleRange);
  });
}

function renderLatestFeedback() {
  const state = getState();
  const latest = state.feedbacks[0];
  if (!latest) {
    refs.latestFeedback.className = "feedback-block empty";
    refs.latestFeedback.innerHTML = "아직 피드백이 없습니다.";
    return;
  }

  refs.latestFeedback.className = "feedback-block";
  refs.latestFeedback.innerHTML = `
    <div class="feedback-item">
      <span class="badge ${latest.checked ? "ok" : "warn"}">${latest.checked ? "확인 완료" : "미확인"}</span>
      <div><strong>맞은 점</strong><p>${escapeHtml(latest.strengths)}</p></div>
      <div><strong>부족한 점</strong><p>${escapeHtml(latest.gaps)}</p></div>
      <div><strong>보완 방법</strong><p>${escapeHtml(latest.improvements)}</p></div>
      <div><strong>다시 써본 예시 답안</strong><p>${escapeHtml(latest.rewrittenExample)}</p></div>
    </div>
  `;
}

function renderFeedbackList() {
  const state = getState();
  refs.feedbackList.innerHTML = state.feedbacks.length
    ? state.feedbacks
        .map(
          (feedback) => `
      <li class="list-item">
        <div class="list-top">
          <strong>AI 피드백 #${feedback.id.slice(-4)}</strong>
          <button class="icon-btn" data-action="toggle-feedback" data-id="${feedback.id}">${
            feedback.checked ? "미확인으로" : "확인 완료"
          }</button>
        </div>
        <div class="feedback-item">
          <div><strong>맞은 점</strong><p>${escapeHtml(feedback.strengths)}</p></div>
          <div><strong>부족한 점</strong><p>${escapeHtml(feedback.gaps)}</p></div>
          <div><strong>보완 방법</strong><p>${escapeHtml(feedback.improvements)}</p></div>
          <div><strong>다시 써본 예시 답안</strong><p>${escapeHtml(feedback.rewrittenExample)}</p></div>
        </div>
      </li>
    `
        )
        .join("")
    : "<li class=\"list-item\">등록된 피드백이 없습니다.</li>";
}

function renderChecklist() {
  const state = getState();
  const upcoming = getUpcomingSchedules(state).slice(0, 3);
  const rows = [
    ...state.items.map((item) => ({
      id: item.id,
      type: "item",
      title: `[준비물] ${item.name}`,
      checked: item.completed
    })),
    ...state.schedules.map((schedule) => ({
      id: schedule.id,
      type: "schedule",
      title: `[일정] ${schedule.title}`,
      checked: schedule.checked
    })),
    ...state.feedbacks.map((feedback) => ({
      id: feedback.id,
      type: "feedback",
      title: `[피드백] #${feedback.id.slice(-4)}`,
      checked: feedback.checked
    }))
  ];

  const checkedCount = rows.filter((row) => row.checked).length;

  refs.checklistPanels.innerHTML = `
    <article class="card">
      <div class="card-head">
        <h3>Master Checklist</h3>
        <strong>${checkedCount}/${rows.length || 0}</strong>
      </div>
      <div class="list">
        ${
          rows.length
            ? rows
                .map(
                  (row) => `<label class="check-item"><span>${escapeHtml(row.title)}</span><input type="checkbox" data-action="check-row" data-type="${
                    row.type
                  }" data-id="${row.id}" ${row.checked ? "checked" : ""}></label>`
                )
                .join("")
            : "<div class=\"list-item\">표시할 체크리스트가 없습니다.</div>"
        }
      </div>
    </article>
    <article class="card">
      <h3>Active Alarms</h3>
      <ul class="list">
        ${upcoming
          .map(
            (schedule) => `<li class="list-item"><div class="list-top"><strong>${escapeHtml(
              schedule.title
            )}</strong><label><input type="checkbox" data-action="check-row" data-type="schedule" data-id="${
              schedule.id
            }" ${schedule.checked ? "checked" : ""}></label></div><div class="list-meta">${formatDateTime(
              schedule.dateTime
            )}</div></li>`
          )
          .join("") || "<li class=\"list-item\">예정된 알람이 없습니다.</li>"}
      </ul>
    </article>
  `;
}

function renderAll() {
  renderProfileName();
  renderDashboard();
  renderMaterials();
  renderSchedules();
  renderLatestFeedback();
  renderFeedbackList();
  renderChecklist();
}

function onProfileNameSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const profileName = (formData.get("profileName") || "").toString().trim();
  const profileAvatar = (formData.get("profileAvatar") || "").toString().trim();
  if (!profileName) {
    alert("이름을 입력하세요.");
    return;
  }
  if (!profileAvatar) {
    alert("프로필 아이콘을 선택하세요.");
    return;
  }
  updateProfileName(profileName);
  updateProfileAvatar(profileAvatar);
  renderAll();
}

function setMaterialEditMode(item) {
  editingMaterialId = item.id;
  refs.materialForm.elements.subject.value = item.subject;
  refs.materialForm.elements.name.value = item.name;
  refs.materialForm.elements.dueDate.value = item.dueDate;
  refs.materialForm.elements.note.value = item.note || "";
  refs.materialSubmitBtn.textContent = "수정 저장";
  refs.materialCancelBtn.classList.remove("hidden");
}

function clearMaterialEditMode() {
  editingMaterialId = null;
  refs.materialForm.reset();
  refs.materialSubmitBtn.textContent = "저장";
  refs.materialCancelBtn.classList.add("hidden");
}

function setScheduleEditMode(schedule) {
  editingScheduleId = schedule.id;
  refs.scheduleForm.elements.type.value = schedule.type;
  refs.scheduleForm.elements.subject.value = schedule.subject;
  refs.scheduleForm.elements.title.value = schedule.title;
  refs.scheduleForm.elements.dateTime.value = (schedule.dateTime || "").slice(0, 16);
  refs.scheduleForm.elements.note.value = schedule.note || "";
  refs.scheduleSubmitBtn.textContent = "수정 저장";
  refs.scheduleCancelBtn.classList.remove("hidden");
}

function clearScheduleEditMode() {
  editingScheduleId = null;
  refs.scheduleForm.reset();
  refs.scheduleSubmitBtn.textContent = "저장";
  refs.scheduleCancelBtn.classList.add("hidden");
}

function switchView(nextView) {
  views.forEach((view) => {
    const isActive = view === nextView;
    document.querySelector(`#view-${view}`)?.classList.toggle("active", isActive);
    document.querySelector(`[data-view=\"${view}\"]`)?.classList.toggle("active", isActive);
  });
  refs.viewTitle.textContent = nextView;
}

function requestNotificationPermission() {
  if (!("Notification" in window)) {
    alert("이 브라우저는 알림을 지원하지 않습니다.");
    return;
  }
  Notification.requestPermission();
}

function notifyUpcomingSchedules() {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  const state = getState();
  const now = Date.now();
  state.schedules.forEach((schedule) => {
    const target = new Date(schedule.dateTime).getTime();
    const in24h = target - now <= 24 * 60 * 60 * 1000 && target >= now;
    if (in24h && !schedule.notified) {
      new Notification(`다가오는 일정: ${schedule.title}`, {
        body: `${labels.scheduleType[schedule.type]} | ${formatDateTime(schedule.dateTime)}`
      });
      updateSchedule(schedule.id, { notified: true });
    }
  });
}

function onMenuClick(event) {
  const target = event.target.closest("[data-view]");
  if (!target) return;
  switchView(target.dataset.view);
}

function onMaterialSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const subject = (formData.get("subject") || "").toString().trim();
  const name = (formData.get("name") || "").toString().trim();
  const dueDate = (formData.get("dueDate") || "").toString();
  const note = (formData.get("note") || "").toString().trim();

  if (!subject || !name || !dueDate) {
    alert("필수 항목을 입력하세요.");
    return;
  }

  if (editingMaterialId) {
    updateItem(editingMaterialId, { subject, name, dueDate, note });
    clearMaterialEditMode();
  } else {
    addItem({ subject, name, dueDate, note });
    event.currentTarget.reset();
  }
  renderAll();
}

function onScheduleSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const type = (formData.get("type") || "").toString();
  const subject = (formData.get("subject") || "").toString().trim();
  const title = (formData.get("title") || "").toString().trim();
  const dateTime = (formData.get("dateTime") || "").toString();
  const note = (formData.get("note") || "").toString().trim();

  if (!type || !subject || !title || !dateTime) {
    alert("필수 항목을 입력하세요.");
    return;
  }

  if (editingScheduleId) {
    updateSchedule(editingScheduleId, { type, subject, title, dateTime, note });
    clearScheduleEditMode();
  } else {
    addSchedule({ type, subject, title, dateTime, note });
    event.currentTarget.reset();
  }
  renderAll();
}

async function onPracticeSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector("button[type='submit']");
  const formData = new FormData(form);
  const subject = (formData.get("subject") || "").toString().trim();
  const question = (formData.get("question") || "").toString().trim();
  const studentAnswer = (formData.get("studentAnswer") || "").toString().trim();
  const referenceAnswer = (formData.get("referenceAnswer") || "").toString().trim();

  if (!subject || !question || !studentAnswer || !referenceAnswer) {
    alert("모든 항목을 입력하세요.");
    return;
  }

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "AI 분석 중...";
  }

  try {
    const feedbackData = await generateAzureOpenAIFeedback({
      subject,
      question,
      studentAnswer,
      referenceAnswer
    });

    const practice = addPractice({
      subject,
      question,
      studentAnswer,
      referenceAnswer
    });

    addFeedback({
      practiceId: practice.id,
      strengths: feedbackData.strengths,
      gaps: feedbackData.gaps,
      improvements: feedbackData.improvements,
      rewrittenExample: feedbackData.rewrittenExample
    });

    form.reset();
    renderAll();
    switchView("feedback");
  } catch (error) {
    alert(`AI 연결 실패: ${error.message}`);
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "AI 피드백 받기";
    }
  }
}

function onMaterialListClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;
  const state = getState();
  const item = state.items.find((row) => row.id === id);
  if (!item) return;

  if (action === "toggle-item") {
    updateItem(id, { completed: !item.completed });
  }
  if (action === "edit-item") {
    setMaterialEditMode(item);
    switchView("materials");
    return;
  }
  if (action === "delete-item") {
    deleteItem(id);
    if (editingMaterialId === id) {
      clearMaterialEditMode();
    }
  }
  renderAll();
}

function onScheduleListClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;
  const state = getState();
  const schedule = state.schedules.find((row) => row.id === id);
  if (!schedule) return;

  if (action === "toggle-schedule") {
    updateSchedule(id, { checked: !schedule.checked });
  }
  if (action === "edit-schedule") {
    setScheduleEditMode(schedule);
    switchView("schedule");
    return;
  }
  if (action === "delete-schedule") {
    deleteSchedule(id);
    if (editingScheduleId === id) {
      clearScheduleEditMode();
    }
  }
  renderAll();
}

function onFeedbackListClick(event) {
  const button = event.target.closest("button[data-action='toggle-feedback']");
  if (!button) return;
  const feedback = getState().feedbacks.find((row) => row.id === button.dataset.id);
  if (!feedback) return;

  updateFeedback(feedback.id, { checked: !feedback.checked });
  renderAll();
}

function onChecklistChange(event) {
  const input = event.target.closest("input[data-action='check-row']");
  if (!input) return;

  const { type, id } = input.dataset;
  if (type === "item") {
    updateItem(id, { completed: input.checked });
  } else if (type === "schedule") {
    updateSchedule(id, { checked: input.checked });
  } else if (type === "feedback") {
    updateFeedback(id, { checked: input.checked });
  }
  renderAll();
}

function onGlobalClick(event) {
  const openButton = event.target.closest("[data-open-view]");
  if (openButton) {
    switchView(openButton.dataset.openView);
  }

  const chip = event.target.closest("[data-range]");
  if (chip) {
    scheduleRange = chip.dataset.range;
    renderSchedules();
  }
}

function initEvents() {
  refs.menuNav.addEventListener("click", onMenuClick);
  refs.materialForm.addEventListener("submit", onMaterialSubmit);
  refs.scheduleForm.addEventListener("submit", onScheduleSubmit);
  refs.practiceForm.addEventListener("submit", onPracticeSubmit);
  refs.profileNameForm.addEventListener("submit", onProfileNameSubmit);
  refs.materialList.addEventListener("click", onMaterialListClick);
  refs.scheduleList.addEventListener("click", onScheduleListClick);
  refs.feedbackList.addEventListener("click", onFeedbackListClick);
  refs.materialSubjectFilter.addEventListener("change", renderMaterials);
  refs.requestPermissionBtn.addEventListener("click", requestNotificationPermission);
  refs.materialCancelBtn.addEventListener("click", clearMaterialEditMode);
  refs.scheduleCancelBtn.addEventListener("click", clearScheduleEditMode);
  refs.resetDataBtn.addEventListener("click", () => {
    if (!window.confirm("모든 데이터를 초기화할까요?")) {
      return;
    }
    resetState();
    clearMaterialEditMode();
    clearScheduleEditMode();
    renderAll();
  });

  document.addEventListener("change", onChecklistChange);
  document.addEventListener("click", onGlobalClick);
}

function init() {
  initEvents();
  renderAll();
  switchView("dashboard");
  notifyUpcomingSchedules();
}

init();
