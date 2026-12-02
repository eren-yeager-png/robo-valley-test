// Which migrations does a database already have? Answered by looking at the REAL schema (tables, columns, indexes,
// constraints) - there is no tracking table, so nothing has to be written to a database to know. Read-only: this
// module only runs SELECTs on the system catalogs and never applies anything.
//
//   applied  - every object the migration creates is there
//   missing  - none of them is there
//   partial  - some are (an interrupted or hand-edited database): the migration files are written to be re-run safely,
//              so applying that one migration finishes the job
//
// The checks name only objects the migration files themselves create (see db/migrations). 005's pg_trgm indexes are
// not checked (they are optional), and 005's old "one active dataset overall" index is not checked (007 replaces it).
// Functions and triggers (012-019) are checked exactly, never by name alone, and only in current_schema() like everything else:
//   function - schema + name + the exact argument types, so another overload of the same name does not count;
//   trigger  - schema + table + trigger name + the function it calls (with that function's schema and argument types);
//              internal triggers (the ones PostgreSQL makes for foreign keys) are never counted, and neither is a DISABLED trigger
//              (ALTER TABLE ... DISABLE TRIGGER, tgenabled = 'D'): it does not fire, so its migration is partial and the trigger is
//              listed as "exists but is disabled". Running the migration again does not enable it (the files only create a missing one).

