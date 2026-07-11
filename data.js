const STORAGE_KEY = "school-check-ai-state-v1";

const defaultState = {
  profileName: "Kim Seo-yeon",
  profileAvatar: "🧑‍🎓",
  items: [],
  schedules: [],
  practices: [],
  feedbacks: []
};

function cloneDefaultState() {
  return {
    profileName: "Kim Seo-yeon",
    profileAvatar: "🧑‍🎓",
    items: [],
    schedules: [],
    practices: [],
    feedbacks: []
  };
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return cloneDefaultState();
    }
    const parsed = JSON.parse(raw);
    return {
      ...cloneDefaultState(),
      ...parsed,
      items: Array.isArray(parsed.items) ? parsed.items : [],
      schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
      practices: Array.isArray(parsed.practices) ? parsed.practices : [],
      feedbacks: Array.isArray(parsed.feedbacks) ? parsed.feedbacks : []
    };
  } catch (error) {
    console.error("Failed to read state", error);
    return cloneDefaultState();
  }
}

function writeState(nextState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
}

let state = readState();

function commit() {
  writeState(state);
}

export function getState() {
  return state;
}

export function addItem(payload) {
  const item = {
    id: createId("item"),
    subject: payload.subject,
    name: payload.name,
    dueDate: payload.dueDate,
    note: payload.note || "",
    completed: false,
    createdAt: new Date().toISOString()
  };
  state.items = [item, ...state.items];
  commit();
  return item;
}

export function updateItem(itemId, partial) {
  state.items = state.items.map((item) =>
    item.id === itemId ? { ...item, ...partial } : item
  );
  commit();
}

export function deleteItem(itemId) {
  state.items = state.items.filter((item) => item.id !== itemId);
  commit();
}

export function addSchedule(payload) {
  const schedule = {
    id: createId("schedule"),
    type: payload.type,
    subject: payload.subject,
    title: payload.title,
    dateTime: payload.dateTime,
    note: payload.note || "",
    notified: false,
    checked: false
  };
  state.schedules = [schedule, ...state.schedules];
  commit();
  return schedule;
}

export function updateSchedule(scheduleId, partial) {
  state.schedules = state.schedules.map((schedule) =>
    schedule.id === scheduleId ? { ...schedule, ...partial } : schedule
  );
  commit();
}

export function deleteSchedule(scheduleId) {
  state.schedules = state.schedules.filter((schedule) => schedule.id !== scheduleId);
  commit();
}

export function addPractice(payload) {
  const practice = {
    id: createId("practice"),
    subject: payload.subject,
    question: payload.question,
    studentAnswer: payload.studentAnswer,
    referenceAnswer: payload.referenceAnswer,
    status: "reviewed",
    createdAt: new Date().toISOString()
  };
  state.practices = [practice, ...state.practices];
  commit();
  return practice;
}

export function addFeedback(payload) {
  const feedback = {
    id: createId("feedback"),
    practiceId: payload.practiceId,
    strengths: payload.strengths,
    gaps: payload.gaps,
    improvements: payload.improvements,
    rewrittenExample: payload.rewrittenExample,
    checked: false,
    createdAt: new Date().toISOString()
  };
  state.feedbacks = [feedback, ...state.feedbacks];
  commit();
  return feedback;
}

export function updateFeedback(feedbackId, partial) {
  state.feedbacks = state.feedbacks.map((feedback) =>
    feedback.id === feedbackId ? { ...feedback, ...partial } : feedback
  );
  commit();
}

export function resetState() {
  state = cloneDefaultState();
  commit();
}

export function updateProfileName(name) {
  state.profileName = name;
  commit();
}

export function updateProfileAvatar(avatar) {
  state.profileAvatar = avatar;
  commit();
}

export const labels = {
  scheduleType: {
    assignment: "수행평가",
    exam: "시험",
    material: "준비물 체크"
  }
};

if (!localStorage.getItem(STORAGE_KEY)) {
  writeState(defaultState);
}
