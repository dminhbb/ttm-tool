import 'server-only';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolCallback } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { AnySchema, ZodRawShapeCompat } from '@modelcontextprotocol/sdk/server/zod-compat.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { getEpicBrowserRoot } from '@/lib/epic-browser-service';
import { ALERT_FILTER_VALUES, matchesAlertFilter, type AlertFilterValue } from '@/lib/epic-row-verdicts';
import { getEpicAlertRowsForDisplay } from '@/lib/epic-alert-rows-service';
import { MCP_TOOL_FEATURES, mcpToolViewDenied, type McpToolName } from '@/lib/feature-access';
import { isCancelledStatus } from '@/lib/issue-status-rules';
import { scoreEpicByKey } from '@/lib/scoring-run-service';
import { BADGE_BY_ID, FINDING_GROUPS, SCORING_AXES } from '@/lib/scoring/catalog';
import { getReportAccessScope, scopeReportFilterOptions } from '@/lib/report-access-scope';
import { listDomains, listHolidays, listProjectComponents, listProjects } from '@/lib/master-data-service';
import { recordMcpAccessEvent } from '@/lib/mcp-service';
import { getViewDeniedFeatureKeySet } from '@/lib/permission-matrix-service';
import { getReportLayerDates } from '@/lib/reports-service';
import { getProductDocSections, PRODUCT_DOC_URL_PATH, searchProductDocs } from '@/lib/product-doc-service';
import { getTtmDashboard2Summary } from '@/lib/ttm-dashboard-2-summary-service';
import { ALERT_LOGIC_SECTIONS, buildAlertLogicSummary } from '@/lib/alert-logic-summary';
import { listRuleGroupSummary } from '@/lib/rule-group-summary';
import { loadScoringContext, vnToday } from '@/lib/scoring-context-service';
import { calculateBaselineBatch, TTM_BASELINE_MAX_INPUTS } from '@/lib/ttm-baseline-mcp';
import { listTtmPolicies } from '@/lib/ttm-policy-service';
import { listNewsLetterFoldersForMcp, listNewsLetterForMcp } from '@/lib/news-letter/service';
import {
  clipText,
  foldForSearch,
  isNewsLetterHashtag,
  NEWS_LETTER_MCP_DEFAULT_LIMIT,
  NEWS_LETTER_MCP_EXCLUDED_FOLDER,
  NEWS_LETTER_MCP_HASHTAG,
  NEWS_LETTER_MCP_HASHTAG_REFUSAL,
  NEWS_LETTER_MCP_MAX_LIMIT,
  NEWS_LETTER_MCP_SEARCH_WINDOW,
  NEWS_LETTER_MCP_TEXT_MAX,
  newsLetterHtmlToText,
  newsLetterSearchScore,
  searchSnippet,
} from '@/lib/news-letter/mcp-rules';
import { NEWS_LETTER_ROUTE } from '@/lib/news-letter/types';
import type { AuthUser, UserRole } from '@/lib/auth-types';

const REPORT_VIEW_ROLES: readonly UserRole[] = ['ADMIN', 'SUPERADMIN', 'SUPERVISOR'];
const TTM_POLICY_ROLES: readonly UserRole[] = ['SUPERADMIN', 'SUPERVISOR'];
/** Tools open to some roles only, whatever Ma trận phân quyền says. Checked BEFORE the matrix (which
 * only narrows access), so a role the tool never serves isn't told to go ask for "Xem". */
const MCP_TOOL_ROLES: Partial<Record<McpToolName, { message: string; roles: readonly UserRole[] }>> = {
  get_ttm_policies: { roles: TTM_POLICY_ROLES, message: 'Chỉ SUPERVISOR/SUPERADMIN được xem chính sách Time to Market.' },
  list_domains: { roles: REPORT_VIEW_ROLES, message: 'Chỉ ADMIN/SUPERVISOR/SUPERADMIN được xem danh sách domain.' },
  list_holidays: { roles: REPORT_VIEW_ROLES, message: 'Chỉ ADMIN/SUPERVISOR/SUPERADMIN được xem danh sách ngày nghỉ.' },
  list_projects: { roles: REPORT_VIEW_ROLES, message: 'Chỉ ADMIN/SUPERVISOR/SUPERADMIN được xem danh sách dự án.' },
};
const MAX_ALERT_ROWS = 200;
const DEFAULT_ALERT_ROWS = 50;
/** "Nhận xét" filter values of Quản trị Epic (epic-row-verdicts.ts) — list_epic_alerts' `nhanXet`. */
const NHAN_XET_VALUES = [...ALERT_FILTER_VALUES].filter(Boolean) as [Exclude<AlertFilterValue, ''>, ...Exclude<AlertFilterValue, ''>[]];

function forbidden(message: string): CallToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}

