/** Standard permission actions. Source: RBAC.md §3. */
export const ACTIONS = {
  READ: 'read',
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  APPROVE: 'approve',
  REJECT: 'reject',
  SUBMIT: 'submit',
  PUBLISH: 'publish',
  ASSIGN: 'assign',
  EXPORT: 'export',
  MANAGE: 'manage',
} as const

export type Action = (typeof ACTIONS)[keyof typeof ACTIONS]

/** Module namespaces used in "module.action" permission strings. Source: RBAC.md §16. */
export const PERMISSION_MODULES = {
  DASHBOARD: 'dashboard',
  EMPLOYEES: 'employees',
  RECRUITMENT: 'recruitment',
  TRAINING: 'training',
  APPRAISALS: 'appraisals',
  DOCUMENTS: 'documents',
  SOPS: 'sops',
  REPORTS: 'reports',
  WORK_ORDERS: 'workOrders',
  EXPENSE_REQUESTS: 'expenseRequests',
  ANNOUNCEMENTS: 'announcements',
  TASKS: 'tasks',
  SETTINGS: 'settings',
  USERS: 'users',
  ROLES: 'roles',
  SECURITY: 'security',
  LOST_FOUND: 'lostFound',
  INCIDENTS: 'incidents',
  DAILY_UPDATES: 'dailyUpdates',
  CALENDAR: 'calendar',
  HR_INVENTORY: 'hrInventory',
  SHIFT_REPORTS: 'shiftReports',
  SECURITY_SHIFT_REPORTS: 'securityShiftReports',
  CHAT: 'chat',
  EXIT_INTERVIEWS: 'exitInterviews',
  PROJECTS: 'projects',
  CONTRACTS: 'contracts',
  APPRAISAL_TEMPLATES: 'appraisalTemplates',
  POSITIONS: 'positions',
  APAR: 'apar',
  PAYROLL: 'payroll',
  EMPLOYEE_ENGAGEMENT: 'employeeEngagement',
  ATTENDANCE: 'attendance',
  EQUIPMENT: 'equipment',
  /** welcome-portal.md §5.1 — curating the new-hire welcome content. */
  WELCOME: 'welcome',
  /** nourish-bible.md §8.5 — Nourish's Bible. */
  BIBLE: 'bible',
  /** one-percent-better.md §3 — 1% Better Every Day. */
  DAILY_IMPROVEMENT: 'dailyImprovement',
} as const

export type PermissionModule = (typeof PERMISSION_MODULES)[keyof typeof PERMISSION_MODULES]

/** Builds a "module.action" permission string. Source: RBAC.md §2. */
export function permission(moduleName: string, action: Action | string): string {
  return `${moduleName}.${action}`
}

/**
 * Explicit permission strings enumerated in RBAC.md §16 — kept literal
 * (rather than only generated) so they're greppable and match the doc
 * verbatim. Extend this list as new modules formalize their permissions.
 */
