import { NextRequest, NextResponse } from 'next/server';
import { AuthError, createManagedUser, DuplicateUsernameError, deleteInactiveManagedUsers, deleteManagedUser, extractUsername, getPmSmCacheFootprint, getUserIdsByUsernames, getUserRolesByIds, listManagedUsers, normalizeUsername, requireUser, resetUserPassword, updateManagedUser } from '@/lib/auth-service';
import { canGrantRole, canManageUserWithRole, USER_ROLES } from '@/lib/auth-types';
import type { UserInput, UserRole } from '@/lib/auth-types';
import { markCacheStale, withCacheStale } from '@/lib/daily-cache-service';
import { listDomains, listProjects } from '@/lib/master-data-service';
import { PASSWORD_REQUIREMENTS_GUIDE, validatePassword } from '@/lib/password-rules';

// Every cached Epic row carries its project's PM/SM usernames, and PM/SM assignment is saved here (a
// user's projects). A save that changes them — the user's project list, or the username of a user who
// is PM/SM (getPmSmCacheFootprint before vs. after) — rebuilds the derived caches in after(), past
// the response, like a project or Domain save does.
export const maxDuration = 300;
const USERNAME_PATTERN = /^[a-z0-9._-]{1,100}$/;

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null; }
function isIdList(value: unknown): value is number[] { return Array.isArray(value) && value.every((item) => Number.isInteger(item) && item > 0); }

/** Every key must be one of the granted projectIds (component narrowing only makes sense for a
 * project the user actually has), and every value a de-duplicated list of non-empty component names. */
function parseProjectComponents(value: unknown, projectIds: number[]): Record<string, string[]> | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;
  const projectIdStrings = new Set(projectIds.map(String));
  const result: Record<string, string[]> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!projectIdStrings.has(key)) return null;
    if (!Array.isArray(raw) || !raw.every((item) => typeof item === 'string' && item.trim().length > 0)) return null;
    const components = [...new Set(raw.map((item) => item.trim()))];
    if (components.length > 0) result[key] = components;
  }
  return result;
}

function parseUser(body: unknown, requirePassword: boolean): { error: string } | { value: UserInput } {
  if (!isRecord(body) || typeof body.email !== 'string' || typeof body.fullName !== 'string' || typeof body.role !== 'string' || typeof body.isActive !== 'boolean' || !isIdList(body.domainIds) || (body.isActive && body.domainIds.length === 0) || new Set(body.domainIds).size !== body.domainIds.length || !isIdList(body.projectIds) || new Set(body.projectIds).size !== body.projectIds.length) return { error: 'Dữ liệu người dùng không hợp lệ. User active phải thuộc ít nhất một Domain; Domain và Dự án không được trùng lặp.' };
  const rawEmail = body.email.trim().toLowerCase();
  const hasDomain = rawEmail.includes('@');
  const username = extractUsername(rawEmail);
  const email = normalizeUsername(rawEmail);
  if (!USERNAME_PATTERN.test(username) || (hasDomain && !/^[^\s@]+@mbbank\.com\.vn$/i.test(rawEmail)) || body.fullName.trim().length === 0 || body.fullName.trim().length > 255 || !USER_ROLES.includes(body.role as UserRole)) return { error: 'Username/Email MB Bank, họ tên hoặc role không hợp lệ.' };
  if (requirePassword && typeof body.password === 'string') {
    const passwordResult = validatePassword(body.password);
    if (!passwordResult.isValid) return { error: passwordResult.error ?? PASSWORD_REQUIREMENTS_GUIDE };
  } else if (requirePassword) {
    return { error: PASSWORD_REQUIREMENTS_GUIDE };
  }
  const projectIds = [...new Set(body.projectIds)];
  const projectComponents = parseProjectComponents(body.projectComponents, projectIds);
  if (projectComponents === null) return { error: 'Dữ liệu Components theo Dự án không hợp lệ.' };
  return { value: { email, fullName: body.fullName.trim(), role: body.role as UserRole, isActive: body.isActive, domainIds: body.domainIds, projectIds, projectComponents, ...(typeof body.password === 'string' ? { password: body.password } : {}) } };
}