/** @typedef {{ kind: 'table', table: string } | { kind: 'column', table: string, column: string } | { kind: 'index', name: string } | { kind: 'constraint', name: string } | { kind: 'constraint-allows', name: string, value: string } | { kind: 'old-index-removed', name: string, table: string } | { kind: 'function', name: string, args: string[] } | { kind: 'trigger', table: string, name: string, calls: string }} Check */
// `constraint-allows` (028): a CHECK constraint that a later migration widened under the SAME name; it holds when the constraint's
// definition (pg_get_constraintdef) names the value, e.g. 'unpublished'.
// `calls` is the function the trigger runs, written as in a function check: "name(argument types)", e.g. "rv_review_round()".
const fn = (name, args = []) => ({ kind: "function", name, args });
const trigger = (table, name, calls) => ({ kind: "trigger", table, name, calls });
/** @type {{ id: string, title: string, feature: string, requires: string[], checks: Check[] }[]} */
export const MIGRATIONS = [
  { id: "001", title: "signup additions", feature: "Sign-up profile fields", requires: [], checks: [
    ...["age_category", "profile", "consents", "mobile_verification"].map((column) => ({ kind: "column", table: "users", column })),
    ...["mobile_verification", "consent_mode"].map((column) => ({ kind: "column", table: "guardian_details", column })),
    { kind: "index", name: "users_email_lower_key" },
  ] },
  { id: "002", title: "email verification", feature: "Email one-time-code sign-up", requires: [], checks: [
    { kind: "column", table: "users", column: "email_verification" },
    { kind: "column", table: "guardian_details", column: "guardian_email" },
    { kind: "column", table: "guardian_details", column: "email_verification" },
  ] },
  { id: "003", title: "OTP and login throttle", feature: "One-time codes and login throttling", requires: [], checks: [
    ...["otp_challenges", "email_verifications", "login_attempts"].map((table) => ({ kind: "table", table })),
    ...["otp_challenges_expires_idx", "email_verifications_expires_idx", "login_attempts_window_idx"].map((name) => ({ kind: "index", name })),
  ] },
  { id: "004", title: "admin support", feature: "Admin accounts (forced password change)", requires: [], checks: [
    { kind: "column", table: "users", column: "must_change_password" },
  ] },
  { id: "005", title: "service datasets", feature: "Find a Service school directory and upload history", requires: [], checks: [
    ...["service_datasets", "service_dataset_rows", "upload_audit_log"].map((table) => ({ kind: "table", table })),
    ...["service_datasets_status_idx", "service_dataset_rows_dataset_idx", "service_dataset_rows_pincode_idx", "upload_audit_log_created_idx"].map((name) => ({ kind: "index", name })),
  ] },
  { id: "006", title: "pincode locations", feature: "Distance search by PIN code", requires: [], checks: [
    { kind: "table", table: "pincode_locations" },
    { kind: "index", name: "pincode_locations_latlng_idx" },
  ] },
  { id: "007", title: "service categories", feature: "One live dataset per category", requires: ["005"], checks: [
    { kind: "column", table: "service_datasets", column: "category" },
    { kind: "constraint", name: "service_datasets_category_check", droppedBy: "032" },
    { kind: "index", name: "service_datasets_one_active_per_category" },
    { kind: "old-index-removed", name: "service_datasets_one_active", table: "service_datasets" },
  ] },
  { id: "008", title: "login events", feature: "Login Activity page and sign-in/OTP charts", requires: [], checks: [
    { kind: "table", table: "login_events" },
    { kind: "constraint", name: "login_events_purpose_ck" },
    { kind: "constraint", name: "login_events_reason_ck" },
    { kind: "index", name: "login_events_created_idx" },
    { kind: "index", name: "login_events_type_created_idx" },
  ] },
  { id: "009", title: "upload attachments", feature: "Stored files, downloads and richer upload history", requires: ["005"], checks: [
    { kind: "table", table: "upload_attachments" },
    { kind: "table", table: "upload_attachment_blobs" },
    ...["kind", "file_size", "file_sha256", "attachment_id"].map((column) => ({ kind: "column", table: "upload_audit_log", column })),
    { kind: "constraint", name: "upload_audit_log_attachment_kind_ck" },
    ...["upload_attachments_sha_idx", "upload_attachments_uploaded_idx", "upload_audit_log_user_created_idx", "upload_audit_log_attachment_idx"].map((name) => ({ kind: "index", name })),
  ] },
  { id: "010", title: "no duplicate schools", feature: "Duplicate handling for uploaded files and the upload report", requires: ["005"], checks: [
    { kind: "column", table: "service_dataset_rows", column: "dedupe_key" },
    ...["dedupe_version", "rows_read", "duplicate_row_count", "filled_row_count", "possible_duplicate_count", "report", "is_demo"].map((column) => ({ kind: "column", table: "service_datasets", column })),
    { kind: "index", name: "service_dataset_rows_dedupe_key_uq" },
  ] },
  { id: "011", title: "search rate limit", feature: "Per-visitor request limit for the Find a Service search and categories", requires: [], checks: [
    { kind: "table", table: "api_rate_limits" },
    { kind: "index", name: "api_rate_limits_window_idx" },
  ] },
  { id: "012", title: "contributions", feature: "Sectors, contributions and their sector scopes (foundation for the Contribute pages)", requires: [], checks: [
    ...["sectors", "contributions", "contribution_scopes"].map((table) => ({ kind: "table", table })),
    ...["contributions_user_status_idx", "contributions_public_idx", "contribution_scopes_sector_idx"].map((name) => ({ kind: "index", name })),
    fn("rv_contribution_needs_scope"),                                                                // 012_contributions.sql:81
    fn("rv_scope_keep_last"),                                                                         // 012_contributions.sql:89
    trigger("contributions", "contributions_needs_scope", "rv_contribution_needs_scope()"),         // 012_contributions.sql:102-103
    trigger("contribution_scopes", "contribution_scopes_keep_last", "rv_scope_keep_last()"),        // 012_contributions.sql:106-107
  ] },
  { id: "013", title: "contribution photos", feature: "Up to 3 photos (JPG or PNG, 4 MB, with alt text) on a contribution", requires: ["012"], checks: [
    ...["contribution_photos", "contribution_photo_blobs"].map((table) => ({ kind: "table", table })),
    ...["contribution_photos_position_uq", "contribution_photos_position_ck", "contribution_photos_mime_ck", "contribution_photos_size_ck", "contribution_photos_alt_ck", "contribution_photos_sha_ck"].map((name) => ({ kind: "constraint", name })),
    fn("rv_photo_blob_matches"),                                                                      // 013_contribution_photos.sql:57
    trigger("contribution_photo_blobs", "contribution_photo_blobs_match", "rv_photo_blob_matches()"), // 013_contribution_photos.sql:82-83
  ] },
  { id: "014", title: "contribution contacts", feature: "Private contact details for a contribution (owner only, or a moderator when shared)", requires: ["012"], checks: [
    { kind: "table", table: "contribution_contacts" },
    ...["contribution_contacts_name_ck", "contribution_contacts_email_ck", "contribution_contacts_phone_ck", "contribution_contacts_reach_ck"].map((name) => ({ kind: "constraint", name })),
  ] },
  { id: "015", title: "moderator flag", feature: "Moderator flag on users (reads shared contact details) and its audit trail", requires: ["012"], checks: [
    { kind: "column", table: "users", column: "is_moderator" },
    { kind: "table", table: "moderator_audit" },
    { kind: "constraint", name: "moderator_audit_not_self_ck" },
    { kind: "index", name: "moderator_audit_target_idx" },
    fn("rv_moderator_audit"),                                                                         // 015_moderator_flag.sql:51
    trigger("users", "users_moderator_audit_upd", "rv_moderator_audit()"),                          // 015_moderator_flag.sql:66-68
    trigger("users", "users_moderator_audit_ins", "rv_moderator_audit()"),                          // 015_moderator_flag.sql:71-73
  ] },
  { id: "016", title: "first sector", feature: "The Agriculture & Dairy sector for the Contribute hub, and unique sector names", requires: ["012"], checks: [
    { kind: "index", name: "sectors_name_lower_uq" },
  ] },
  { id: "017", title: "review statuses", feature: "Rejected and unpublished statuses and the moderators' append-only audit trail", requires: ["012"], checks: [
    { kind: "table", table: "contribution_reviews" },
    { kind: "constraint", name: "contribution_reviews_action_ck" },
    { kind: "index", name: "contribution_reviews_item_idx" },
    fn("rv_review_append_only"),                                                                      // 017_review_statuses.sql:102
    trigger("contribution_reviews", "contribution_reviews_append_only", "rv_review_append_only()"), // 017_review_statuses.sql:114-115
  ] },
  { id: "018", title: "duplicate safeguard", feature: "One live contribution per normalised title and sector; verify and remove review actions", requires: ["017"], checks: [
    { kind: "table", table: "contribution_title_keys" },
    { kind: "constraint", name: "contribution_title_keys_pkey" },
    { kind: "index", name: "contribution_title_keys_item_idx" },
    fn("rv_title_key", ["text"]),                                                                     // 018_contribution_dedupe.sql:51 (t text)
    fn("rv_sync_title_keys", ["bigint"]),                                                             // 018_contribution_dedupe.sql:64 (cid bigint)
    fn("rv_title_keys_from_contribution"),                                                            // 018_contribution_dedupe.sql:73
    fn("rv_title_keys_from_scope"),                                                                   // 018_contribution_dedupe.sql:79
    trigger("contributions", "contributions_title_keys", "rv_title_keys_from_contribution()"),      // 018_contribution_dedupe.sql:93-94
    trigger("contribution_scopes", "contribution_scopes_title_keys", "rv_title_keys_from_scope()"), // 018_contribution_dedupe.sql:97-98
  ] },
  { id: "019", title: "moderation portal", feature: "Replies to contributors, internal notes, who opened what, structured directory categories and the work log", requires: ["017"], checks: [
    ...["contribution_replies", "contribution_notes", "contribution_views", "contribution_categories", "contribution_category_links", "contribution_work_log"].map((table) => ({ kind: "table", table })),
    { kind: "column", table: "contributions", column: "review_round_at" },
    ...["contribution_replies_message_ck", "contribution_notes_note_ck", "contribution_categories_category_ck", "contribution_category_links_type_ck"].map((name) => ({ kind: "constraint", name })),
    ...["contribution_replies_item_idx", "contribution_notes_item_idx", "contribution_views_first_idx"].map((name) => ({ kind: "index", name })),
    fn("rv_portal_append_only"),                                                                      // 019_moderation_portal.sql:66
    fn("rv_review_round"),                                                                            // 019_moderation_portal.sql:137
    trigger("contribution_replies", "contribution_replies_append_only", "rv_portal_append_only()"), // 019_moderation_portal.sql:86-87
    trigger("contribution_notes", "contribution_notes_append_only", "rv_portal_append_only()"),     // 019_moderation_portal.sql:90-91
    trigger("contributions", "contributions_review_round", "rv_review_round()"),                    // 019_moderation_portal.sql:148-149
  ] },
  { id: "020", title: "password reset", feature: "Forgot password: single-use reset links, and signing out other sessions after a reset", requires: [], checks: [
    { kind: "table", table: "password_reset_tokens" },
    { kind: "column", table: "users", column: "password_changed_at" },
    { kind: "constraint", name: "password_reset_tokens_hash_uq" },
    { kind: "index", name: "password_reset_tokens_user_idx" },
  ] },
  { id: "021", title: "contact through the profile", feature: "The Contribute form's \"Let moderators contact me using my profile details\" choice", requires: ["012"], checks: [
    { kind: "column", table: "contributions", column: "share_contact_with_moderators" },
  ] },
  { id: "022", title: "where a contribution was started", feature: "Edit (after \"changes requested\") showing a contribution started from a sector page with its sector as fixed text", requires: ["012"], checks: [
    { kind: "column", table: "contributions", column: "from_sector_page" },
  ] },
  { id: "023", title: "the type the member chose", feature: "The Contribute form's \"What would you like to share?\" (Describe a problem / Share an idea / Share a video or resource), shown in Moderation and the CSV", requires: ["012"], checks: [
    { kind: "column", table: "contributions", column: "type_chosen" },
  ] },
  { id: "024", title: "robot types per sector", feature: "Sector forms: each sector's robot types, entered by an administrator (the Contribute form asks for them from P3)", requires: ["012"], checks: [
    { kind: "table", table: "sector_robot_types" },
    { kind: "index", name: "sector_robot_types_name_uq" },
  ] },
  { id: "025", title: "the robot a contribution is about", feature: "The Contribute form's \"Which robot is it about?\" for each chosen sector, and a fixed robot from a robot card (shown in Moderation and the CSV)", requires: ["012", "024"], checks: [
    { kind: "column", table: "contribution_scopes", column: "robot_type_id" },
    { kind: "column", table: "contributions", column: "from_robot_page" },
    { kind: "constraint", name: "sector_robot_types_id_sector_uq" },
    { kind: "constraint", name: "contribution_scopes_robot_fk" },
    { kind: "index", name: "contribution_scopes_robot_idx" },
  ] },
  { id: "026", title: "questions per sector", feature: "Sector forms: each sector's questions (up to 5 on, at most 2 required), written by an administrator (the Contribute form asks them from P6)", requires: ["012"], checks: [
    { kind: "table", table: "sector_questions" },
    { kind: "constraint", name: "sector_questions_options_ck" },
    { kind: "index", name: "sector_questions_order_idx" },
  ] },
  { id: "027", title: "contribution workflow", feature: "The Contribution Publishing Workflow: Share Your Idea, Moderator Workspace, Admin Approval Dashboard with Publish Preview, and Community Ideas", requires: [], checks: [
    { kind: "table", table: "cw_contributions" },
    { kind: "table", table: "cw_contribution_versions" },
    { kind: "table", table: "cw_contribution_feedback" },
    { kind: "table", table: "cw_contribution_history" },
    { kind: "table", table: "cw_contribution_attachments" },
    { kind: "table", table: "cw_public_contributions" },
    { kind: "constraint", name: "cw_contributions_status_ck" },
    { kind: "constraint", name: "cw_contribution_attachments_ck" },
    { kind: "index", name: "cw_contributions_status_idx" },
    { kind: "index", name: "cw_public_contributions_sector_idx" },
    fn("cw_write_once"),
    fn("cw_append_only"),
    trigger("cw_contributions", "cw_contributions_write_once", "cw_write_once()"),
    trigger("cw_contribution_history", "cw_contribution_history_append_only", "cw_append_only()"),
    trigger("cw_contribution_versions", "cw_contribution_versions_append_only", "cw_append_only()"),
    trigger("cw_contribution_feedback", "cw_contribution_feedback_append_only", "cw_append_only()"),
    trigger("cw_contribution_attachments", "cw_contribution_attachments_append_only", "cw_append_only()"),
  ] },
  { id: "028", title: "contribution workflow decisions", feature: "Unpublish, Reopen and a Moderator's decline in the contribution workflow (the spec's decided open points)", requires: ["027"], checks: [
    { kind: "constraint-allows", name: "cw_contributions_status_ck", value: "'unpublished'" },
    { kind: "constraint-allows", name: "cw_contributions_published_ck", value: "'unpublished'" },
    { kind: "constraint-allows", name: "cw_contribution_feedback_ck", value: "'reopen'" },
  ] },
  { id: "029", title: "contribution demo flag", feature: "Demo ideas of the contribution workflow can be told apart (the demo seed for local and preview copies)", requires: ["028"], checks: [
    { kind: "column", table: "cw_contributions", column: "is_demo" },
    { kind: "index", name: "cw_contributions_demo_idx" },
  ] },
  { id: "030", title: "contribution portal data", feature: "The Contribution Portal: the Approved step before the publishing request, fields with their source and status (archive; delete only when unused), suggested fields, sector icons and archiving, moderators per sector and the Audit Log (also a plugin registry, removed again by 033)", requires: ["024", "025", "028", "029"], checks: [
    ...["icon", "color", "archived_at"].map((column) => ({ kind: "column", table: "sectors", column })),
    { kind: "constraint", name: "sectors_style_ck" },
    { kind: "constraint", name: "sectors_archived_ck" },
    ...["description", "icon", "source", "status", "created_by"].map((column) => ({ kind: "column", table: "sector_robot_types", column })),
    { kind: "column", table: "sector_robot_types", column: "plugin_key", droppedBy: "033" },
    { kind: "constraint", name: "sector_robot_types_status_ck" },
    { kind: "constraint", name: "sector_robot_types_source_ck" },
    { kind: "constraint", name: "sector_robot_types_icon_ck" },
    { kind: "constraint", name: "sector_robot_types_plugin_fk", droppedBy: "033" },
    fn("rv_field_status_sync"),
    { ...fn("rv_field_keep_plugin"), droppedBy: "033" },
    trigger("sector_robot_types", "sector_robot_types_status_sync", "rv_field_status_sync()"),
    { ...trigger("sector_robot_types", "sector_robot_types_keep_plugin", "rv_field_keep_plugin()"), droppedBy: "033" },
    { kind: "table", table: "field_suggestions" },
    { kind: "index", name: "field_suggestions_contribution_uq" },
    ...["field_id", "reject_reason", "edited_by", "approved_by", "approved_at", "publish_requested_at", "published_by"].map((column) => ({ kind: "column", table: "cw_contributions", column })),
    { kind: "constraint-allows", name: "cw_contributions_status_ck", value: "'approved'" },
    { kind: "constraint", name: "cw_contributions_approved_ck" },
    fn("cw_field_of"),
    trigger("cw_contributions", "cw_contributions_field", "cw_field_of()"),
    { kind: "table", table: "plugins", droppedBy: "033" },
    { kind: "table", table: "plugin_fields", droppedBy: "033" },
    { kind: "constraint", name: "plugin_fields_uq", droppedBy: "033" },
    { kind: "table", table: "moderator_sectors" },
    { kind: "table", table: "audit_log" },
    { kind: "index", name: "audit_log_target_idx" },
    { kind: "index", name: "audit_log_at_idx" },
    trigger("audit_log", "audit_log_append_only", "cw_append_only()"),
  ] },
  { id: "031", title: "plugin states", feature: "The WordPress plugins' state for the admin Plugins page (removed again by 033 with that module)", requires: ["030"], checks: [
    { kind: "column", table: "plugins", column: "wp_state", droppedBy: "033" },
    { kind: "column", table: "plugins", column: "admin_state", droppedBy: "033" },
    { kind: "constraint", name: "plugins_effective_ck", droppedBy: "033" },
    { kind: "constraint-allows", name: "plugin_fields_state_ck", value: "'archived'", droppedBy: "033" },
  ] },
  { id: "032", title: "service categories", feature: "Find a Service categories in one table: an administrator adds one (Upload Files, + Add Category) without a deploy; every dataset points at its category", requires: ["007"], checks: [
    { kind: "table", table: "service_categories" },
    { kind: "constraint", name: "service_categories_slug_uq" },
    { kind: "index", name: "service_categories_name_uq" },
    { kind: "column", table: "service_datasets", column: "category_id" },
    { kind: "constraint", name: "service_datasets_category_fk" },
    fn("rv_dataset_category_sync"),
    trigger("service_datasets", "service_datasets_category_sync", "rv_dataset_category_sync()"),
    { kind: "constraint-removed", name: "service_datasets_category_check" },
  ] },
  { id: "033", title: "plugins module removed", feature: "The admin Plugins module is gone: fields a plugin added are normal fields (source admin, content, status and buttons kept), and the plugin registry, its states and the keep-plugin rule are dropped", requires: ["030", "031"], checks: [
    // the positive marker: the field source rule no longer knows 'plugin' (only then do the removals below count)
    { kind: "constraint-forbids", name: "sector_robot_types_source_ck", value: "'plugin'" },
    { kind: "table-removed", table: "plugins" },
    { kind: "table-removed", table: "plugin_fields" },
    { kind: "column-removed", table: "sector_robot_types", column: "plugin_key" },
    { kind: "trigger-removed", table: "sector_robot_types", name: "sector_robot_types_keep_plugin" },
    { kind: "function-removed", name: "rv_field_keep_plugin", args: [] },
  ] },
  { id: "034", title: "student dashboard", feature: "The Student Dashboard's records: projects with steps and each student's progress, school kits, assigned mentors, clubs and teams with their activities, competitions and entries, certificates and portfolio items (sample rows flagged is_demo)", requires: [], checks: [
    ...["school_kits", "projects", "project_steps", "student_project_progress", "student_mentors", "clubs", "club_members", "club_activities",
      "competitions", "competition_entries", "certificates", "portfolio_items"].map((table) => ({ kind: "table", table })),
    { kind: "index", name: "school_kits_school_kit_uq" },
    { kind: "constraint", name: "projects_ck" },
    { kind: "constraint", name: "project_steps_position_uq" },
    { kind: "constraint", name: "club_members_ck" },
    { kind: "constraint", name: "competition_entries_ck" },
    { kind: "constraint", name: "certificates_file_ck" },
    { kind: "constraint", name: "portfolio_items_file_ck" },
  ] },
  { id: "035", title: "role verification", feature: "Role verification: an administrator approves the sensitive roles (Teacher, School administrator, Management official, Mentor, Trainer, CSR sponsor, College partner) before their portals open (users.role_verified_at / role_verified_by)", requires: [], checks: [
    { kind: "column", table: "users", column: "role_verified_at" },
    { kind: "column", table: "users", column: "role_verified_by" },
    { kind: "constraint", name: "users_role_verified_by_fk" },
  ] },
  // 036 adds data only (three sectors), so its checks are those rows: a sector that exists (whatever an administrator changed since).
  { id: "036", title: "website sectors", feature: "The website's other sector pages in the Contribute form: Healthcare, Automotive & Mobility and Manufacturing & Industrial (before it, their \"Contribute to this sector\" said the sector is not open)", requires: ["012", "016"], checks: [
    { kind: "sector", slug: "automotive-mobility" },
    { kind: "sector", slug: "healthcare" },
    { kind: "sector", slug: "manufacturing-industrial" },
  ] },
];

