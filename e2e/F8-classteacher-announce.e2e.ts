import { test, expect, type APIRequestContext } from '@playwright/test';

const PASSWORD = 'CorrectHorseBattery1!';

function apiBase(baseURL: string) {
  return baseURL.replace(/\/$/, '');
}

async function apiReachable(request: APIRequestContext, baseURL: string): Promise<boolean> {
  try {
    const res = await request.get(`${apiBase(baseURL)}/v1/me`);
    return res.status() === 401 || res.status() === 200;
  } catch {
    return false;
  }
}

async function loginWeb(request: APIRequestContext, baseURL: string, identifier: string) {
  const res = await request.post(`${apiBase(baseURL)}/v1/auth/login`, {
    headers: { 'Content-Type': 'application/json', 'X-Client': 'web' },
    data: { identifier, password: PASSWORD },
  });
  expect(res.status()).toBe(200);
  const cookie = res.headers()['set-cookie'] ?? '';
  const match = cookie.match(/classsync_session=([^;]+)/);
  expect(match).toBeTruthy();
  return { Cookie: `classsync_session=${match![1]}` };
}

async function loginMobile(request: APIRequestContext, baseURL: string, identifier: string) {
  const res = await request.post(`${apiBase(baseURL)}/v1/auth/login`, {
    headers: { 'Content-Type': 'application/json', 'X-Client': 'mobile' },
    data: { identifier, password: PASSWORD },
  });
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { access_token?: string };
  expect(body.access_token).toBeTruthy();
  return { Authorization: `Bearer ${body.access_token!}` };
}

function jsonHeaders(auth: Record<string, string>) {
  return { ...auth, 'Content-Type': 'application/json' };
}

test.describe('F8 ClassTeacher announce — live API journey', () => {
  test.beforeEach(async ({ request, baseURL }, testInfo) => {
    if (!(await apiReachable(request, baseURL!))) {
      testInfo.skip(true, 'Start API: pnpm --filter @classsync/api dev');
    }
  });

  test('happy path: ClassTeacher publishes → LinkedContact sees feed', async ({
    request,
    baseURL,
  }) => {
    const base = apiBase(baseURL!);
    const tag = `E2E-F8-${Date.now()}`;
    const admin = await loginWeb(request, base, 'admin@classsync.school');

    const parentEmail = `parent.${tag}@classsync.school`.toLowerCase();
    const teacherEmail = `teacher.${tag}@classsync.school`.toLowerCase();

    const parentRes = await request.post(`${base}/v1/admin/roster/linked-contacts`, {
      headers: jsonHeaders(admin),
      data: {
        email: parentEmail,
        display_name: 'E2E Parent',
        password: PASSWORD,
      },
    });
    expect(parentRes.status()).toBe(201);
    const parent = (await parentRes.json()) as { id: string };

    const teacherRes = await request.post(`${base}/v1/admin/roster/teachers`, {
      headers: jsonHeaders(admin),
      data: {
        email: teacherEmail,
        display_name: 'E2E ClassTeacher',
        password: PASSWORD,
      },
    });
    expect(teacherRes.status()).toBe(201);
    const teacher = (await teacherRes.json()) as { id: string; email: string };

    const classRes = await request.post(`${base}/v1/admin/roster/classes`, {
      headers: jsonHeaders(admin),
      data: { name: `Class ${tag}`, grade: '5' },
    });
    expect(classRes.status()).toBe(201);
    const klass = (await classRes.json()) as { id: string };

    const divRes = await request.post(`${base}/v1/admin/roster/classes/${klass.id}/divisions`, {
      headers: jsonHeaders(admin),
      data: { name: 'A' },
    });
    expect(divRes.status()).toBe(201);
    const division = (await divRes.json()) as { id: string };

    const studentRes = await request.post(`${base}/v1/admin/roster/students`, {
      headers: jsonHeaders(admin),
      data: {
        name: `Student ${tag}`,
        admission_no: tag,
        class_id: klass.id,
        division_id: division.id,
        primary_guardian: { linked_contact_id: parent.id },
      },
    });
    expect(studentRes.status()).toBe(201);
    const student = (await studentRes.json()) as { id: string };

    const ctRes = await request.post(`${base}/v1/admin/roster/class-teachers`, {
      headers: jsonHeaders(admin),
      data: {
        teacher_id: teacher.id,
        class_id: klass.id,
        division_id: division.id,
      },
    });
    expect(ctRes.status()).toBe(201);

    const teacherAuth = await loginMobile(request, base, teacher.email);
    const teacherMode = await request.post(`${base}/v1/mode`, {
      headers: jsonHeaders(teacherAuth),
      data: { mode: 'Teacher' },
    });
    expect(teacherMode.status()).toBe(200);

    const title = `E2E ${tag}`;
    const publish = await request.post(`${base}/v1/teacher/announcements`, {
      headers: jsonHeaders(teacherAuth),
      data: { title, body: 'Journey test body.' },
    });
    expect(publish.status()).toBe(201);

    const parentAuth = await loginMobile(request, base, parentEmail);
    const parentMode = await request.post(`${base}/v1/mode`, {
      headers: jsonHeaders(parentAuth),
      data: { mode: 'LinkedContact' },
    });
    expect(parentMode.status()).toBe(200);

    const activeChild = await request.put(`${base}/v1/me/active-child`, {
      headers: jsonHeaders(parentAuth),
      data: { student_id: student.id },
    });
    expect(activeChild.status()).toBe(200);

    const feed = await request.get(`${base}/v1/linked-contact/announcements`, {
      headers: parentAuth,
    });
    expect(feed.status()).toBe(200);
    const feedBody = (await feed.json()) as { data: Array<{ title: string }> };
    expect(feedBody.data.some((a) => a.title === title)).toBe(true);
  });

  test('rejection: non–ClassTeacher cannot publish', async ({ request, baseURL }) => {
    const base = apiBase(baseURL!);
    const tag = `E2E-F8-403-${Date.now()}`;
    const admin = await loginWeb(request, base, 'admin@classsync.school');

    const teacherRes = await request.post(`${base}/v1/admin/roster/teachers`, {
      headers: jsonHeaders(admin),
      data: {
        email: `nct.${tag}@classsync.school`.toLowerCase(),
        display_name: 'Not CT',
        password: PASSWORD,
      },
    });
    expect(teacherRes.status()).toBe(201);
    const teacher = (await teacherRes.json()) as { email: string };

    const teacherAuth = await loginMobile(request, base, teacher.email);
    await request.post(`${base}/v1/mode`, {
      headers: jsonHeaders(teacherAuth),
      data: { mode: 'Teacher' },
    });

    const publish = await request.post(`${base}/v1/teacher/announcements`, {
      headers: jsonHeaders(teacherAuth),
      data: { title: 'Blocked', body: 'Should 403' },
    });
    expect(publish.status()).toBe(403);
  });
});
