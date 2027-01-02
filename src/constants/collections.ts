/**
 * Firestore collection names, grouped by domain.
 *
 * Note on approvals: DATABASE.md/FIRESTORE_SCHEMA.md model a single
 * "approvalFlows" collection with an embedded steps array.
 * APPROVAL_ENGINE.md (the dedicated shared-service spec) normalizes this
 * into workflows/requests/steps/history. Using the normalized version
 * below since APPROVAL_ENGINE.md is authoritative for this service —
 * recommend updating DATABASE.md to match.
 */
export const COLLECTIONS = {
  // Core
  USERS: 'users',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
  DEPARTMENTS: 'departments',
  OUTLETS: 'outlets',

  // HR
  EMPLOYEES: 'employees',
  RECRUITMENTS: 'recruitments',
  CANDIDATES: 'candidates',
  INTERVIEWS: 'interviews',
  /** candidate_portal.md §10.3 — server-calculated DISC results, one per candidate. */
  DISC_RESULTS: 'discResults',
  ONBOARDING_CHECKLISTS: 'onboardingChecklists',
  OFFBOARDING_CHECKLISTS: 'offboardingChecklists',
  /**
   * welcome-portal.md §4.4 — one magic-link invite per new hire. Holds the
   * token hash and the hire's autosaved draft; never read by a client.
   */
  ONBOARDING_INVITES: 'onboardingInvites',
  /** welcome-portal.md §4.4 / §7.4 — the four HR-editable welcome sections. */
  WELCOME_CONTENT: 'welcomeContent',
  EXIT_INTERVIEWS: 'exitInterviews',
  CONTRACTS: 'contracts',
  // NOTE: 'performances' (DATABASE.md §13 / FIRESTORE_SCHEMA.md §13) is a loose
  // generic shape (employeeId, reviewerId, score, comments) — superseded by the
  // structured Appraisal module below. Recommend deprecating this collection
  // once Appraisal ships rather than maintaining both shapes for the same data.
  PERFORMANCES: 'performances',
  APPRAISAL_TEMPLATES: 'appraisalTemplates',
  APPRAISALS: 'appraisals',
  DISCIPLINARY_ACTIONS: 'disciplinaryActions',
  // Legacy: the flat pre-2026-08-26 catalog. Superseded by TRAINING_TOPICS +
  // TRAINING_BINDINGS (training-module-spec-v1.0.md); kept readable because
  // trainingAssignments written before that date still reference it.
  TRAININGS: 'trainings',
  /** training-module-spec-v1.0.md §4.2 — canonical, department-agnostic content. */
  TRAINING_TOPICS: 'trainingTopics',
  /** §4.3 — places a canonical topic into one department's delivery sequence. */
  TRAINING_BINDINGS: 'trainingBindings',
  TRAINING_ASSIGNMENTS: 'trainingAssignments',
  EMPLOYEE_ASSETS: 'employeeAssets',
  EMPLOYEE_ACTIVITIES: 'employeeActivities',
  // HR Inventory (uniforms & assets) — the only inventory concept in the
  // app; the separate top-level F&B warehouse module was cut (2026-08-15),
  // see CLAUDE.md "Current state of the tree".
  HR_INVENTORY_ITEMS: 'hrInventoryItems',
  HR_STOCK_LEVELS: 'hrStockLevels',
  HR_STOCK_MOVEMENTS: 'hrStockMovements',
  PAYROLL_RECORDS: 'payrollRecords',
  MONTHLY_REVENUE: 'monthlyRevenue',
  // Payroll Components & Payslip (payroll-components-payslip-design.md §4).
  // PAYROLL_RECORDS above is the superseded flat model — historical, read-only.
  PAYROLL_COMPONENTS: 'payrollComponents',
  PAYROLL_BATCHES: 'payrollBatches',
  PAYSLIPS: 'payslips',
  EMPLOYEE_ENGAGEMENTS: 'employeeEngagements',
  // Attendance (attendance.md §3) — monthly aggregate ledger, company-wide
  // periods with one record per employee per period.
  ATTENDANCE_PERIODS: 'attendancePeriods',
  ATTENDANCE_RECORDS: 'attendanceRecords',

  // Documents
  SOPS: 'sops',
  DOCUMENTS: 'documents',
  JOB_DESCRIPTIONS: 'jobDescriptions',
  DOCUMENT_VERSIONS: 'documentVersions',
  DOCUMENT_CATEGORIES: 'documentCategories',
  DOCUMENT_TAGS: 'documentTags',
  DOCUMENT_APPROVALS: 'documentApprovals',
  COMPANY_FORMS: 'companyForms',
  // Nourish's Bible (nourish-bible.md §6–7). Staff read only the compiled
  // edition + outlet docs; the source collections are editor-only.
  BIBLE_EDITIONS: 'bibleEditions',
  BIBLE_OUTLET_MENUS: 'bibleOutletMenus',
  BIBLE_MENU_ITEMS: 'bibleMenuItems',
  BIBLE_MENU_CATEGORIES: 'bibleMenuCategories',
  BIBLE_CONTENT: 'bibleContent',
  // one-percent-better.md §4 — one post per day, id = date.
  DAILY_IMPROVEMENTS: 'dailyImprovements',
  TRAINING_MODULES: 'trainingModules',
  KNOWLEDGE_BASE: 'knowledgeBase',
  DOCUMENT_ACKNOWLEDGEMENTS: 'documentAcknowledgements',

  // Operations
  DAILY_REPORTS: 'dailyReports',
  // HR_OPERATIONS.md §8.2 — Project Management. Tasks under a project are
  // ordinary Task Engine tasks referencing projectId, not a sub-collection.
  PROJECTS: 'projects',
  // Opening/Closing Shift Reports — opening_closing_shift_report_template.md.
  // Takes over operations.md §9's collection name because the report carries
  // §9's handover content; the standalone opening/closing checklist
  // collections were absorbed into it and retired.
  SHIFT_HANDOVERS: 'shiftHandovers',
  INCIDENT_REPORTS: 'incidentReports',
  WORK_ORDERS: 'workOrders',
  LOST_FOUND_ITEMS: 'lostFoundItems',
  PREVENTIVE_MAINTENANCE: 'preventiveMaintenance',
  EQUIPMENT: 'equipment',
  EQUIPMENT_INSPECTIONS: 'equipmentInspections',

  // Finance
  EXPENSE_REQUESTS: 'expenseRequests',
  EXPENSE_ITEMS: 'expenseItems',
  PETTY_CASH: 'pettyCash',
  BUDGET_PLANS: 'budgetPlans',
  BUDGET_REQUESTS: 'budgetRequests',
  PAYMENT_REQUESTS: 'paymentRequests',
  FINANCIAL_DOCUMENTS: 'financialDocuments',
  COST_CENTERS: 'costCenters',
  VENDORS: 'vendors',

  // Communications
  ANNOUNCEMENTS: 'announcements',
  ANNOUNCEMENT_READS: 'announcementReads',
  ANNOUNCEMENT_WISHES: 'announcementWishes',
  CHAT_CHANNELS: 'chatChannels',
  CHAT_MESSAGES: 'chatMessages',
  DIRECT_MESSAGES: 'directMessages',
  MENTIONS: 'mentions',
  ACTIVITY_FEED: 'activityFeed',
  COMMUNICATION_SETTINGS: 'communicationSettings',

  // Reports
  REPORTS: 'reports',
  REPORT_TEMPLATES: 'reportTemplates',
  REPORT_SNAPSHOTS: 'reportSnapshots',
  KPI_DEFINITIONS: 'kpiDefinitions',
  DASHBOARD_WIDGETS: 'dashboardWidgets',
  ANALYTICS_EVENTS: 'analyticsEvents',

  // Shared: Approval Engine (normalized — see note above)
  APPROVAL_WORKFLOWS: 'approvalWorkflows',
  APPROVAL_REQUESTS: 'approvalRequests',
  APPROVAL_STEPS: 'approvalSteps',
  APPROVAL_HISTORY: 'approvalHistory',
  APPROVAL_DELEGATIONS: 'approvalDelegations',

  // Shared: Task Engine
  TASKS: 'tasks',
  TASK_ASSIGNMENTS: 'taskAssignments',
  TASK_COMMENTS: 'taskComments',
  TASK_CHECKLISTS: 'taskChecklists',
  TASK_TEMPLATES: 'taskTemplates',
  TASK_HISTORY: 'taskHistory',

  // Shared: Notification Engine
  NOTIFICATIONS: 'notifications',
  PUSH_DEVICES: 'pushDevices',
  NOTIFICATION_PREFERENCES: 'notificationPreferences',
  NOTIFICATION_TEMPLATES: 'notificationTemplates',

  // Shared: Audit Log (write-only from Cloud Functions — client reads only)
  AUDIT_LOGS: 'auditLogs',

  // Shared: File Storage
  FILES: 'files',
  FILE_VERSIONS: 'fileVersions',
  FILE_SHARES: 'fileShares',

  // Shared: Calendar Service (HR_OPERATIONS.md §8.2)
  CALENDAR_EVENTS: 'calendarEvents',
  MEETING_MINUTES: 'meetingMinutes',

  // Shared: Search
  SEARCH_INDEX: 'searchIndex',
  SEARCH_HISTORY: 'searchHistory',
  SAVED_SEARCHES: 'savedSearches',

  // Security
  CHECKPOINTS: 'checkpoints',
  PATROL_LOGS: 'patrolLogs',
  // fire-extinguisher.md §4.1 — dedicated collections rather than the reserved
  // EQUIPMENT/EQUIPMENT_INSPECTIONS names above (§2.2: a generic asset schema
  // plus a per-type inspection-template engine is a Phase 2 module). The
  // migration-shaped field names are what makes absorption a collection move.
  FIRE_EXTINGUISHERS: 'fireExtinguishers',
  FIRE_EXTINGUISHER_INSPECTIONS: 'fireExtinguisherInspections',
  // security-shift-report.md: the guard's report, not Operations' opening/closing SHIFT_HANDOVERS.
  SECURITY_SHIFT_REPORTS: 'securityShiftReports',
  VENDOR_LOADINGS: 'vendorLoadings',

  // Settings
  COMPANIES: 'companies',
  POSITIONS: 'positions',
  SYSTEM_SETTINGS: 'systemSettings',
  INTEGRATIONS: 'integrations',
} as const

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS]