/** A plain-text description of a check, for messages. */
export function describeCheck(c) {
  switch (c.kind) {
    case "table": return `table ${c.table}`;
    case "column": return `column ${c.table}.${c.column}`;
    case "index": return `index ${c.name}`;
    case "constraint": return `constraint ${c.name}`;
    case "constraint-allows": return `constraint ${c.name} allows ${c.value}`;
    case "old-index-removed": return `old index ${c.name} replaced`;
    case "constraint-forbids": return `constraint ${c.name} no longer allows ${c.value}`;
    case "table-removed": return `table ${c.table} removed`;
    case "column-removed": return `column ${c.table}.${c.column} removed`;
    case "constraint-removed": return `constraint ${c.name} removed`;
    case "trigger-removed": return `trigger ${c.name} on ${c.table} removed`;
    case "function-removed": return `function ${c.name}(${c.args.join(", ")}) removed`;
    case "function": return `function ${c.name}(${c.args.join(", ")})`;
    case "trigger": return `trigger ${c.name} on ${c.table} calling ${c.calls}`;
    case "sector": return `sector ${c.slug}`;
    default: return "?";
  }
}

// The argument types of a function, in order, as format_type writes them ("bigint", "text"; "" for none). Types only: the argument
// names do not make a different function, the types do.
const ARG_TYPES = (procAlias) =>
  `array_to_string(ARRAY(SELECT format_type(a.typ, NULL) FROM unnest(${procAlias}.proargtypes::oid[]) WITH ORDINALITY AS a(typ, ord) ORDER BY a.ord), ', ')`;

