import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { ChatMessage, ChatThread } from '../api/chat';
import type { HealthProfile } from '../api/child-health';
import type { DiaryPlace } from '../api/diary';
import type { ChildDocument } from '../api/documents';
import type { ReportCard } from '../api/exams';
import type { ChildHomework, HomeworkClass, SavedHomework } from '../api/homework';
import type { LeaveApplication } from '../api/leave';
import type { TeacherMarksAssignmentSummary } from '../api/marks';
import type { MeetingSummary, TeacherBooking } from '../api/meetings';


export type AuthStackParamList = {
  Splash: undefined;
  Login: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token?: string } | undefined;
  Join: { code?: string } | undefined;
  JoinScan: undefined;
  Help: undefined;
};

export type ParentTabParamList = {
  Home: undefined;
  Chat: undefined;
  Inbox: undefined;
  Calendar: undefined;
  Services: undefined;
  Attendance: undefined;
  Timetable: undefined;
  Homework: undefined;
  Diary: undefined;
  Meetings: undefined;
  Marks: undefined;
  Leave: undefined;
  Health: undefined;
  Documents: undefined;
  Fees: undefined;
  Bus: undefined;
  Ai: undefined;
  Settings: undefined;
};

export type ParentStackParamList = {
  ChildSelect: undefined;
  PrivacyNotice: undefined;
  Privacy: undefined;
  Notifications: undefined;
  Help: undefined;
  MyData: undefined;
  DataRequests: undefined;
  DataRequestNew: undefined;
  Cases: undefined;
  ConcernNew: undefined;
  Certificates: undefined;
  CertificateNew: undefined;
  Tabs: NavigatorScreenParams<ParentTabParamList> | undefined;
  LeaveApply: { application?: LeaveApplication; prefill?: { start: string; end: string } } | undefined;
  LeaveCertificates: { application: LeaveApplication };
  SendDocument: { document: ChildDocument };
  HandInHomework: { homework: ChildHomework };
  StudyMaterial: undefined;
  Pickup: undefined;
  PickupPeople: undefined;
  AddPickupPerson: undefined;
  ReportCard: { card: ReportCard };
  EventReply: { eventId: string };
  HealthDetails: { profile: HealthProfile };
  MedicineForm: { today: string; lastStart: string; maxDays: number };
  PickupRequest: { today: string; lastDate: string };
  ChatThread: { thread: ChatThread };
  ReportMessage: { message: ChatMessage };
};

export type TeacherTabParamList = {
  Dashboard: undefined;
  Attendance: undefined;
  Chat: undefined;
  Calendar: undefined;
  Announcements: undefined;
  Timetable: undefined;
  Homework: undefined;
  Diary: undefined;
  Meetings: undefined;
  Marks: undefined;
  Leave: undefined;
  Health: undefined;
  Covers: undefined;
  OwnLeave: undefined;
  Settings: undefined;
};

export type TeacherStackParamList = {
  Tabs: NavigatorScreenParams<TeacherTabParamList> | undefined;
  AnnounceCompose: undefined;
  HomeworkList: { klass: HomeworkClass };
  HomeworkForm: { klass: HomeworkClass; homework?: SavedHomework };
  HomeworkCheck: { klass: HomeworkClass; homeworkId: string };
  HomeworkMissed: undefined;
  Materials: { klass: HomeworkClass };
  MaterialForm: { klass: HomeworkClass };
  AiHelp: { klass: HomeworkClass };
  DiaryClass: { place: DiaryPlace };
  MeetingSlots: { meeting: MeetingSummary };
  MeetingOutcome: { meeting: MeetingSummary; booking: TeacherBooking };
  MarksExamPick: { assignment: TeacherMarksAssignmentSummary };
  /** `definedExamId: null` = ad-hoc entry (F20). */
  MarksRoster: {
    assignment: TeacherMarksAssignmentSummary;
    definedExamId: string | null;
    definedExamLabel: string;
    /** Changes when a spreadsheet was saved, so the list is read again. */
    savedAt?: number;
  };
  MarksSheet: {
    assignment: TeacherMarksAssignmentSummary;
    definedExamId: string | null;
    definedExamLabel: string;
  };
  OtherGradesExamPick: undefined;
  OtherGrades: { examId: string };
  MarksOverview: undefined;
  CoverClass: { divisionId: string };
  CoverAttendance: { divisionId: string; date: string };
  EventReplies: { eventId: string; title: string };
  OwnLeaveForm: { today: string; maxDays: number };
  Notifications: undefined;
  Help: undefined;
  Cases: undefined;
  ChatThread: { thread: ChatThread };
  ReportMessage: { message: ChatMessage };
};

export type AuthScreenProps<T extends keyof AuthStackParamList> = NativeStackScreenProps<AuthStackParamList, T>;

export type ParentStackScreenProps<T extends keyof ParentStackParamList> = NativeStackScreenProps<
  ParentStackParamList,
  T
>;

export type ParentTabScreenProps<T extends keyof ParentTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<ParentTabParamList, T>,
  NativeStackScreenProps<ParentStackParamList>
>;

export type TeacherStackScreenProps<T extends keyof TeacherStackParamList> = NativeStackScreenProps<
  TeacherStackParamList,
  T
>;

export type TeacherTabScreenProps<T extends keyof TeacherTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TeacherTabParamList, T>,
  NativeStackScreenProps<TeacherStackParamList>
>;