function json(data: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

/** Compact projection of EpicAlertRowPhased — the full row also carries per-phase baseline cells
 * (stages.*) which are UI-rendering detail an AI chatbot answer has no use for and would just
 * bloat the tool response; ask get_epic_detail for the full picture on one specific Epic. */
function summarizeAlertRow(row: Awaited<ReturnType<typeof getEpicAlertRowsForDisplay>>['rows'][number]) {
  return {
    alertLevel: row.alertLevel,
    currentStatus: row.currentStatus,
    domainName: row.domainName,
    dueDate: row.dueDate,
    epicKey: row.epicKey,
    epicName: row.epicName,
    epicType: row.epicType,
    hasDataAnomaly: row.hasDataAnomaly,
    ownerName: row.ownerName,
    projectKey: row.projectKey,
    projectName: row.projectName,
    r4gDate: row.r4gDate,
    remainingWorkingDays: row.remainingWorkingDays,
    ttmE2eAlertLevel: row.ttmE2eAlertLevel,
    // Rule Group (Rule Management) that judged the Epic; absent for an "Epic ngoại lệ".
    ...(row.ruleGroupName ? { ruleGroup: row.ruleGroupName } : {}),
    // Present when the display engine is the Epic Scoring Service: active badge codes (see
    // get_epic_detail's `danhGia` for labels/messages).
    ...(row.scoringBadges ? { badges: row.scoringBadges } : {}),
  };
}

/** Epic Scoring Service verdicts for one Epic, labelled from the badge catalog (active findings only). */
async function describeScorecard(epicKey: string) {
  const card = await scoreEpicByKey(epicKey);
  if (!card) return null;
  return {
    asOf: card.asOf,
    // Rule Group (Rule Management) whose rules judged the Epic; null = "Epic ngoại lệ" (not judged).
    nhomRule: card.ruleGroup ? { ten: card.ruleGroup.name, macDinh: card.ruleGroup.isDefault } : null,
    findings: card.findings.filter((item) => !item.suppressedBy).map((item) => {
      const badge = BADGE_BY_ID.get(item.badge);
      return {
        badge: item.badge,
        label: badge?.label ?? item.badge,
        group: FINDING_GROUPS.find((group) => group.id === badge?.group)?.label ?? badge?.group,
        axis: SCORING_AXES.find((axis) => axis.id === badge?.axis)?.label ?? badge?.axis,
        ...(item.subject ? { phase: item.subject } : {}),
        message: item.message,
      };
    }),
  };
}

/**
 * Builds a fresh McpServer bound to one already-authenticated user (resolved from their Personal
 * Access Token by the /api/mcp route) — created per HTTP request since Vercel functions are
 * stateless and different requests can belong to different users. Every tool wraps an existing,
 * already-battle-tested service function instead of querying the DB directly, so an MCP caller
 * always sees exactly what that user would see in the app's own screens (same RBAC).
 *
 * Ma trận phân quyền (2026-10-08): every tool is tied to the screen(s) showing the same data
 * (MCP_TOOL_FEATURES, feature-access.ts). A role whose "Xem" is unticked on all of them gets a
 * refusal instead of the data — same rule as the page and its API in src/proxy.ts, so the matrix
 * can't be bypassed through a chatbot. Tools are registered through `registerTool` below, which
 * puts the tool's role check (MCP_TOOL_ROLES) and then that matrix check in front of every handler;
 * it only takes a McpToolName, so a tool missing from MCP_TOOL_FEATURES doesn't compile.
 */
export function buildMcpServer(user: AuthUser, tokenId: number): McpServer {
  const server = new McpServer(
    { name: 'ttm-tool', version: '1.5.0' },
    {
      instructions:
        'ttm-tool (TTM Monitor) — công cụ cảnh báo rủi ro chậm Time to Market cho Epic Jira. '
        + 'Số liệu tổng hợp: get_ttm_dashboard (màn TTM Dashboard 2 — phễu L01…L05bb, chỉ số TTM-CNTT (QLDA)/(QA), TTM-E2E). '
        + 'Danh sách / chi tiết Epic (dữ liệu màn Quản trị Epic): list_epic_alerts (lọc theo nhanXet để lấy Epic sau mỗi con số), get_epic_detail. '
        + 'Ý nghĩa / công thức từng badge, rule object, nhóm rule đang áp dụng (popup Logic cảnh báo): get_alert_logic. '
        + 'Baseline các khâu (DESIGN/DEV/TEST/Pentest & Change), ngày R4G và Golive dự kiến của một Epic giả định (từ Loại yêu cầu, Requirement level, Start date — công cụ TTM Calculator): calculate_ttm_baseline. '
        + 'Rule, cách tính, ý nghĩa badge/cảnh báo, hướng dẫn dùng màn hình: search_product_docs rồi get_product_doc_section — '
        + 'trả lời dựa trên Tài liệu sản phẩm và nêu số mục tham chiếu, không tự suy đoán rule. '
        + `Bản tin (bài viết nội bộ): search_news_letters rồi get_news_letter_article — CHỈ gọi khi tin nhắn của người dùng có hashtag ${NEWS_LETTER_MCP_HASHTAG}; `
        + `không có hashtag thì không gọi, và nhắc người dùng thêm ${NEWS_LETTER_MCP_HASHTAG} nếu họ muốn tra cứu Bản tin. `
        + 'Mỗi công cụ gắn với một màn hình của ứng dụng: nếu vai trò của người dùng bị bỏ quyền Xem màn hình đó trong Ma trận phân quyền, '
        + 'công cụ trả về thông báo từ chối — hãy báo lại cho người dùng, không thử cách khác để lấy cùng dữ liệu.',
    },
  );
  const touch = () => recordMcpAccessEvent(user.id, tokenId);

  // Read once per request, on the first tool call. If the matrix can't be read, access is left to
  // the tools' own role checks (same fail-open choice as the proxy) rather than breaking MCP.
  let viewDenied: Promise<ReadonlySet<string> | null> | null = null;
  const loadViewDenied = () => (viewDenied ??= getViewDeniedFeatureKeySet(user.role).catch((error: unknown) => {
    console.error('Permission matrix lookup failed in MCP — falling back to role checks only:', error);
    return null;
  }));
  // Same generic shape as server.registerTool, so each handler is still checked against its inputSchema.
  const registerTool = <InputArgs extends undefined | ZodRawShapeCompat | AnySchema = undefined>(
    name: McpToolName,
    config: { description?: string; inputSchema?: InputArgs; title?: string },
    handler: ToolCallback<InputArgs>,
  ) => {
    const guarded = async (...args: unknown[]): Promise<CallToolResult> => {
      const roleGate = MCP_TOOL_ROLES[name];
      if (roleGate && !roleGate.roles.includes(user.role)) return forbidden(roleGate.message);
      const denied = await loadViewDenied();
      if (denied && mcpToolViewDenied(name, denied)) {
        return forbidden(`Vai trò ${user.role} không có quyền Xem chức năng "${MCP_TOOL_FEATURES[name].screen}" trong Ma trận phân quyền, nên công cụ ${name} không trả dữ liệu. Liên hệ SUPERADMIN nếu cần được cấp quyền.`);
      }
      // ToolCallback<InputArgs> is a conditional type TypeScript can't call while InputArgs is open.
      return (handler as (...handlerArgs: unknown[]) => CallToolResult | Promise<CallToolResult>)(...args);
    };
    return server.registerTool(name, config, guarded as ToolCallback<InputArgs>);
  };

  registerTool(
    'list_epic_alerts',
    {
      title: 'Danh sách Epic đang được theo dõi cảnh báo TTM',
      description:
        'Trả về danh sách Epic cùng mức cảnh báo TTM (NONE/EARLY/LATE/FAIL), trạng thái hiện tại, dự án, domain, người phụ trách. '
        + 'Dữ liệu của màn hình "Quản trị Epic", lọc theo đúng quyền hạn (RBAC) của người dùng đang gọi. Dùng để trả lời các câu hỏi như "epic nào đang trễ", '
        + '"epic ABC-123 đang ở trạng thái gì", "dự án X có bao nhiêu cảnh báo mức cao", và để lấy danh sách Epic sau một con số của get_ttm_dashboard (tham số nhanXet).',
      inputSchema: {
        projectKey: z.string().trim().max(50).optional().describe('Lọc theo mã dự án Jira (project key), ví dụ "TTM".'),
        alertLevel: z.enum(['NONE', 'EARLY', 'LATE', 'FAIL']).optional().describe('Lọc theo mức cảnh báo.'),
        nhanXet: z.enum(NHAN_XET_VALUES).optional().describe(
          'Bộ lọc "Nhận xét" của màn Quản trị Epic. Tiêu chí phễu TTM Dashboard 2: IN_SCOPE_CNTT = L01 (cần includeCancelled = true để tính cả Epic Cancelled), TTM_COUNTED_IN_SCOPE = L02 (L01 − Cancelled − Epic ngoại lệ), TTM_BLACK_LISTED = Epic ngoại lệ loại Black listed, TTM_PROJECT_NON_TTM = Epic ngoại lệ loại dự án Time to Market = N (Epic ngoại lệ không được Scoring Service xét nên không khớp bộ lọc đánh giá nào khác), TTM_NO_CNTT_RULE = Epic thuộc nhóm rule không có rule TTM-CNTT (cũng bị loại ở L02; vẫn được xét TTM-E2E, Sai lệch dữ liệu…), DATA_ANOMALY_IN_SCOPE = Sai lệch dữ liệu (L02 − L03), '
          + 'TTM_ELIGIBLE_IN_SCOPE = L04a, MISSING_R4G_IN_SCOPE = L04b, TTM_PASS_IN_SCOPE = L05aa, TTM_LATE_IN_SCOPE = L05ab, TTM_NOT_SCORED_IN_SCOPE = L05ac, '
          + 'OVERDUE_MISSING_R4G_IN_SCOPE = L05ba, WITHIN_TARGET_MISSING_R4G = L05bb, OUT_OF_SCOPE_CNTT = ngoài "Phạm vi dữ liệu cho TTM". '
          + 'Khác: ACHIEVED_E2E / FAIL_E2E, LATE (Chậm tiến độ), DATA_ANOMALY, PENDING_TOO_LONG, WAITING_GOLIVE (+ _MISSING_R4G / _WITHIN_GRACE / _OVERDUE), JUSTIFY_GOLIVE, STATUS_MISMATCH, MISSING_CHANGE_ID (Thiếu Change ID).',
        ),
        includeCancelled: z.boolean().optional().describe('Chỉ có tác dụng khi dùng nhanXet: true = tính cả Epic Cancelled (mặc định loại, giống màn Quản trị Epic).'),
        search: z.string().trim().max(100).optional().describe('Tìm theo mã hoặc tên Epic (không phân biệt hoa/thường).'),
        ruleGroup: z.string().trim().max(100).optional().describe('Lọc theo tên nhóm rule (Rule Management) đã chấm Epic, không phân biệt hoa/thường, ví dụ "Default".'),
        limit: z.number().int().min(1).max(MAX_ALERT_ROWS).optional().describe(`Số dòng tối đa trả về (mặc định ${DEFAULT_ALERT_ROWS}, tối đa ${MAX_ALERT_ROWS}).`),
      },
    },
    async ({ projectKey, alertLevel, nhanXet, includeCancelled, search, ruleGroup, limit }) => {
      const { rows, lastAggregatedAt, viewerName } = await getEpicAlertRowsForDisplay(user.id, user.role);
      const searchLower = search?.toLowerCase();
      const filtered = rows.filter((row) =>
        (!projectKey || row.projectKey.toLowerCase() === projectKey.toLowerCase())
        && (!alertLevel || row.alertLevel === alertLevel)
        && (!nhanXet || (matchesAlertFilter(row, nhanXet) && (includeCancelled || !isCancelledStatus(row.currentStatus || ''))))
        && (!searchLower || row.epicKey.toLowerCase().includes(searchLower) || row.epicName.toLowerCase().includes(searchLower))
        && (!ruleGroup || (row.ruleGroupName ?? '').toLowerCase() === ruleGroup.toLowerCase()),
      );
      await touch();
      return json({
        viewerName,
        lastAggregatedAt,
        totalMatched: filtered.length,
        returned: Math.min(filtered.length, limit ?? DEFAULT_ALERT_ROWS),
        epics: filtered.slice(0, limit ?? DEFAULT_ALERT_ROWS).map(summarizeAlertRow),
      });
    },
  );

  registerTool(
    'calculate_ttm_baseline',
    {
      title: 'Tính baseline các khâu của Epic (TTM Calculator)',
      description:
        'Tính baseline của Epic giả định bằng đúng công cụ TTM Calculator (theo nhóm rule, bộ ngân sách và ngày nghỉ đang cấu hình): '
        + 'thời gian TTM-CNTT (ngày làm việc), ngày bắt đầu/kết thúc của các pha DESIGN, DEV, TEST, Pentest & Change, ngày R4G và Golive dự kiến. '
        + `Mỗi bộ đầu vào gồm Loại yêu cầu (Tính năng mới, Cải tiến, Sản phẩm, Hệ thống mới, Quy trình, Dịch vụ, Giải pháp nền tảng; nhận cả viết tắt như TNM, CT), Requirement level (1-4) và Start date (YYYY-MM-DD hoặc dd/mm/yyyy); gửi được tối đa ${TTM_BASELINE_MAX_INPUTS} bộ mỗi lần. `
        + 'Trả JSON {ketQua: [...]} cho các bộ hợp lệ (kèm khongTinhDuoc khi có bộ bị bỏ); nếu không bộ nào tính được thì trả chuỗi "Không có kết quả tính toán. {lỗi}". '
        + 'Pha Pentest & Change kéo dài đến ngày làm việc trước R4G, giống màn TTM Calculator.',
      inputSchema: {
        inputs: z.array(z.object({
          requestType: z.string().nullish().describe('Loại yêu cầu, ví dụ "Cải tiến", "Tính năng mới" hoặc viết tắt "CT", "TNM".'),
          requirementLevel: z.union([z.string(), z.number()]).nullish().describe('Requirement level: 1, 2, 3 hoặc 4.'),
          startDate: z.string().nullish().describe('Start date của Epic, dạng YYYY-MM-DD hoặc dd/mm/yyyy.'),
        })).optional().describe(`Các bộ thông tin cần tính (tối đa ${TTM_BASELINE_MAX_INPUTS}).`),
      },
    },
    async ({ inputs }) => {
      // The live configuration (Rule Groups, Bộ ngân sách, ngày nghỉ) is loaded once for the whole batch.
      const text = calculateBaselineBatch(inputs, await loadScoringContext(vnToday()));
      await touch();
      return { content: [{ type: 'text', text }] };
    },
  );

  registerTool(
    'get_epic_detail',
    {
      title: 'Chi tiết một Epic',
      description: 'Tra cứu chi tiết một Epic theo mã (epicKey) — trạng thái Jira, người phụ trách, ngày due/start/R4G, dự án, và `danhGia`: '
        + 'danh sách đánh giá của Scoring Service (badge, nhóm Cảnh báo/Đạt/Fail/Khuyến nghị/Ghi nhận, trục, nội dung) và `nhomRule`: nhóm rule (Rule Management) đã chấm Epic.',
      inputSchema: {
        epicKey: z.string().trim().min(1).max(50).describe('Mã Epic trên Jira, ví dụ "TTM-1234".'),
      },
    },
    async ({ epicKey }) => {
      const issue = await getEpicBrowserRoot(epicKey);
      await touch();
      if (!issue) return forbidden(`Không tìm thấy Epic "${epicKey}".`);
      const danhGia = await describeScorecard(epicKey).catch(() => null);
      return json({ ...issue, danhGia });
    },
  );

  registerTool(
    'get_dashboard_summary',
    {
      title: 'Tổng quan Dashboard TTM (tên cũ của get_ttm_dashboard)',
      description:
        'TÊN CŨ, giữ lại để chatbot đang dùng không bị lỗi: màn hình Dashboard cũ đã được gỡ nên tool này trả về đúng số liệu của get_ttm_dashboard (màn TTM Dashboard 2). '
        + 'Hãy dùng get_ttm_dashboard cho câu hỏi mới. Có thể chọn các dự án cụ thể; nếu bỏ trống, trả về theo phạm vi mặc định của người dùng.',
      inputSchema: {
        projectKeys: z.array(z.string().trim().min(1).max(50)).max(50).optional().describe('Danh sách mã dự án muốn xem (project key).'),
      },
    },
    async ({ projectKeys }) => {
      const summary = await getTtmDashboard2Summary(user.id, user.role, { projectKeys });
      await touch();
      return json(summary);
    },
  );

  registerTool(
    'get_ttm_dashboard',
    {
      title: 'Số liệu màn hình TTM Dashboard 2',
      description:
        'Trả về số liệu của màn hình "TTM Dashboard 2" (/ttm-dashboard-2 — màn hình mặc định sau khi đăng nhập) theo đúng quyền dữ liệu (RBAC) của người dùng đang gọi: '
        + 'phễu Epic theo tiêu chí L01…L05bb (Tổng epic, loại Cancelled, loại Sai lệch dữ liệu, Epic hoàn thành / chưa hoàn thành, Đạt / Không đạt / Chưa kết luận / Trong hạn), '
        + 'chỉ số TTM-CNTT (QLDA), TTM-CNTT (QA), TTM-E2E (Tỷ lệ % Pass = Đạt / (Đạt + Fail)) của tập đang xem và của toàn công ty, '
        + 'các widget Fail TTM-CNTT, Thiếu lý do (tổng, Khâu fail, Chịu TN chính, tỷ lệ trên Epic Fail TTM-CNTT, kèm số theo từng dòng của bảng breakdown), Chậm tiến độ, Sai lệch dữ liệu, Chờ golive (thiếu R4G / trong hạn / quá hạn), Giải trình Golive, '
        + 'và bảng phân tích theo chiều (dự án / domain / PM-SM / phân loại Epic / đơn vị yêu cầu / nhóm rule). Khi có nhiều nhóm rule (Rule Management), chỉ số là tổng hợp kết quả của các nhóm — dùng dimension ruleGroup để xem từng nhóm. '
        + 'Dùng cho câu hỏi kiểu "TTM-CNTT (QLDA) domain X bao nhiêu", "có bao nhiêu epic fail TTM", "dự án nào nhiều Epic sai lệch dữ liệu nhất". '
        + 'Tool chỉ trả số tổng hợp — danh sách Epic sau mỗi con số lấy bằng list_epic_alerts (tham số nhanXet); rule/cách tính: search_product_docs.',
      inputSchema: {
        projectKeys: z.array(z.string().trim().min(1).max(50)).max(50).optional().describe('Lọc theo danh sách mã dự án (project key).'),
        domain: z.string().trim().max(200).optional().describe('Lọc theo tên domain (không phân biệt hoa/thường).'),
        pmSms: z.array(z.string().trim().min(1).max(200)).max(20).optional().describe('Lọc theo tên PM/SM phụ trách (Epic của bất kỳ người nào trong danh sách).'),
        requestingUnits: z.array(z.string().trim().min(1).max(200)).max(20).optional().describe('Lọc theo Đơn vị yêu cầu.'),
        ruleGroups: z.array(z.string().trim().min(1).max(100)).max(20).optional().describe('Lọc theo tên nhóm rule (Rule Management) đã chấm Epic.'),
        dimension: z.enum(['project', 'domain', 'pmsm', 'epicType', 'requestingUnit', 'ruleGroup']).optional().describe('Chiều phân tích cho bảng breakdown (mặc định project). ruleGroup = theo nhóm rule.'),
      },
    },
    async (filters) => {
      const summary = await getTtmDashboard2Summary(user.id, user.role, filters);
      await touch();
      return json(summary);
    },
  );

  registerTool(
    'get_alert_logic',
    {
      title: 'Logic cảnh báo Epic (popup Logic cảnh báo)',
      description:
        'Trả về nội dung popup "Logic cảnh báo Epic — Scoring Service" dưới dạng dữ liệu, đọc từ cùng catalog với Scoring Service: nguyên tắc, ký hiệu công thức (T0/T1/Target…), '
        + 'Finding Group và Axis, từng badge (ý nghĩa + công thức + mặc định bật/tắt), thứ tự che badge, điều kiện các chỉ số TTM-CNTT (QLDA)/(QA)/TTM-E2E, '
        + 'các Rule object (rule luôn chạy / chọn theo nhóm / slot / badge phát ra) và các nhóm rule đang áp dụng (điều kiện, rule Bật/Tắt). '
        + 'Dùng cho câu hỏi kiểu "badge X nghĩa là gì, công thức nào", "rule R11 là gì", "nhóm rule nào đang bật rule 30 ngày". '
        + 'Lịch sử thay đổi logic theo ngày không nằm trong tool này — dùng search_product_docs. Dùng sections / badgeIds để lấy phần cần thiết, tránh trả cả popup.',
      inputSchema: {
        sections: z.array(z.enum(ALERT_LOGIC_SECTIONS)).max(ALERT_LOGIC_SECTIONS.length).optional()
          .describe('Phần cần lấy: nguyenTac, kyHieu, findingGroups (kèm axes), badges, suppressions, chiSo, ruleObjects, nhomRule. Bỏ trống = tất cả.'),
        badgeIds: z.array(z.string().trim().min(1).max(80)).max(50).optional()
          .describe('Chỉ trả các badge có id này (vd ANOMALY_R11_EXCEPT_PLAN_INVALID, CNTT_FAIL); bỏ trống = mọi badge. Chỉ áp dụng cho phần badges.'),
      },
    },
    async ({ sections, badgeIds }) => {
      const ruleGroups = !sections?.length || sections.includes('nhomRule') ? await listRuleGroupSummary() : [];
      await touch();
      return json(buildAlertLogicSummary({ badgeIds, ruleGroups, sections }));
    },
  );

  registerTool(
    'search_product_docs',
    {
      title: 'Tra cứu Tài liệu sản phẩm TTM Tool',
      description:
        'Tìm kiếm trong "Tài liệu sản phẩm" của ứng dụng ttm-tool (TTM Monitor) — nguồn chính thức mô tả workflow, chức năng từng màn hình, '
        + 'phân quyền, import dữ liệu và ĐẶC BIỆT là các rule logic cảnh báo & tính toán: TTM-CNTT (QLDA)/TTM-E2E, cảnh báo sớm/muộn/Fail, baseline từng pha, '
        + 'Sai Status, trục Release (Chờ golive/Giải trình Golive), sai lệch dữ liệu, chỉ số TTM-CNTT (QLDA)/TTM-CNTT (QA), Phạm vi dữ liệu cho TTM, Epic Type... '
        + 'Trả về các mục liên quan nhất kèm nội dung. Luôn dùng tool này trước khi trả lời câu hỏi "tại sao/cách tính/rule" về ứng dụng, '
        + 'và trích dẫn số mục (id) khi trả lời. Tìm kiếm không phân biệt dấu tiếng Việt.',
      inputSchema: {
        query: z.string().trim().min(2).max(300).describe('Câu hỏi hoặc từ khoá, ví dụ "cách tính cảnh báo muộn", "TTM-CNTT (QA)", "Giải trình Golive".'),
        limit: z.number().int().min(1).max(10).optional().describe('Số mục trả về (mặc định 4).'),
      },
    },
    async ({ query, limit }) => {
      const hits = await searchProductDocs(query, limit ?? 4);
      await touch();
      if (hits.length === 0) {
        return json({ query, hits: [], hint: 'Không tìm thấy mục phù hợp — thử từ khoá khác, hoặc gọi get_product_doc_section (không truyền id) để xem mục lục.' });
      }
      return json({ query, source: `Tài liệu sản phẩm (${PRODUCT_DOC_URL_PATH})`, hits });
    },
  );

  registerTool(
    'get_product_doc_section',
    {
      title: 'Đọc một mục trong Tài liệu sản phẩm',
      description:
        'Đọc đầy đủ nội dung một mục của "Tài liệu sản phẩm" ttm-tool theo id (số mục, ví dụ "8.3", "8.7", "11.5"). '
        + 'Không truyền id để lấy mục lục (danh sách id + tiêu đề) của toàn bộ tài liệu.',
      inputSchema: {
        id: z.string().trim().max(20).optional().describe('Số mục, ví dụ "8.6". Bỏ trống để lấy mục lục.'),
      },
    },
    async ({ id }) => {
      const sections = await getProductDocSections();
      await touch();
      if (!id) {
        return json({ source: `Tài liệu sản phẩm (${PRODUCT_DOC_URL_PATH})`, toc: sections.map(({ id: sectionId, level, title }) => ({ id: sectionId, level, title })) });
      }
      const normalizedId = id.replace(/\.$/, '');
      const section = sections.find((item) => item.id === normalizedId);
      if (!section) return forbidden(`Không có mục "${id}" trong Tài liệu sản phẩm. Gọi get_product_doc_section không truyền id để xem mục lục.`);
      // A chapter heading (h2) also returns its sub-sections, so "8" gives the whole chapter.
      const children = section.level === 2 ? sections.filter((item) => item.level === 3 && item.id.startsWith(`${section.id}.`)) : [];
      return json({ source: `Tài liệu sản phẩm (${PRODUCT_DOC_URL_PATH})`, section, subSections: children });
    },
  );

  registerTool(
    'list_projects',
    {
      title: 'Danh sách dự án',
      description: 'Trả về danh sách dự án đang quản lý trong ttm-tool (mã dự án, tên, domain, trạng thái TTM). Chỉ dành cho ADMIN/SUPERVISOR/SUPERADMIN.',
      inputSchema: {},
    },
    async () => {
      const projects = await listProjects();
      await touch();
      return json(projects);
    },
  );

  registerTool(
    'list_domains',
    {
      title: 'Danh sách domain nghiệp vụ',
      description: 'Trả về danh sách domain (nhóm dự án theo nghiệp vụ). Chỉ dành cho ADMIN/SUPERVISOR/SUPERADMIN.',
      inputSchema: {},
    },
    async () => {
      const domains = await listDomains();
      await touch();
      return json(domains);
    },
  );

  registerTool(
    'list_holidays',
    {
      title: 'Danh sách ngày nghỉ lễ',
      description: 'Trả về danh sách ngày nghỉ lễ đã cấu hình (dùng để tính ngày làm việc còn lại của Epic). Chỉ dành cho ADMIN/SUPERVISOR/SUPERADMIN.',
      inputSchema: {
        year: z.number().int().min(2000).max(2100).optional().describe('Chỉ lấy ngày nghỉ của năm này (mặc định lấy tất cả).'),
      },
    },
    async ({ year }) => {
      const holidays = await listHolidays(year);
      await touch();
      return json(holidays);
    },
  );

  registerTool(
    'get_ttm_policies',
    {
      title: 'Chính sách / tiêu chí Time to Market',
      description: 'Trả về toàn bộ tiêu chí Time to Market (TTM_CNTT/TTM_E2E) theo độ phức tạp Epic — số ngày làm việc mục tiêu giữa các mốc. Chỉ dành cho SUPERVISOR/SUPERADMIN.',
      inputSchema: {},
    },
    async () => {
      const policies = await listTtmPolicies();
      await touch();
      return json(policies);
    },
  );

  registerTool(
    'list_report_filters',
    {
      title: 'Danh mục lọc cho Báo cáo Epic',
      description: 'Trả về danh sách domain, dự án, component và các lớp dữ liệu (layer date) hiện có — dùng để biết những giá trị hợp lệ khi hỏi sâu hơn về một dự án/component cụ thể.',
      inputSchema: {},
    },
    async () => {
      const [scope, allDomains, allProjects, allComponents, layerDates] = await Promise.all([
        getReportAccessScope(user),
        listDomains(),
        listProjects(),
        listProjectComponents(),
        getReportLayerDates(),
      ]);
      // Same scope as the Báo cáo Epic screen (report-access-scope.ts).
      const { components, domains, projects } = scopeReportFilterOptions(scope, allDomains, allProjects, allComponents);
      await touch();
      return json({ domains, projects, components, layerDates });
    },
  );

  const hashtagSchema = z.string().trim().max(20).describe(
    `Hashtag mà NGƯỜI DÙNG đã viết trong tin nhắn — phải là "${NEWS_LETTER_MCP_HASHTAG}". Chỉ gọi công cụ này khi tin nhắn của người dùng có ${NEWS_LETTER_MCP_HASHTAG}; không tự thêm hashtag khi người dùng không viết.`,
  );
  const articleLink = (id: number) => `${NEWS_LETTER_ROUTE}/${id}`;

  registerTool(
    'search_news_letters',
    {
      title: `Tìm bài viết trong Bản tin (${NEWS_LETTER_MCP_HASHTAG})`,
      description:
        `Tìm các bài viết đã xuất bản của màn "Bản tin" mà vai trò của người dùng được xem (không phân biệt dấu tiếng Việt), mới nhất trước. `
        + `CHỈ dùng khi tin nhắn của người dùng có hashtag ${NEWS_LETTER_MCP_HASHTAG}. Không trả bài thuộc ${NEWS_LETTER_MCP_EXCLUDED_FOLDER}. `
        + 'Trả về id, tiêu đề, tóm tắt, thư mục, ngày xuất bản, tác giả, đoạn trích, đường dẫn bài, và danh sách thư mục — '
        + 'đọc toàn văn một bài bằng get_news_letter_article.',
      inputSchema: {
        hashtag: hashtagSchema,
        query: z.string().trim().max(200).optional().describe('Từ khoá tìm trong tiêu đề, tóm tắt và nội dung. Bỏ trống = các bài mới nhất.'),
        folder: z.string().trim().max(120).optional().describe('Chỉ lấy bài của thư mục có tên chứa chuỗi này (không phân biệt hoa/thường, dấu).'),
        limit: z.number().int().min(1).max(NEWS_LETTER_MCP_MAX_LIMIT).optional().describe(`Số bài tối đa (mặc định ${NEWS_LETTER_MCP_DEFAULT_LIMIT}, tối đa ${NEWS_LETTER_MCP_MAX_LIMIT}).`),
      },
    },
    async ({ hashtag, query, folder, limit }) => {
      if (!isNewsLetterHashtag(hashtag)) return forbidden(NEWS_LETTER_MCP_HASHTAG_REFUSAL);
      const viewer = { id: user.id, role: user.role };
      const hasWords = foldForSearch(query ?? '').replace(/#?bantin/g, '').trim().length > 0;
      const [rows, folders] = await Promise.all([
        listNewsLetterForMcp(viewer, { limit: NEWS_LETTER_MCP_SEARCH_WINDOW, withContent: hasWords }),
        listNewsLetterFoldersForMcp(viewer),
      ]);
      const folderNeedle = folder ? foldForSearch(folder) : '';
      const matches = rows
        .filter((row) => !folderNeedle || foldForSearch(row.folder ?? 'Chưa phân loại').includes(folderNeedle))
        .map((row, order) => {
          const text = row.contentHtml ? newsLetterHtmlToText(row.contentHtml) : '';
          return { order, row, score: newsLetterSearchScore({ folder: row.folder, summary: row.summary, text, title: row.title }, query), text };
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score || a.order - b.order);
      const take = limit ?? NEWS_LETTER_MCP_DEFAULT_LIMIT;
      await touch();
      return json({
        source: `Bản tin (${NEWS_LETTER_ROUTE})`,
        excludedFolder: NEWS_LETTER_MCP_EXCLUDED_FOLDER,
        totalMatched: matches.length,
        returned: Math.min(matches.length, take),
        articles: matches.slice(0, take).map(({ row, text }) => ({
          id: row.id,
          title: row.title,
          summary: row.summary,
          folder: row.folder ?? 'Chưa phân loại',
          publishedAt: row.publishedAt,
          author: row.authorName,
          url: articleLink(row.id),
          ...(hasWords && text ? { snippet: searchSnippet(text, query) } : {}),
        })),
        folders,
        ...(matches.length === 0 ? { hint: 'Không có bài phù hợp — thử từ khoá khác, bỏ bộ lọc thư mục, hoặc xem danh sách thư mục ở trên.' } : {}),
      });
    },
  );

  registerTool(
    'get_news_letter_article',
    {
      title: `Đọc một bài viết của Bản tin (${NEWS_LETTER_MCP_HASHTAG})`,
      description:
        `Đọc toàn văn (dạng chữ, link giữ địa chỉ) một bài đã xuất bản của "Bản tin" theo id (lấy từ search_news_letters). `
        + `CHỈ dùng khi tin nhắn của người dùng có hashtag ${NEWS_LETTER_MCP_HASHTAG}. Bài thuộc ${NEWS_LETTER_MCP_EXCLUDED_FOLDER} không đọc được qua đây. `
        + `Nội dung dài hơn ${NEWS_LETTER_MCP_TEXT_MAX.toLocaleString('vi-VN')} ký tự bị cắt — gửi đường dẫn bài cho người dùng đọc tiếp.`,
      inputSchema: {
        hashtag: hashtagSchema,
        id: z.number().int().min(1).describe('Id bài viết (từ search_news_letters).'),
      },
    },
    async ({ hashtag, id }) => {
      if (!isNewsLetterHashtag(hashtag)) return forbidden(NEWS_LETTER_MCP_HASHTAG_REFUSAL);
      const [row] = await listNewsLetterForMcp({ id: user.id, role: user.role }, { articleId: id, limit: 1, withContent: true });
      await touch();
      if (!row) return forbidden(`Không có bài viết #${id} trong Bản tin mà người dùng được xem qua MCP (bài không tồn tại, chưa xuất bản, không mở cho vai trò ${user.role}, hoặc thuộc ${NEWS_LETTER_MCP_EXCLUDED_FOLDER}).`);
      const content = clipText(newsLetterHtmlToText(row.contentHtml ?? ''), NEWS_LETTER_MCP_TEXT_MAX);
      return json({
        source: `Bản tin (${NEWS_LETTER_ROUTE})`,
        id: row.id,
        title: row.title,
        summary: row.summary,
        folder: row.folder ?? 'Chưa phân loại',
        publishedAt: row.publishedAt,
        author: row.authorName,
        url: articleLink(row.id),
        content: content.text,
        ...(content.truncated ? { truncated: true } : {}),
      });
    },
  );

  return server;
}