/**
 * Reads the schema. `query(sql)` must return { rows }. Only SELECTs are issued: on system catalogs, and the slugs of `sectors` (036).
 * functions: "name(type, type)" for every function in current_schema() (each overload separately).
 * triggers:  "table.trigger -> function(types)" for every non-internal, not disabled trigger on a table in current_schema(); the
 *            function is written with its schema when that is not current_schema(), so a trigger calling a same-named function elsewhere
 *            does not match.
 * disabledTriggers: the same, for the triggers that are there but disabled (tgenabled = 'D'). They do not count as present.
 * constraintDefs: each constraint's definition (pg_get_constraintdef), for the constraint-allows checks (028).
 * sectorSlugs: the slugs of the rows of `sectors` (036 adds data only, so its checks are rows); empty before that table exists. This is
 *            the one SELECT that reads a table of the app; the slugs are public (every sector page shows its own).
 * @returns {Promise<{ tables: Set<string>, columns: Set<string>, indexes: Set<string>, constraints: Set<string>, constraintDefs: Map<string, string>, functions: Set<string>, triggers: Set<string>, disabledTriggers: Set<string>, sectorSlugs: Set<string> }>}
 */
export async function readSnapshot(query) {
  const cols = await query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema()");
  const idx = await query("SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()");
  const con = await query("SELECT c.conname, pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = current_schema()");
  const fns = await query(`SELECT p.proname, ${ARG_TYPES("p")} AS args FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = current_schema()`);
  const trg = await query(
    `SELECT c.relname AS table_name, t.tgname, CASE WHEN fn.nspname = current_schema() THEN '' ELSE fn.nspname || '.' END || p.proname AS calls, ${ARG_TYPES("p")} AS args,
            t.tgenabled::text AS enabled
       FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
       JOIN pg_proc p ON p.oid = t.tgfoid JOIN pg_namespace fn ON fn.oid = p.pronamespace
      WHERE n.nspname = current_schema() AND NOT t.tgisinternal`);
  const triggerKey = (r) => `${r.table_name}.${r.tgname} -> ${r.calls}(${r.args})`;
  const hasSectors = cols.rows.some((r) => r.table_name === "sectors" && r.column_name === "slug");
  const sectors = hasSectors ? await query("SELECT slug FROM sectors") : { rows: [] };
  return {
    tables: new Set(cols.rows.map((r) => r.table_name)),
    columns: new Set(cols.rows.map((r) => `${r.table_name}.${r.column_name}`)),
    indexes: new Set(idx.rows.map((r) => r.indexname)),
    constraints: new Set(con.rows.map((r) => r.conname)),
    constraintDefs: new Map(con.rows.map((r) => [r.conname, String(r.def ?? "")])),
    functions: new Set(fns.rows.map((r) => `${r.proname}(${r.args})`)),
    triggers: new Set(trg.rows.filter((r) => r.enabled !== "D").map(triggerKey)),
    disabledTriggers: new Set(trg.rows.filter((r) => r.enabled === "D").map(triggerKey)),
    sectorSlugs: new Set(sectors.rows.map((r) => String(r.slug))),
  };
}