export const PERMISSIONS = {
  DASHBOARD_READ: permission(PERMISSION_MODULES.DASHBOARD, ACTIONS.READ),

  EMPLOYEES_READ: permission(PERMISSION_MODULES.EMPLOYEES, ACTIONS.READ),
  EMPLOYEES_CREATE: permission(PERMISSION_MODULES.EMPLOYEES, ACTIONS.CREATE),
  EMPLOYEES_UPDATE: permission(PERMISSION_MODULES.EMPLOYEES, ACTIONS.UPDATE),
  EMPLOYEES_DELETE: permission(PERMISSION_MODULES.EMPLOYEES, ACTIONS.DELETE),
  EMPLOYEES_EXPORT: permission(PERMISSION_MODULES.EMPLOYEES, ACTIONS.EXPORT),
  EMPLOYEES_READ_SENSITIVE: permission(PERMISSION_MODULES.EMPLOYEES, 'readSensitive'),
  // employee_communication.md §5.4 — a department head issues communications for
  // their own team without being able to edit employee records. Checked with
  // requireAnyPermission alongside EMPLOYEES_UPDATE, so hrManager and superAdmin
  // keep working with no change to their existing roles/{roleId} docs.
  EMPLOYEES_COMMUNICATE: permission(PERMISSION_MODULES.EMPLOYEES, 'communicate'),
  // welcome-portal.md §5.1 — sending a new hire their welcome magic link.
  // Deliberately its own string rather than employees.update: the link is a
  // credential that lets an unauthenticated person write to an employee
  // record, which is a narrower power than editing one from inside the app.
  EMPLOYEES_INVITE: permission(PERMISSION_MODULES.EMPLOYEES, 'invite'),

  // exit-interview.md §4: same string gates both reading a record and
  // conducting/submitting one — HR Manager/Super Admin only, a harder wall
  // than the rest of the offboarding checklist (that stays on employees.update).
  EXIT_INTERVIEWS_VIEW: permission(PERMISSION_MODULES.EXIT_INTERVIEWS, 'view'),

  RECRUITMENT_READ: permission(PERMISSION_MODULES.RECRUITMENT, ACTIONS.READ),
  RECRUITMENT_CREATE: permission(PERMISSION_MODULES.RECRUITMENT, ACTIONS.CREATE),
  RECRUITMENT_UPDATE: permission(PERMISSION_MODULES.RECRUITMENT, ACTIONS.UPDATE),
  RECRUITMENT_APPROVE: permission(PERMISSION_MODULES.RECRUITMENT, ACTIONS.APPROVE),
  // Rejected-candidate cleanup — superAdmin and HR Manager only (see
  // requireRecruitmentPermission's superAdmin bypass); never granted to a
  // requesting manager, since deleting a record is not the same power as
  // creating or updating one.
  RECRUITMENT_DELETE: permission(PERMISSION_MODULES.RECRUITMENT, ACTIONS.DELETE),
  // employee-requisition.md §7's view_compensation, camelCase per this
  // codebase's convention (same as employees.readSensitive) rather than the
  // doc's literal spelling.
  RECRUITMENT_VIEW_COMPENSATION: permission(PERMISSION_MODULES.RECRUITMENT, 'viewCompensation'),
  // employment-application-form.md §3/§6: the F010 health, criminal-record and
  // previous-salary answers. The doc names it candidates.view_sensitive; kept
  // in the recruitment namespace next to viewCompensation rather than opening a
  // new module namespace for a single string.
  RECRUITMENT_VIEW_SENSITIVE: permission(PERMISSION_MODULES.RECRUITMENT, 'viewSensitive'),

  // Performance Appraisal — extends HR.md §10. All review types route through
  // GM approval (confirmed decision, not a doc default); insight generation
  // is its own permission since it's a distinct, deliberately on-demand action.
  APPRAISALS_READ: permission(PERMISSION_MODULES.APPRAISALS, ACTIONS.READ),
  APPRAISALS_CREATE: permission(PERMISSION_MODULES.APPRAISALS, ACTIONS.CREATE),
  APPRAISALS_SUBMIT: permission(PERMISSION_MODULES.APPRAISALS, ACTIONS.SUBMIT),
  APPRAISALS_APPROVE: permission(PERMISSION_MODULES.APPRAISALS, ACTIONS.APPROVE),
  APPRAISALS_REJECT: permission(PERMISSION_MODULES.APPRAISALS, ACTIONS.REJECT),
  APPRAISALS_GENERATE_INSIGHTS: permission(PERMISSION_MODULES.APPRAISALS, 'generateInsights'),
  APPRAISALS_MANAGE_TEMPLATES: permission(PERMISSION_MODULES.APPRAISALS, 'manageTemplates'),

  // Appraisal v2 (appraisal-v2-design.md) — replaces the v1 create/submit
  // pair above for new appraisals; those two strings stay defined so v1
  // historical records/permissions docs keep resolving, but are no longer
  // granted to any role going forward (see organization.ts).
  APPRAISALS_SCORE_PRIMARY: permission(PERMISSION_MODULES.APPRAISALS, 'scorePrimary'),
  APPRAISALS_SCORE_SECONDARY: permission(PERMISSION_MODULES.APPRAISALS, 'scoreSecondary'),
  APPRAISALS_READ_RECOMMENDATION: permission(PERMISSION_MODULES.APPRAISALS, 'readRecommendation'),
  APPRAISALS_ACKNOWLEDGE: permission(PERMISSION_MODULES.APPRAISALS, 'acknowledge'),
  APPRAISALS_REOPEN: permission(PERMISSION_MODULES.APPRAISALS, 'reopen'),
  APPRAISAL_TEMPLATES_READ: permission(PERMISSION_MODULES.APPRAISAL_TEMPLATES, ACTIONS.READ),
  APPRAISAL_TEMPLATES_GENERATE: permission(PERMISSION_MODULES.APPRAISAL_TEMPLATES, 'generate'),
  APPRAISAL_TEMPLATES_APPROVE: permission(PERMISSION_MODULES.APPRAISAL_TEMPLATES, 'approve'),

  // Positions Master (POSITIONS_MASTER_DESIGN.md §10). READ needs no permission
  // string beyond isSignedIn() (all authenticated, firestore.rules) — kept
  // here only for PermissionGuard consistency on write-gated UI buttons.
  POSITIONS_READ: permission(PERMISSION_MODULES.POSITIONS, ACTIONS.READ),
  POSITIONS_CREATE: permission(PERMISSION_MODULES.POSITIONS, ACTIONS.CREATE),
  POSITIONS_UPDATE: permission(PERMISSION_MODULES.POSITIONS, ACTIONS.UPDATE),
  POSITIONS_ARCHIVE: permission(PERMISSION_MODULES.POSITIONS, 'archive'),
  POSITIONS_SET_SCORER: permission(PERMISSION_MODULES.POSITIONS, 'setScorer'),
  POSITIONS_SEED: permission(PERMISSION_MODULES.POSITIONS, 'seed'),

  TRAINING_READ: permission(PERMISSION_MODULES.TRAINING, ACTIONS.READ),
  /**
   * Was superseded (unused) when the canonical catalogue shipped
   * (training-module-spec-v1.0.md), then reactivated 2026-08-31: the narrower
   * companion to TRAINING_MANAGE — lets department heads and above issue the
   * backfill/manual route on generateTrainingAssignments for their own team
   * without granting catalogue curation (seedTrainingCatalog/overrideTrainingGate
   * stay TRAINING_MANAGE-only).
   */
  TRAINING_ASSIGN: permission(PERMISSION_MODULES.TRAINING, ACTIONS.ASSIGN),
  // §5 — MANAGE owns the catalogue, campaigns and the gate override (HR only);
  // VERIFY is the manager-tier sign-off on a trainee, scoped to their own
  // outlet + department. §5's third row (`training.view`, all staff, own
  // assignments) has no enforcement point — reads are gated by firestore.rules
  // against the denormalised employeeUid — so it is not a string here.
  TRAINING_MANAGE: permission(PERMISSION_MODULES.TRAINING, ACTIONS.MANAGE),
  TRAINING_VERIFY: permission(PERMISSION_MODULES.TRAINING, 'verify'),

  DOCUMENTS_READ: permission(PERMISSION_MODULES.DOCUMENTS, ACTIONS.READ),
  DOCUMENTS_PUBLISH: permission(PERMISSION_MODULES.DOCUMENTS, ACTIONS.PUBLISH),

  SOPS_READ: permission(PERMISSION_MODULES.SOPS, ACTIONS.READ),
  SOPS_PUBLISH: permission(PERMISSION_MODULES.SOPS, ACTIONS.PUBLISH),

  REPORTS_READ: permission(PERMISSION_MODULES.REPORTS, ACTIONS.READ),
  REPORTS_CREATE: permission(PERMISSION_MODULES.REPORTS, ACTIONS.CREATE),

  WORK_ORDERS_CREATE: permission(PERMISSION_MODULES.WORK_ORDERS, ACTIONS.CREATE),
  WORK_ORDERS_ASSIGN: permission(PERMISSION_MODULES.WORK_ORDERS, ACTIONS.ASSIGN),
  WORK_ORDERS_UPDATE: permission(PERMISSION_MODULES.WORK_ORDERS, ACTIONS.UPDATE),
  WORK_ORDERS_COMPLETE: permission(PERMISSION_MODULES.WORK_ORDERS, 'complete'),

  EXPENSE_REQUESTS_SUBMIT: permission(PERMISSION_MODULES.EXPENSE_REQUESTS, ACTIONS.SUBMIT),
  EXPENSE_REQUESTS_APPROVE: permission(PERMISSION_MODULES.EXPENSE_REQUESTS, ACTIONS.APPROVE),
  EXPENSE_REQUESTS_REJECT: permission(PERMISSION_MODULES.EXPENSE_REQUESTS, ACTIONS.REJECT),
  // expense-request.md §7 — authorising the spend and moving the money are
  // separate actions; Finance only.
  EXPENSE_REQUESTS_PAY: permission(PERMISSION_MODULES.EXPENSE_REQUESTS, 'pay'),

  // Communications — Announcements (communications.md §19). Reads are gated by
  // firestore.rules against the resolved audience, not by a permission string,
  // so there is no announcements.read. BROADCAST covers the emergency category,
  // which §19 restricts to GM/Director/Super Admin.
  ANNOUNCEMENTS_CREATE: permission(PERMISSION_MODULES.ANNOUNCEMENTS, ACTIONS.CREATE),
  ANNOUNCEMENTS_PUBLISH: permission(PERMISSION_MODULES.ANNOUNCEMENTS, ACTIONS.PUBLISH),
  ANNOUNCEMENTS_BROADCAST: permission(PERMISSION_MODULES.ANNOUNCEMENTS, 'broadcast'),

  TASKS_ASSIGN: permission(PERMISSION_MODULES.TASKS, ACTIONS.ASSIGN),
  TASKS_COMPLETE: permission(PERMISSION_MODULES.TASKS, 'complete'),

  // Communications — Team Chat (communications.md §7/§19). SEND covers
  // sending in any channel you're in scope for (everyone, per §19's
  // Employee ✅ row); MANAGE_CHANNELS gates creating/archiving channels
  // themselves, restricted to Leader and above like Assign Task is.
  CHAT_SEND: permission(PERMISSION_MODULES.CHAT, 'send'),
  CHAT_MANAGE_CHANNELS: permission(PERMISSION_MODULES.CHAT, 'manageChannels'),

  SETTINGS_MANAGE: permission(PERMISSION_MODULES.SETTINGS, ACTIONS.MANAGE),
  USERS_MANAGE: permission(PERMISSION_MODULES.USERS, ACTIONS.MANAGE),
  ROLES_MANAGE: permission(PERMISSION_MODULES.ROLES, ACTIONS.MANAGE),

  // Security — patrol checkpoints. Any active guard can log a patrol;
  // registering/editing checkpoints themselves is a supervisor action.
  PATROLS_CREATE: permission(PERMISSION_MODULES.SECURITY, ACTIONS.CREATE),
  PATROLS_READ: permission(PERMISSION_MODULES.SECURITY, ACTIONS.READ),
  CHECKPOINTS_MANAGE: permission(PERMISSION_MODULES.SECURITY, 'manageCheckpoints'),

  // Security — Shift Reports (security-shift-report.md §5). Its own module, so
  // Settings > Roles & Permissions lists it apart from Operations' Shift
  // Reports. READ is enforced in firestore.rules against the role document.
  SECURITY_SHIFT_REPORTS_SUBMIT: permission(PERMISSION_MODULES.SECURITY_SHIFT_REPORTS, ACTIONS.SUBMIT),
  SECURITY_SHIFT_REPORTS_READ: permission(PERMISSION_MODULES.SECURITY_SHIFT_REPORTS, ACTIONS.READ),

  // Security — Fire Extinguishers (fire-extinguisher.md §7). Two strings, not
  // the doc's five: `apar.view`/`apar.viewAllOutlets` have no enforcement point
  // (reads are rules-gated, the same call lostFound documents above) and
  // `apar.reportUsage` ships with the deferred usage report. MANAGE owns the
  // register; INSPECT records a round — §7.1 keeps Security off MANAGE on
  // purpose, so the inspector cannot edit the expiry dates they inspect.
  APAR_MANAGE: permission(PERMISSION_MODULES.APAR, ACTIONS.MANAGE),
  APAR_INSPECT: permission(PERMISSION_MODULES.APAR, 'inspect'),

  // Engineering — Equipment Master (equipment-master-design.md §6.1). No
  // view/view_all strings — reads are rules-gated and outlet-scoped in
  // firestore.rules, same call APAR/lostFound above make.
  EQUIPMENT_MANAGE: permission(PERMISSION_MODULES.EQUIPMENT, ACTIONS.MANAGE),
  EQUIPMENT_IMPORT: permission(PERMISSION_MODULES.EQUIPMENT, 'import'),
  EQUIPMENT_DECOMMISSION: permission(PERMISSION_MODULES.EQUIPMENT, 'decommission'),

  // Operations — Lost & Found (lost-and-found-report.md §7). No separate
  // "view_all" string — cross-outlet visibility is a rules-layer role check
  // (isElevated()), same as checkpoints doesn't split it at the permission
  // string level either.
  LOST_FOUND_READ: permission(PERMISSION_MODULES.LOST_FOUND, ACTIONS.READ),
  LOST_FOUND_CREATE: permission(PERMISSION_MODULES.LOST_FOUND, ACTIONS.CREATE),
  LOST_FOUND_MANAGE: permission(PERMISSION_MODULES.LOST_FOUND, ACTIONS.MANAGE),

  // Operations — Incident Reports (incident-report.md §8). READ_SENSITIVE
  // gates the UI's display of workplace-injury narrative fields; the rules
  // layer already restricts the whole document more coarsely (see
  // firestore.rules) so this is a UX-layer refinement, not the only guard.
  INCIDENTS_READ: permission(PERMISSION_MODULES.INCIDENTS, ACTIONS.READ),
  INCIDENTS_CREATE: permission(PERMISSION_MODULES.INCIDENTS, ACTIONS.CREATE),
  INCIDENTS_MANAGE: permission(PERMISSION_MODULES.INCIDENTS, ACTIONS.MANAGE),
  INCIDENTS_READ_SENSITIVE: permission(PERMISSION_MODULES.INCIDENTS, 'readSensitive'),

  // Operations — Daily Updates (daily-updates.md §7). READ covers own
  // outlet (rules-scoped); READ_ALL is the elevated cross-outlet view.
  DAILY_UPDATES_SUBMIT: permission(PERMISSION_MODULES.DAILY_UPDATES, ACTIONS.SUBMIT),
  DAILY_UPDATES_READ: permission(PERMISSION_MODULES.DAILY_UPDATES, ACTIONS.READ),
  DAILY_UPDATES_READ_ALL: permission(PERMISSION_MODULES.DAILY_UPDATES, 'readAll'),

  // Shared: Calendar Service (HR_OPERATIONS.md §7.3). READ is the agenda
  // view; CREATE schedules an event; MANAGE covers editing and cancelling
  // anyone's event — §7.2 gives Full to superAdmin/HR/GM and read-only to
  // outlet leaders.
  CALENDAR_READ: permission(PERMISSION_MODULES.CALENDAR, ACTIONS.READ),
  CALENDAR_CREATE: permission(PERMISSION_MODULES.CALENDAR, ACTIONS.CREATE),
  CALENDAR_MANAGE: permission(PERMISSION_MODULES.CALENDAR, ACTIONS.MANAGE),
  // minutes-of-meeting.md §3: only for meetings the holder scheduled or is in.
  CALENDAR_WRITE_MINUTES: permission(PERMISSION_MODULES.CALENDAR, 'writeMinutes'),

  // HR Inventory — uniforms & assets (stock ledger, not per-serial tracking).
  // MANAGE curates the item catalog; RECORD covers day-to-day movements
  // (receive/issue/transfer), which outlet leaders also get since they run
  // their own outlet's uniform stock — item-master edits stay HR's.
  HR_INVENTORY_MANAGE: permission(PERMISSION_MODULES.HR_INVENTORY, ACTIONS.MANAGE),
  HR_INVENTORY_RECORD: permission(PERMISSION_MODULES.HR_INVENTORY, 'record'),

  // Operations — Opening/Closing Shift Reports
  // (opening_closing_shift_report_template.md). Same three-string split as
  // Daily Updates above: READ covers the caller's own outlet (rules-scoped),
  // READ_ALL is the elevated cross-outlet view. One SUBMIT covers both report
  // types — same trust level, outlet leaders run both ends of the day.
  SHIFT_REPORTS_SUBMIT: permission(PERMISSION_MODULES.SHIFT_REPORTS, ACTIONS.SUBMIT),
  SHIFT_REPORTS_READ: permission(PERMISSION_MODULES.SHIFT_REPORTS, ACTIONS.READ),
  SHIFT_REPORTS_READ_ALL: permission(PERMISSION_MODULES.SHIFT_REPORTS, 'readAll'),

  // Operations — Project Management (HR_OPERATIONS.md §7.3 / §9.8). CREATE
  // raises a project, which needs GM approval (§9.10) before it opens; MANAGE
  // is moving it across the board, editing it, and closing it afterwards.
  PROJECTS_READ: permission(PERMISSION_MODULES.PROJECTS, ACTIONS.READ),
  PROJECTS_CREATE: permission(PERMISSION_MODULES.PROJECTS, ACTIONS.CREATE),
  PROJECTS_MANAGE: permission(PERMISSION_MODULES.PROJECTS, ACTIONS.MANAGE),

  // HR — the GM/Director digital-signature step on a new contract (§7.3 /
  // §9.14). The rest of the contract lifecycle stays on employees.update.
  CONTRACTS_SIGN: permission(PERMISSION_MODULES.CONTRACTS, 'sign'),

  // Payroll Components & Payslip (payroll-components-payslip-design.md §8).
  // The spec's `payroll.readOwn` is deliberately NOT defined: it is reserved
  // for a future employee self-service with no enforcement point today, and
  // this codebase does not define strings nothing checks (same call as
  // apar.view / training.view). The spec's "Finance Manager" is the `finance`
  // role — no financeManager exists in ROLES.
  PAYROLL_READ: permission(PERMISSION_MODULES.PAYROLL, ACTIONS.READ),
  PAYROLL_IMPORT: permission(PERMISSION_MODULES.PAYROLL, 'import'),
  PAYROLL_APPROVE: permission(PERMISSION_MODULES.PAYROLL, ACTIONS.APPROVE),
  PAYROLL_MANAGE_COMPONENTS: permission(PERMISSION_MODULES.PAYROLL, 'manageComponents'),
  // Super Admin only — granted to no role in ROLE_PERMISSIONS, since superAdmin
  // bypasses requirePermission entirely (2026-08-15).

  // Employee Engagement — company events/activities, cost and participants.
  // HR-only, no separate read string: read access is rules-gated (hrManager/
  // superAdmin), same shape as payrollRecords.
  EMPLOYEE_ENGAGEMENT_MANAGE: permission(PERMISSION_MODULES.EMPLOYEE_ENGAGEMENT, ACTIONS.MANAGE),

  // Attendance (attendance.md §8). The doc's `attendance.readOwn` is
  // deliberately NOT defined — reserved for a future employee self-service
  // with no enforcement point today, same call as payroll.readOwn above.
  // "Finance Manager" is the `finance` role, same resolution payroll.approve
  // already uses.
  ATTENDANCE_IMPORT: permission(PERMISSION_MODULES.ATTENDANCE, 'import'),
  ATTENDANCE_APPROVE: permission(PERMISSION_MODULES.ATTENDANCE, ACTIONS.APPROVE),
  ATTENDANCE_VIEW_ALL_OUTLETS: permission(PERMISSION_MODULES.ATTENDANCE, 'viewAllOutlets'),
  ATTENDANCE_VIEW_OWN_OUTLET: permission(PERMISSION_MODULES.ATTENDANCE, 'viewOwnOutlet'),
  ATTENDANCE_EXPORT: permission(PERMISSION_MODULES.ATTENDANCE, ACTIONS.EXPORT),

  // New-Hire Welcome Portal (welcome-portal.md §5.1). One string covers both
  // editing a draft section and publishing it — the audience is the same
  // person, and a draft nobody can publish is not a separable power.
  WELCOME_MANAGE_CONTENT: permission(PERMISSION_MODULES.WELCOME, 'manageContent'),

  // Nourish's Bible (nourish-bible.md §8.5). Reading the book needs no string.
  // Phase 1 ships only the outlet-tick string; `bible.edit` lands with the
  // Phase 2 editor that checks it, per this file's "no string nothing checks" rule.
  BIBLE_MANAGE_OUTLET_MENU: permission(PERMISSION_MODULES.BIBLE, 'manageOutletMenu'),

  // 1% Better Every Day (one-percent-better.md §3). One string covers publish,
  // correct and remove; reading the book needs none.
  DAILY_IMPROVEMENT_PUBLISH: permission(PERMISSION_MODULES.DAILY_IMPROVEMENT, 'publish'),
} as const

export type PermissionString = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]