async function hasActiveDomains(ids: number[]): Promise<boolean> {
  const activeDomainIds = new Set((await listDomains()).filter((domain) => domain.isActive).map((domain) => domain.id));
  return ids.every((id) => activeDomainIds.has(id));
}
async function hasProjects(ids: number[]): Promise<boolean> {
  const projectIds = new Set((await listProjects()).map((project) => project.id));
  return ids.every((id) => projectIds.has(id));
}
function errorResponse(error: unknown): NextResponse | null { if (error instanceof AuthError) return NextResponse.json({ error: error.code === 'FORBIDDEN' ? 'Bạn không có quyền quản lý user.' : 'Chưa đăng nhập.' }, { status: error.code === 'FORBIDDEN' ? 403 : 401 }); return null; }

/** Role-hierarchy guard on EXISTING users: every target id must currently hold a role the actor may
 * manage (canManageUserWithRole). Unknown ids pass — the caller's own 404 handles those. Returns a
 * 403 response to send back, or null when allowed. */
async function forbidUnmanageableTargets(actorRole: UserRole, ids: number[]): Promise<NextResponse | null> {
  const roles = await getUserRolesByIds(ids);
  const blocked = [...roles.values()].some((role) => !canManageUserWithRole(actorRole, role));
  return blocked ? NextResponse.json({ error: 'Bạn không có quyền thao tác trên user có role ngang hoặc cao hơn role của bạn.' }, { status: 403 }) : null;
}