function holds(snap, c) {
  switch (c.kind) {
    case "table": return snap.tables.has(c.table);
    case "column": return snap.columns.has(`${c.table}.${c.column}`);
    case "index": return snap.indexes.has(c.name);
    case "constraint": return snap.constraints.has(c.name);
    case "constraint-allows": return (snap.constraintDefs?.get(c.name) ?? "").includes(c.value);
    case "old-index-removed": return !snap.indexes.has(c.name);
    case "constraint-forbids": return snap.constraints.has(c.name) && !(snap.constraintDefs?.get(c.name) ?? "").includes(c.value);
    case "table-removed": return !snap.tables.has(c.table);
    case "column-removed": return !snap.columns.has(`${c.table}.${c.column}`);
    case "constraint-removed": return !snap.constraints.has(c.name);
    case "trigger-removed": return ![...snap.triggers, ...(snap.disabledTriggers ?? [])].some((t) => t.startsWith(`${c.table}.${c.name} -> `));
    case "function-removed": return !snap.functions.has(`${c.name}(${c.args.join(", ")})`);
    case "function": return snap.functions.has(`${c.name}(${c.args.join(", ")})`);
    case "trigger": return snap.triggers.has(`${c.table}.${c.name} -> ${c.calls}`);
    case "sector": return Boolean(snap.sectorSlugs?.has(c.slug));
    default: return false;
  }
}

