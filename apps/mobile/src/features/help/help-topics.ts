import type { ParentStackParamList, ParentTabParamList, TeacherStackParamList, TeacherTabParamList } from '../../navigation/types';

/** `tab` and `page` name the page a topic is about, so help can open it. Texts: `help.<id>.q` and `.a`. */
export type HelpTopic<Tab extends string = string, Page extends string = string> = { id: string; tab?: Tab; page?: Page };

type NoParams<T> = { [K in keyof T]: undefined extends T[K] ? K : never }[keyof T] & string;
type ParentTopic = HelpTopic<keyof ParentTabParamList, NoParams<ParentStackParamList>>;
type TeacherTopic = HelpTopic<keyof TeacherTabParamList, NoParams<TeacherStackParamList>>;

/** Before signing in. */
export const GUEST_HELP: readonly HelpTopic[] = [
  { id: 'join' },
  { id: 'answer' },
  { id: 'codeFails' },
  { id: 'password' },
  { id: 'bothParents' },
  { id: 'language' },
];

export const PARENT_HELP: readonly ParentTopic[] = [
  { id: 'leave', tab: 'Leave' },
  { id: 'attendance', tab: 'Chat' },
  { id: 'pickup', page: 'Pickup' },
  { id: 'chat', tab: 'Chat' },
  { id: 'diary', tab: 'Diary' },
  { id: 'homework', tab: 'Homework' },
  { id: 'materials', page: 'StudyMaterial' },
  { id: 'marks', tab: 'Marks' },
  { id: 'meeting', tab: 'Meetings' },
  { id: 'calendar', tab: 'Calendar' },
  { id: 'bus', tab: 'Bus' },
  { id: 'alerts', page: 'Notifications' },
  { id: 'documents', tab: 'Documents' },
  { id: 'certificate', page: 'Certificates' },
  { id: 'children', tab: 'Home' },
  { id: 'bothParents' },
  { id: 'privacy', page: 'Privacy' },
  { id: 'language', tab: 'Settings' },
  { id: 'password' },
];

export const TEACHER_HELP: readonly TeacherTopic[] = [
  { id: 'tRegister', tab: 'Attendance' },
  { id: 'tCorrect', tab: 'Attendance' },
  { id: 'tLeave', tab: 'Leave' },
  { id: 'tDiary', tab: 'Diary' },
  { id: 'tHomework', tab: 'Homework' },
  { id: 'tMaterials', tab: 'Homework' },
  { id: 'tMarks', tab: 'Marks' },
  { id: 'tMarksSheet', tab: 'Marks' },
  { id: 'tHours', page: 'Notifications' },
  { id: 'tNews', tab: 'Announcements' },
  { id: 'tCover', tab: 'Covers' },
  { id: 'tOwnLeave', tab: 'OwnLeave' },
  { id: 'language', tab: 'Settings' },
  { id: 'tPassword' },
];