export async function GET(request: NextRequest) { try { await requireUser(request, ['ADMIN', 'SUPERADMIN', 'SUPERVISOR']); return NextResponse.json(await listManagedUsers()); } catch (error) { return errorResponse(error) ?? NextResponse.json({ error: 'Không thể tải danh sách user.' }, { status: 500 }); } }
export async function POST(request: NextRequest) { try { const actor = await requireUser(request, ['ADMIN', 'SUPERADMIN']); const parsed = parseUser(await request.json(), true); if ('error' in parsed) return NextResponse.json(parsed, { status: 400 }); if (!canGrantRole(actor.role, parsed.value.role)) return NextResponse.json({ error: 'Bạn không có quyền gán role này.' }, { status: 403 }); if (!await hasActiveDomains(parsed.value.domainIds)) return NextResponse.json({ error: 'Một hoặc nhiều Domain không tồn tại hoặc đã ngừng hoạt động.' }, { status: 400 }); if (!await hasProjects(parsed.value.projectIds)) return NextResponse.json({ error: 'Một hoặc nhiều Dự án không tồn tại.' }, { status: 400 }); const created = await createManagedUser(parsed.value); const stale1 = (await getPmSmCacheFootprint([created.id])) ? await markCacheStale('users') : undefined; return withCacheStale(NextResponse.json(created, { status: 201 }), stale1); } catch (error) { if (error instanceof DuplicateUsernameError) return NextResponse.json({ error: error.message }, { status: 409 }); if (isRecord(error) && error.code === '23505') return NextResponse.json({ error: 'Username hoặc email đã tồn tại trong hệ thống.' }, { status: 409 }); return errorResponse(error) ?? NextResponse.json({ error: 'Không thể tạo user.' }, { status: 500 }); } }
export async function PUT(request: NextRequest) { try { const actor = await requireUser(request, ['ADMIN', 'SUPERADMIN']); const body: unknown = await request.json(); if (!isRecord(body) || !Number.isInteger(body.id) || (body.id as number) <= 0) return NextResponse.json({ error: 'ID user không hợp lệ.' }, { status: 400 }); const parsed = parseUser(body, false); if ('error' in parsed) return NextResponse.json(parsed, { status: 400 }); const forbiddenTarget = await forbidUnmanageableTargets(actor.role, [body.id as number]); if (forbiddenTarget) return forbiddenTarget; if (!canGrantRole(actor.role, parsed.value.role)) return NextResponse.json({ error: 'Bạn không có quyền gán role này.' }, { status: 403 }); if (!await hasActiveDomains(parsed.value.domainIds)) return NextResponse.json({ error: 'Một hoặc nhiều Domain không tồn tại hoặc đã ngừng hoạt động.' }, { status: 400 }); if (!await hasProjects(parsed.value.projectIds)) return NextResponse.json({ error: 'Một hoặc nhiều Dự án không tồn tại.' }, { status: 400 }); const pmSmBefore = await getPmSmCacheFootprint([body.id as number]); const user = await updateManagedUser(body.id as number, parsed.value); const stale2 = (user && pmSmBefore !== await getPmSmCacheFootprint([user.id])) ? await markCacheStale('users') : undefined; return withCacheStale(user ? NextResponse.json(user) : NextResponse.json({ error: 'Không tìm thấy user.' }, { status: 404 }), stale2); } catch (error) { if (error instanceof DuplicateUsernameError) return NextResponse.json({ error: error.message }, { status: 409 }); if (isRecord(error) && error.code === '23505') return NextResponse.json({ error: 'Username hoặc email đã tồn tại trong hệ thống.' }, { status: 409 }); return errorResponse(error) ?? NextResponse.json({ error: 'Không thể cập nhật user.' }, { status: 500 }); } }
export async function PATCH(request: NextRequest) { try { const actor = await requireUser(request, ['ADMIN', 'SUPERADMIN']); const body: unknown = await request.json(); if (!isRecord(body) || !Number.isInteger(body.id) || typeof body.password !== 'string' || !validatePassword(body.password).isValid) return NextResponse.json({ error: 'Mật khẩu mới không đạt quy tắc.' }, { status: 400 }); const forbiddenTarget = await forbidUnmanageableTargets(actor.role, [body.id as number]); if (forbiddenTarget) return forbiddenTarget; const updated = await resetUserPassword(body.id as number, body.password, actor.id); return updated ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Không tìm thấy user.' }, { status: 404 }); } catch (error) { return errorResponse(error) ?? NextResponse.json({ error: 'Không thể cấp lại mật khẩu.' }, { status: 500 }); } }
export async function DELETE(request: NextRequest) { try { const actor = await requireUser(request, ['ADMIN', 'SUPERADMIN']); const body: unknown = await request.json().catch(() => null); if (isRecord(body) && Array.isArray(body.usernames) && body.usernames.length > 0 && body.usernames.length <= 100 && body.usernames.every((u) => typeof u === 'string' && u.trim().length > 0)) { const ids = await getUserIdsByUsernames(body.usernames as string[]); if (ids.length === 0) return NextResponse.json({ success: true, deleted: 0 }); const forbiddenTargets = await forbidUnmanageableTargets(actor.role, ids); if (forbiddenTargets) return forbiddenTargets; const pmSmBefore = await getPmSmCacheFootprint(ids); const deleted = await deleteInactiveManagedUsers(ids); const stale3 = (pmSmBefore && pmSmBefore !== await getPmSmCacheFootprint(ids)) ? await markCacheStale('users') : undefined; return withCacheStale(NextResponse.json({ success: true, deleted }), stale3); } if (isRecord(body) && Array.isArray(body.ids) && body.ids.length > 0 && body.ids.length <= 100 && body.ids.every((id) => Number.isInteger(id) && id > 0)) { const forbiddenTargets = await forbidUnmanageableTargets(actor.role, body.ids as number[]); if (forbiddenTargets) return forbiddenTargets; const pmSmBefore = await getPmSmCacheFootprint(body.ids as number[]); const deleted = await deleteInactiveManagedUsers(body.ids as number[]); const stale4 = (pmSmBefore && pmSmBefore !== await getPmSmCacheFootprint(body.ids as number[])) ? await markCacheStale('users') : undefined; return withCacheStale(NextResponse.json({ success: true, deleted }), stale4); } const searchParams = new URL(request.url).searchParams; const usernameParam = searchParams.get('username'); let id = Number(searchParams.get('id')); if ((!Number.isInteger(id) || id <= 0) && usernameParam) { const resolved = await getUserIdsByUsernames([usernameParam]); id = resolved[0] ?? 0; } if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'Username hoặc ID user không hợp lệ.' }, { status: 400 }); const forbiddenTarget = await forbidUnmanageableTargets(actor.role, [id]); if (forbiddenTarget) return forbiddenTarget; const pmSmBefore = await getPmSmCacheFootprint([id]); const deleted = await deleteManagedUser(id); const stale5 = (deleted && pmSmBefore) ? await markCacheStale('users') : undefined; return withCacheStale(deleted ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Không tìm thấy user.' }, { status: 404 }), stale5); } catch (error) { return errorResponse(error) ?? NextResponse.json({ error: 'Không thể xóa user.' }, { status: 500 }); } }