// A trigger check that fails only because the trigger is disabled says so: the trigger is there, but it does not fire.
const disabled = (snap, c) => c.kind === "trigger" && Boolean(snap.disabledTriggers?.has(`${c.table}.${c.name} -> ${c.calls}`));
/** Appended (after a space) to the description of a trigger that is there but disabled, in `absent`. The runner looks for it too. */
export const DISABLED_NOTE = "(exists but is disabled; running the migration again does not enable it)";

const REMOVED = new Set(["table-removed", "column-removed", "constraint-removed", "trigger-removed", "function-removed"]);
/** The checks to evaluate: "removed" checks only count when the migration's positive checks are all there (see evaluate). Applied
 *  lazily per snapshot through the closure in evaluate; here it only splits the list. */
let removalSnap = null;
function removalAware(checks) {
  const positive = checks.filter((c) => !REMOVED.has(c.kind));
  if (!removalSnap || positive.length === 0) return checks;
  return positive.every((c) => holds(removalSnap, c)) ? checks : positive;
}

/**
 * @param {{ tables: Set<string>, columns: Set<string>, indexes: Set<string>, constraints: Set<string>, functions: Set<string>, triggers: Set<string>, disabledTriggers?: Set<string> }} snap
 * @returns {{ id: string, title: string, feature: string, status: 'applied'|'missing'|'partial', present: string[], absent: string[], blockedBy: string[] }[]}
 */
