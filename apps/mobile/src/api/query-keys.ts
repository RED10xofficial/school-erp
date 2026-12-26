/**
 * Query keys. Parent data is scoped by the active child so switching children never
 * shows the previous child's cache; invalidating `parentKeys.child(id)` refreshes one child.
 */
export const parentKeys = {
  all: ['parent'] as const,
  child: (studentId: string) => [...parentKeys.all, studentId] as const,
  home: (studentId: string) => [...parentKeys.child(studentId), 'home'] as const,
  attendanceMonth: (studentId: string, month: string) =>
    [...parentKeys.child(studentId), 'attendance', month] as const,
  attendanceLow: (studentId: string) => [...parentKeys.child(studentId), 'attendance', 'low'] as const,
  pickups: (studentId: string) => [...parentKeys.child(studentId), 'pickups'] as const,
  pickupPeople: (studentId: string) => [...parentKeys.child(studentId), 'pickup-people'] as const,
  /** Not under the list, so that a photo is not loaded again with every change of it. */
  pickupPhoto: (studentId: string, id: string) => [...parentKeys.child(studentId), 'pickup-photo', id] as const,
  health: (studentId: string) => [...parentKeys.child(studentId), 'health'] as const,
  today: (studentId: string) => [...parentKeys.child(studentId), 'today'] as const,
  inbox: (studentId: string) => [...parentKeys.child(studentId), 'inbox'] as const,
  inboxList: (studentId: string, kind: string, q: string) => [...parentKeys.inbox(studentId), kind, q] as const,
  calendar: (studentId: string) => [...parentKeys.child(studentId), 'calendar'] as const,
  chat: (studentId: string) => [...parentKeys.child(studentId), 'chat'] as const,
  leave: (studentId: string) => [...parentKeys.child(studentId), 'leave'] as const,
  homework: (studentId: string) => [...parentKeys.child(studentId), 'homework'] as const,
  materials: (studentId: string) => [...parentKeys.child(studentId), 'materials'] as const,
  documents: (studentId: string) => [...parentKeys.child(studentId), 'documents'] as const,
  diary: (studentId: string) => [...parentKeys.child(studentId), 'diary'] as const,
  meetings: (studentId: string) => [...parentKeys.child(studentId), 'meetings'] as const,
  timetable: (studentId: string) => [...parentKeys.child(studentId), 'timetable'] as const,
  exams: (studentId: string) => [...parentKeys.child(studentId), 'exams'] as const,
  reportCards: (studentId: string) => [...parentKeys.child(studentId), 'report-cards'] as const,
  marks: (studentId: string) => [...parentKeys.child(studentId), 'marks'] as const,
  services: (studentId: string) => [...parentKeys.child(studentId), 'services'] as const,
  fees: (studentId: string) => [...parentKeys.child(studentId), 'fees'] as const,
  bus: (studentId: string) => [...parentKeys.child(studentId), 'bus'] as const,
  busLive: (studentId: string) => [...parentKeys.bus(studentId), 'live'] as const,
  ai: (studentId: string) => [...parentKeys.child(studentId), 'ai'] as const,
  myData: (studentId: string) => [...parentKeys.child(studentId), 'my-data'] as const,
  /** Not scoped to a child: a paused child cannot be selected, but can be asked about. */
  dataRequests: () => [...parentKeys.all, 'data-requests'] as const,
  /** Not scoped to a child either: also for children who have left. */
  certificates: () => [...parentKeys.all, 'certificates'] as const,
  /** F46 — concerns and reports, for every child. */
  cases: () => [...parentKeys.all, 'cases'] as const,
  /** Belongs to the parent, not to a child. */
  notifications: () => [...parentKeys.all, 'notifications'] as const,
  privacy: (studentId: string) => [...parentKeys.child(studentId), 'privacy'] as const,
};

/** Chat lists refresh more eagerly than the read-heavy default. */
export const CHAT_STALE_MS = 30_000;

export const teacherKeys = {
  all: ['teacher'] as const,
  dashboard: (divisionId?: string) => [...teacherKeys.all, 'dashboard', divisionId ?? 'default'] as const,
  chatThreads: () => [...teacherKeys.all, 'chat'] as const,
  ai: () => [...teacherKeys.all, 'ai'] as const,
  aiTopics: (assignmentId: string) => [...teacherKeys.all, 'ai', 'topics', assignmentId] as const,
  aiInsights: (assignmentId: string) => [...teacherKeys.all, 'ai', 'insights', assignmentId] as const,
  notifications: () => [...teacherKeys.all, 'notifications'] as const,
  cases: () => [...teacherKeys.all, 'cases'] as const,
  leave: (status: 'pending' | 'recent') => [...teacherKeys.all, 'leave', status] as const,
  attendanceLow: () => [...teacherKeys.all, 'attendance', 'low'] as const,
  pickups: () => [...teacherKeys.all, 'pickups'] as const,
  health: () => [...teacherKeys.all, 'health'] as const,
  ownLeave: () => [...teacherKeys.all, 'own-leave'] as const,
  covers: () => [...teacherKeys.all, 'covers'] as const,
  coverClass: (divisionId: string) => [...teacherKeys.covers(), divisionId] as const,
  meetings: () => [...teacherKeys.all, 'meetings'] as const,
  eventReplies: (eventId: string) => [...teacherKeys.all, 'event-replies', eventId] as const,
  meeting: (meetingId: string) => [...teacherKeys.meetings(), meetingId] as const,
  timetable: () => [...teacherKeys.all, 'timetable'] as const,
  exams: () => [...teacherKeys.all, 'exams'] as const,
  homeworkClasses: () => [...teacherKeys.all, 'homework'] as const,
  homework: (assignmentId: string) => [...teacherKeys.homeworkClasses(), assignmentId] as const,
  homeworkCheck: (assignmentId: string, id: string) => [...teacherKeys.homework(assignmentId), id] as const,
  materials: (assignmentId: string) => [...teacherKeys.all, 'materials', assignmentId] as const,
  diary: () => [...teacherKeys.all, 'diary'] as const,
  diaryPlace: (placeId: string) => [...teacherKeys.diary(), placeId] as const,
  otherGrades: (examId: string) => [...teacherKeys.all, 'other-grades', examId] as const,
  homeworkMissed: () => [...teacherKeys.homeworkClasses(), 'missed'] as const,
};