export function evaluate(snap) {
  removalSnap = snap;
  // A check marked droppedBy: "0NN" is an object a LATER migration removes on purpose (033 the plugin registry, 032 the fixed category
  // list): once that migration is applied the check counts as met, so the earlier migration still reads as applied. Whether the
  // dropping migration is applied is decided by its own checks only (they never use droppedBy).
  const own = new Map(MIGRATIONS.map((m) => [m.id, own_(m)]));
  function own_(m) { return m.checks.length > 0 && m.checks.every((c) => !c.droppedBy) && removalAware(m.checks).every((c) => holds(snap, c)); }
  const met = (c) => holds(snap, c) || (Boolean(c.droppedBy) && own.get(c.droppedBy) === true);
  const results = MIGRATIONS.map((m) => {
    // "old index replaced" only means something once the table it belongs to exists; "removed" checks only once the migration's own
    // positive checks hold (a database that never had what 032 removes is not "032 applied")
    const checks = removalAware(m.checks.filter((c) => c.kind !== "old-index-removed" || snap.tables.has(c.table)));
    const present = checks.filter(met).map((c) => (holds(snap, c) ? describeCheck(c) : `${describeCheck(c)} (removed by ${c.droppedBy} on purpose)`));
    const absent = checks.filter((c) => !met(c))
      .map((c) => (disabled(snap, c) ? `${describeCheck(c)} ${DISABLED_NOTE}` : describeCheck(c)));
    const status = absent.length === 0 ? "applied" : present.length === 0 ? "missing" : "partial";
    return { id: m.id, title: m.title, feature: m.feature, status, present, absent, blockedBy: [] };
  });
  const byId = new Map(results.map((r) => [r.id, r]));
  for (const m of MIGRATIONS) {
    const r = byId.get(m.id);
    // A prerequisite is only a problem for a migration that still has work to do. It must be fully applied: a partly applied one
    // blocks too (its missing objects may be exactly what this migration needs).
    if (r.status !== "applied") r.blockedBy = m.requires.filter((id) => byId.get(id).status !== "applied");
  }
  return results;
}

/** Convenience: read + evaluate. */
export async function migrationStatus(query) {
  return evaluate(await readSnapshot(query));
}

/** The status of one migration by id ("008"), or undefined. */
export const statusOf = (results, id) => results.find((r) => r.id === id);

/** The migrations that exist in the files but whose objects are not all there, in order. */
export const pending = (results) => results.filter((r) => r.status !== "applied");

/**
 * The earlier migrations (lower numbers) that are not fully applied: what running only `id` would skip over.
 * Missing and partly applied ones both count. In number order.
 * @returns {{ id: string, title: string, status: 'missing'|'partial' }[]}
 */
export const earlierGaps = (results, id) =>
  results.filter((r) => r.id < id && r.status !== "applied").map((r) => ({ id: r.id, title: r.title, status: r.status }));

/** Human-readable table for the command line. Contains no connection details. */
export function formatStatus(results) {
  const lines = ["Migration status (read from the database's real schema; nothing was changed):", ""];
  for (const r of results) {
    const mark = r.status === "applied" ? "applied" : r.status === "missing" ? "MISSING" : "PARTIAL";
    lines.push(`  ${r.id}  ${mark.padEnd(8)} ${r.title}${r.status === "applied" ? "" : ` - affects: ${r.feature}`}`);
    if (r.status === "partial") lines.push(`           found ${r.present.length}, missing: ${r.absent.join(", ")}`);
    if (r.blockedBy.length) lines.push(`           needs ${r.blockedBy.map((id) => `${id}${statusOf(results, id).status === "partial" ? " (partly applied)" : ""}`).join(", ")} first`);
  }
  const todo = pending(results);
  lines.push("");
  lines.push(todo.length ? `To do: ${todo.map((r) => r.id).join(", ")}. Dry run first: npm run db:migrate -- --expect-db <database name> --only <id>` : "Everything is applied.");
  return lines.join("\n");
}
