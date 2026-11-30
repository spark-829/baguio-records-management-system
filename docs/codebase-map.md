# Codebase map

Read this instead of exploring. Update it in the same PR when you add a
screen, lib module, table or migration.

Claude setup: `.claude/agents/` (designer, planner, implementer, reviewer),
`.claude/skills/` (impeccable, design-taste-frontend, ui-ux-pro-max,
lean-session). Token rules: `CLAUDE.md`; usage log: `docs/token-usage.md`.

## Request flow

`src/middleware.ts` refreshes the Supabase session and sends signed-out users
to `/login` (public: `/track`, `/survey`, `/developer`). Pages in `src/app/(app)/` call
`getProfile()` (`src/lib/session.ts`), which redirects locked, inactive or
MFA-pending users. All queries use `createClient()` from
`src/lib/supabase/server.ts` (user's token, RLS applies).

## Screens: `src/app/(app)/`

| Route | Files |
| --- | --- |
| `/` dashboard | `page.tsx` (+ `components/due-calendar.tsx`); admins get the Dashboard (Overview tab), `security-hub.tsx` (`AdminDashboard`, 2 RPCs: `rms_admin_security_summary`, `rms_admin_dashboard_report`; Records report in `records-report.tsx`, `report-charts.tsx`, `report-client.tsx`; params `?range=&office=&tx=`); start screen by role from `startScreen()`: records desk, office window, office head, plain (`?cal=month` shows the calendar) |
| `/records` list, search | `records/page.tsx`, `records/ai-search-box.tsx`, `records/list-announcer.tsx` (screen reader line after the list changes); saved-view tabs for everyone (records desk adds Ready to send out and Sent out) |
| `/records/new` register | `records/new/{page,register-form,actions}.tsx` (scan to prefill; `?reply_to=IN-...` starts a reply) |
| `/records/[id]` detail | `records/[id]/page.tsx`, `forms.tsx` (Actions panel with named buttons, attach, `NoteForm`), `actions.ts`, `summary-box.tsx`, `tracking-card.tsx` (parcel-style Tracking card: stage bar, offices passed through newest first, next steps; from the history rows already read, `lib/tracking.ts`); one layout for every role |
| `/records/[id]/slip`, `/receipt` | routing slip with QR, QR receipt |
| `/r/[tracking]` | QR scan landing, `receive-form.tsx` (receive by QR) |
| `/assistant` | `assistant/chat.tsx` (records chat, also used in the right-hand panel of `components/assistant-launcher.tsx`) |
| `/reports`, `/reports/offices`, `/reports/retention`, `/reports/satisfaction`, `/reports/step-times` (records desk) | reports, CSV via `api/reports/csv` |
| `/boxes`, `/boxes/new`, `/boxes/[id]`, `/boxes/[id]/edit`, `/boxes/[id]/label` (records desk; box page readable by staff) | storage boxes: `boxes/{page,box-form,actions}`, A6 label with QR; `records/[id]/paper-forms.tsx` (put in a box, record delivery), `sending-card.tsx` |
| `/reports/person-access` | Data Privacy Officer (City Legal head; admins and auditors too): who viewed a person's records, `components/person-access-report.tsx` (also on `/admin/access`) |
| `/reports/released` | released documents logbook (records desk, office heads), CSV via `api/reports/csv?report=released` |
| `/records/new` catalog, `/records/[id]` steps | `records/new/service-picker.tsx` (Charter services), `records/[id]/charter-steps.tsx` + `charter-step-button.tsx` (mark step done, undo); `reports/satisfaction/{page,actions}.ts` (HRMO consolidation, send summary to HRMO) |
| `/admin/analytics/map` | barangay map, administrator only, tab of the Dashboard (`components/barangay-map.tsx`, `lib/baguio-map.ts`); old `/map` redirects |
| `/calendar` | due dates month calendar (`components/due-calendar.tsx`); nav link only for roles in `hasCalendar()` (`lib/role-scope.ts`) |
| `/admin/messages` | admin inbox of messages from the contact form (`rms_admin_messages`); `actions.ts` marks one handled |
| `/admin/users`, `access`, `audit`, `bin`, `settings` | admin screens; `actions.ts` beside each. Users is a filtered list (`?q=&office=&role=&status=`, `?locked=1` still works) with `?edit=<id>` / `?add=1` opening the side panel (`lib/user-list.ts`) |
| `/admin/offices`, `/admin/offices/[code]` | admin: which features each office sees (`office-features.ts`), `actions.ts` saves; `?scope=city` on `/`, `/reports`, `/records` and `/records/[id]` is the read-only city view for CMO and CAO heads (`city-overview.tsx`, `records/[id]/oversight-view.tsx`) |
| `/admin/analytics` | admin flow analytics ("Record flow", tab of the Dashboard): `admin/analytics/page.tsx`, `charts.tsx` (server-only BarList, OpenLine, PairedColumns, Sparkline, DayColumns); one RPC `rms_admin_flow_analytics` |
| `/security` | "Two-step sign-in" (MFA setup); `/help` redirects to `/account/help` (user help, in the account menu and My settings side list) |
| `/account` + `/account/{display,start,alerts,assistant,date-time,security,activity,help}` | My settings: `layout.tsx` + `account-nav.tsx` (side list), `section-top.tsx`, `save-button.tsx`, `actions.ts` (saves prefs cookie, `changePassword`, `signOutOthers`), `assistant/clear-chat.tsx`, `security/password-form.tsx`; menu card in `components/account-menu.tsx` |

Outside `(app)`: `src/app/login` (demo accounts in a scroll box `all-accounts.tsx`, `try-as.tsx` one-click demo sign-in, help card (`components/help-center.tsx` FAQ search, list folded on /login + `components/contact-admin.tsx` inline form, action in `src/app/contact/actions.ts`; also used on `/account/help`), status pill `components/status-line.tsx` reads `/api/health`, About the developer in `components/public-header.tsx`; `login/forgot` sends `rms_request_password_help`, listed on `/admin/users`; sign-in sets the `rms-signin-note` cookie shown once by `components/signin-note.tsx`, helpers in `lib/signin-extras.ts`), `terms` and `privacy` (static text in `lib/legal.ts`, page in `components/legal-page.tsx`), `mfa`, `track` (public tracking), `survey` (public Client Satisfaction Survey, server form, no client JS),
`developer` (public CV page).

## API: `src/app/api/`

`ai/{intake,search,summary,chat}/route.ts` (all via `runAi`),
`alerts` (bell), `attachments/[id]` (signed, watermarked download; `?thumb=1` thumbnail), `reports/csv`, `reports/satisfaction` (CSV),
`auth/signout`.

## Lib: `src/lib/`

| File | What |
| --- | --- |
| `doc-types.ts` | `matchDocType` (old type names such as "Request / Complaint" map to "Request"), `seriesLabel` (file plan code and series) |
| `session.ts` | `getProfile`, `isCentral`, `getSettings` |
| `role-scope.ts` | pure: `canAudit` (mirror of `rms_is_auditor`), `isAuditOnly` (auditor with no office: audit pages only), `auditorFlag`, `officeFromForm`, `isDpo` (mirror of `rms_is_dpo`), `canRunPersonReport` |
| `access-events.ts` | access log event labels |
| `types.ts`, `labels.ts` | Role/Status/Profile types; labels, `STATUS_ORDER`, `maskName`, dates (`fmtDate`, `fmtDateTime`, `fmtTime` take the person's date format) |
| `workflow.ts` | actions, `allowedActions`, `nextStatus`, `isOverdue`, `isAlreadyReceived`, `primaryAction`, `actionButtons`, `BUTTON_LABEL`, `canAttach` (mirror of `rms_can_attach`; admins get no record actions) |
| `security-hub.ts`, `admin-dashboard.ts`, `flow-analytics.ts` | pure: admin Dashboard parser, attention items, health rows, finding text; `admin-dashboard.ts` (report params, parser, office fold, type ranking, heat grid and scale, CSV data links, trend text); Record flow parser, ranking, ticks, open-pile line, top-N-plus-other, KPI comparison, text helpers |
| `tracking.ts` | pure: `buildStops` (office visits with sent, received, finished, left times), `stages` (5-stage bar), `nextSteps`, `spanText` |
| `history.ts`, `audit-text.ts` | `newestFirst`, `collapseSteps`, `foldMiddle` (history order, citizen progress); `routeText` (audit routing rows), `adminMaskedText` (confidential details hidden from admins) |
| `search.ts` | record search filters → `rms_search_records_v6` (v5 plus `p_sort`; falls back to v5) |
| `account-prefs.ts`, `account-activity.ts` | pure: My settings cookie (`rms-prefs`, display cookies), parsers, landing options, `passwordErrors`; "My recent activity" rows and sentences |
| `prefs-server.ts`, `prefs-client.tsx` | `getDisplay`, `getPrefs`, `savePrefs` (server-only); `PrefsProvider`, `useDateOpts` (client) |
| `boxes.ts`, `dispatch.ts` | pure: box codes, box form checks, history text; send methods, release and delivery form checks, `canRecordDelivery` (mirror of `rms_record_delivery`), logbook parser and CSV rows |
| `transaction-type.ts` | G2C/G2G/G2B codes, labels, `isTxType`, `txLabel` (test `tests/transaction-type.test.ts`) |
| `ai-gate.ts` | `runAi` (reserve budget, cache, demo fallback) |
| `ai.ts`, `deepseek.ts`, `ai-schemas.ts`, `ai-demo.ts` (430 lines), `ai-budget.ts` | AI prompts, client, zod schemas, demo output, cost math |
| `assistant.ts` | records assistant chat (search + answer) |
| `chat-memory.ts` | pure chat history caps, older-turn summary, request trimming |
| `chat-prompts.ts` | assistant greeting, scope line and role-based starter questions |
| `chat-store.ts` | assistant chat kept in sessionStorage per user, wiped at /login |
| `nav-progress.ts` | which link clicks and GET form submits start a page change (top progress bar in `components/nav-progress.tsx`, mounted in the root layout) |
| `nav.ts` | `isActive` (current main link, optional `match` prefixes), `ADMIN_NAV` (the 5 admin header links), `inlineNav` (links go inline in the header only when there are at most 6; else in the Menu sheet) |
| `api.ts` | `apiContext`, `aiError` for routes |
| `i18n/` | `core.ts` (`makeT`), `server.ts` (`getT`), `client.tsx` (`useT`), `fil.ts` (dictionary, grep only) |
| `qr.ts`, `watermark.ts`, `shrink-image.ts`, `image-size.ts` | QR, PDF stamp, image helpers |
| `upload-policy.ts` | pure upload rules: limits, `encodePlan`, duplicate check, thumbnail checks, `matchesMagic` (file signature, QA-093) |
| `session-cookie.ts` | HttpOnly 12 h auth cookies (`hardenCookie`), signed `rms-seen` idle/12 h cookie checked in middleware (QA-089) |
| `same-origin.ts` | `isSameOrigin` for POST-only sign-out (QA-091) |
| `help-faq.ts` | pure: FAQ data, `faqFor` (by role), `searchFaq`, `groupFaq`, `buildFaqGroups` |
| `contact-admin.ts` | pure: contact topics, `validateContact` (masks ID numbers) |
| `ai-redact.ts` | `maskIdNumbers`, `redactRecordForAi`, `redactText`: names, contacts, ID numbers out before AI (QA-099) |
| `compress-upload.ts`, `pdf-first-page.ts` | client only: hash, compress before upload, thumbnail (PDF page 1) |
| `save-attachment.ts` | server: validate, hash, dedupe, upload, insert, clean up (used by register and attach) |
| `arta.ts` | ARTA classes, PH working-day calendar, `addWorkingDays`, `artaProgress`; authoritative for due dates |
| `reply-to.ts`, `alerts.ts` | `parseReplyTo`; bell payload `parseAlerts`, `badgeText` |
| `assign.ts` | `canAssign` (head of the holding office or records desk; mirror of `rms_routes_guard_insert`), `assignableStaff`, `assignmentEvents` (history: assigned / cleared) |
| `needs-action.ts` | `sortNeedsAction` (dashboard "Waiting in my office" order: late, due soon, forwarded, urgent, newest) |
| `copy-request.ts` | `parseCopyForm`, `dpoTag`, `canDecide` (CLO head), `canRelease` (mirrors `rms_copy_decide` / `rms_copy_release`) |
| `satisfaction.ts`, `complaint.ts`, `csv.ts` | survey parsing and report maths, 72-hour complaint clock and channels, CSV cells |
| `eml.ts` | `.eml` intake: `looksLikeEml`, `emlToFields`, `pickAttachments`; `parseEml` loads `postal-mime` lazily, browser only (never on the server) |
| `step-times.ts` | standard minutes per step, `stepKind`, `officeMinutesBetween` (office hours, holidays skipped), `slowSteps` ("Slow" flags in the history) |
| `due.ts`, `retention.ts`, `safe-next.ts` | due dates, retention rules, safe redirects |
| `reports.ts`, `fetch-pages.ts` | report date bounds, bar merging, RPC result parsers, `onTimeSummary`; `fetchPages` (pages past the 1000-row PostgREST cap) |
| `list-size.ts`, `map-tally.ts` | `listSize` (the `?n=` list size, steps of the default, capped); `tallyBarangays` (per-barangay counts for the map) |
| `back-link.ts` | `listQuery`, `recordsBackHref` (record page "Back to search results" keeps the list filters; always a /records path) |
| `office-features.ts` | pure: feature keys, labels, RECOMMENDED per office (mirror of migration 0200), `hasFeature`, `canWindowIntake`, `isOversight`, `isRecordsDesk`, `startScreen`, `isHrmoCss`, `parseFeatureForm` |
| `records-desk.ts` | pure: start screen buckets (desk: late by office, due today/this week, ready to send out, not in a box; window: `windowQueue`; head: `needsDecision`, `lateHere`, `headHint`), `countText`, saved views and tab matching, `adminRecordTabs` (admin Records row: All, Late, Bin) |
| `charter.ts`, `reference-no.ts` | pure: Charter service helpers (`splitCatalog`, `topServices`, `prefillFromService`, `stepsView`, `canMarkStep`, `canUndoStep`); `cleanRefNo` |
| `register-desk.ts` | pure: records desk register form (`routeFile`, `filingSummary`, `errorItems`, `serverErrorField`) |
| `oversight.ts` | pure: parsers for the city-view RPCs, `maskedSubject` |
| `settings-diff.ts` | `changedSettings` (which admin settings actually changed) |
| `user-list.ts`, `demo-accounts.ts` | admin user list filters and status; the sign-in page demo accounts by office (`?email=` prefill) |

`src/components/`: account-menu (My account card: Language, Text size, High contrast, My settings links, Sign out), segmented and display-controls (the switches), alert-bell, badges, brand, icons (inline Lucide SVGs), nav-links (header links, Menu button and sheet, HeaderScrollState for the scroll shadow), section-tabs (Dashboard, People and Logs tab rows), stat-strip (summary numbers, optional sparkline and trend), reports-nav (links between report pages), tab-nav (one tab style), lang-toggle, idle-logout,
scan-qr-button, rich, due-calendar, barangay-map, use-upload-prep (compress + thumbnail hook), use-exclusive-panel (header panels close each other).

## Database: `supabase/`

Tables: rms_profiles, rms_offices, rms_document_types, rms_records,
rms_routes, rms_attachments, rms_audit_log, rms_access_log, rms_settings,
rms_satisfaction, rms_copy_requests, rms_boxes, rms_dispatches, rms_counters, rms_barangays, rms_track_attempts, rms_ai_usage, rms_ai_cache,
rms_services (Citizen's Charter catalog, read-only), rms_private_config, rms_audit_known_forks, rms_seed_records (seed tag,
server-only).

Functions are redefined in later migrations. **Latest definition** lives in:

| Migration | Functions |
| --- | --- |
| `20261120000100_rms_schema` | tables, RLS base, `rms_records_after_insert`, `rms_touch_updated_at` |
| `20261120000200_rms_search_ai_admin` | `rms_search_records` (first version) |
| `20261120000400_rms_security` | `rms_my_role`, `rms_my_office`, `rms_can_view`, soft delete/restore, login lockout, access log, `rms_person_access_report`, `rms_setting` |
| `20261121000100_rms_pentest_fixes` | guard triggers (records guards moved on to 20261125000500; the attachments and routes guards moved on too), `rms_can_attach` (moved on to 20261124000300), `rms_log_event` (moved on to 20261129000300) |
| `20261121000200_rms_public_tracking` | `rms_new_track_code` |
| `20261122000200_rms_qa_wave2` | `rms_search_records`, `rms_public_track`, audit hash function, `rms_today`, `rms_record_bin_history` |
| `20261122000300_rms_ai_budget_scan` | `rms_audit` (audit trigger), `rms_ai_cap`, `rms_ai_spend_summary`, `rms_ai_cache_get` |
| `20261123000100_rms_qa_nov23` | `rms_verify_audit_chain`, `rms_from_app`, `rms_ai_spent`, `rms_ai_reserve`, `rms_ai_finalize`, `rms_ai_cache_put`, `rms_client_ip`, `rms_admin_create_user`, `rms_lock_record`, `rms_routes_guard_insert` (moved on to 20261124000500) |
| `20261123000200_rms_volume_indexes` | `rms_audit_chain` (fast tip lookup), audit/access log indexes, audit hash functions marked parallel safe |
| `20261123000300_rms_legacy_import` | `rms_legacy_import`, `rms_records_before_insert`, `rms_records_set_search`, `rms_routes_apply` (moved on to 20261124000500), owner-only `rms_seed_demo`, `rms_seed_demo_access` |
| `20261123000400_rms_rls_speed` | `rms_my_routed_records`; latest `rms_records_select` and `rms_routes_select` policies (set-based, same visibility as `rms_can_view`) |
| `20261123000500_rms_report_totals` | `rms_report_summary` (moved on to 20261124000400), `rms_report_offices`, `rms_report_retention`, `rms_dashboard_totals` (security invoker, totals only; used by Reports and the dashboard cards) |
| `20261123000600_rms_attachment_compression` | attachment `sha256`, `original_sha256`, `original_size_bytes`, `thumb_path`; `rms_attachments_guard_insert` (moved on to 20261124000300), `rms_storage_is_orphan`, `rms_storage_delete_orphan` policy |
| `20261124000100_rms_arta_replies_alerts` | `rms_records.arta_class`, `rms_records.in_reply_to`; `rms_records_guard_insert` (moved on to 20261124000300, then 20261125000500), `rms_records_guard_update` (moved on to 20261125000100, then 20261125000500); `rms_my_alerts` (bell); `rms_report_on_time` |
| `20261124000200_rms_audit_check_fast` | `rms_audit_checkpoint` table, `rms_audit_row_ok`, `rms_verify_audit_chain` (latest; incremental checkpoint + rotating scrub), `rms_audit_check_info` |
| `20261124000300_rms_admin_hub` | `rms_records_guard_insert` (moved on to 20261124000500), `rms_routes_guard_insert` (moved on to 20261124000500), `rms_attachments_guard_insert`, `rms_can_attach` (latest; admin cannot register, route or attach), `rms_after_hours`, `rms_admin_security_summary`, `rms_admin_flow_analytics` |
| `20261124000400_rms_charter_offices` | `rms_search_records_v2` (kept for the previous app; v3 in 20261125000100; `rms_search_records` kept too), `rms_report_summary` (latest, adds `by_tx`), `rms_records.transaction_type`, the 22 charter offices upserted by code, demo Records Officer moved to CGSO |
| `20261124000500_rms_assignee` | `rms_records.assigned_to`/`assigned_at` (FK to profiles), `rms_routes.assigned_to` (no FK on purpose); latest `rms_records_guard_insert` (clears the assignee on insert), latest `rms_routes_guard_insert` (assign step: head of holding office or records desk only), `rms_routes_apply` (sets or clears the assignee), `rms_records_guard_update` (moved on to 20261125000100) |
| `20261124000600_rms_satisfaction` | `rms_satisfaction` (no anon access), `rms_track_attempts.kind`, `rms_survey_check`, `rms_survey_submit` (anon RPCs, rate limited), `rms_report_satisfaction`, document type Complaint |
| `20261124000700_rms_copy_requests` | `rms_copy_requests` (insert: records desk only; no update policy), `rms_copy_requests_guard_insert` (DPO need from the source record), `rms_copy_decide` (CLO head only), `rms_copy_release`, document type Request for copy |
| `20261124000800_rms_step_times` | settings key `step_minutes`, `rms_set_step_minutes` (moved on to 20261125000100; records officer only), `rms_settings_guard_step_minutes` (trigger: nobody else writes the key) |
| `20261125000100_rms_boxes_dispatch` | `rms_boxes` (records desk writes, staff read, admin none), `rms_boxes_guard`, `rms_records.box_id`, `rms_set_record_box` (any status, logged in history), `rms_box_list`, `rms_search_records_v3` (v4 in 20261125000500), `rms_dispatches` (written only by RPCs), `rms_release_record`, `rms_record_delivery`, `rms_report_released`; `rms_records_guard_update` (moved on to 20261125000500; box_id, QA-049 admin edits only confidentiality) and latest `rms_set_step_minutes` (QA-050) |
| `20261125000200_rms_office_features` | `rms_offices.features`, `ref_label`, `rms_profiles.window_intake`, `rms_office_has`, `rms_can_window_intake`, `rms_is_oversight`, `rms_is_hrmo_css`, document type Report |
| `20261125000300_rms_services` | `rms_services` (RLS read for signed-in users, audit trigger) |
| `20261125000400_rms_charter_services_data` | generated by `supabase/tools/gen_charter_services.py` from `supabase/tools/charter-services.json`: the 228 services |
| `20261125000500_rms_office_window` | records `intake_window`, `reference_no`, `reference_label`, `service_id`, `service_steps`; window insert policy; latest `rms_records_guard_insert` and `rms_records_guard_update`; `rms_service_snapshot`, `rms_mark_charter_step` (moved on to 20261125000800), `rms_search_records_v4` (v5 in 20261125000900), `rms_service_counts`, `rms_report_window_counts` |
| `20261125000600_rms_city_views` | HRMO satisfaction policy, `rms_css_status`, `rms_oversight_overview`, `rms_oversight_records`, `rms_oversight_record` |
| `20261125000700_rms_file_plan` | `rms_document_types.series_code`/`series_title` (city file plan, not NAP item numbers), "Request / Complaint" renamed "Request", `rms_seed_demo` uses the new name |
| `20261125000800_rms_charter_step_role_fix` | latest `rms_mark_charter_step` (role check fails closed on an unassigned record) |
| `20261125000900_rms_search_v5` | `rms_search_records_v5` (records list: open, here, priority filtered in SQL; QA-030; latest in 20261126000100) |
| `20261126000100_rms_qa_nov26_privacy_search` | latest `rms_search_records_v5` (text inputs capped, QA-078); `rms_admin_user_signins`; column-level SELECT on `rms_profiles` hides `last_login_at`, `failed_attempts` from non-admins (QA-077) |
| `20261126000200_rms_qa_nov26_auth_storage` | Storage select/insert need the server proxy key (no direct downloads, QA-088); `rms_login_tickets` + `rms_login_check` issues a ticket; Auth hook `rms_auth_token_hook` (enable in dashboard, QA-087); latest `rms_my_role` (session must exist, under `session_max_hours`, QA-094) |
| `20261126000300_rms_qa_nov26_privacy_audit` | applied 2026-11-26: `rms_profiles.is_auditor` + `rms_is_auditor` (QA-097), privacy request doc type (QA-098), `rms_log_access_many` + latest `rms_person_access_report` (QA-100) |
| `20261126000400_rms_qa095_need_to_know` | applied 2026-11-26: public records only for involved offices (QA-095) |
| `20261126000500_rms_signin_extras` | applied 2026-11-26: `rms_password_help` (admin-read, append-only, audit) + `rms_request_password_help` (anon, rate-limited) + `rms_password_help_done`; `rms_my_signin_info` (last sign-in, new IP, earlier browsers) |
| `20261126000600_rms_admin_confidential_mask` | applied 2026-11-26: latest `rms_can_view` and `rms_records_select` (admin sees no confidential records), `rms_admin_bin` (Bin, confidential subjects hidden), `rms_record_id_by_tracking` (access history record filter), `rms_person_access_report` (moved on to 20261129000100) |
| `20261129000100_rms_dpo_person_report` | `rms_is_dpo`, latest `rms_person_access_report` (DPO may run it, sees confidential subjects) |
| `20261129000200_rms_audit_masked` | `rms_audit_touches_confidential`, latest `rms_audit_select` (admin cannot read audit entries of confidential records), `rms_audit_entries` (Audit log page; masked for admin) |
| `20261129000300_rms_account_prefs` | applied 2026-11-29: `rms_my_alerts_v2` (bell with due-soon days), `rms_search_records_v6` (`p_sort`), `rms_my_activity` (own sign-ins and actions), latest `rms_log_event` (adds `password_changed`, `signout_others`), index on `rms_audit_log (actor_id, created_at desc)` |
| `20261129000500_rms_admin_dashboard_daily` | `rms_admin_dashboard_daily` (admin Dashboard daily counts, security definer, counts only) |
| `20261129000400_rms_admin_messages` | applied 2026-11-30: `rms_admin_messages` (admin-read, guard + audit triggers), `rms_send_admin_message` (anyone, validated, rate-limited), `rms_admin_message_done` |
| `20261130000100_rms_admin_dashboard_report` | `rms_admin_dashboard_report` (admin Dashboard Records report, security definer, counts only), `rms_routes_created_at_idx`, `rms_routes_finished_idx`; `rms_admin_dashboard_daily` is kept but no longer called |

Seeds: `seed.sql` (offices, types, demo users), `seed_more.sql`,
`seed_batch3.sql` (generated by `tools/gen_*.py`; large, grep only), `seed_departments.sql` (29 demo accounts and sample window records, batch `dept-2026-11`, run as owner after the migrations).
`seed_auditor.sql` (demo auditor `auditor@`, no office; clears the flag on the planning viewer).
`supabase/seed_volume.sql`: runner for the volume seed (owner-only, one call
per month, with size/verify/EXPLAIN checks).
SQL tests: `supabase/tests/{access_rules,pentest_rules}.sql`.

## Tests: `tests/`

One Vitest file per lib module (`workflow`, `qr`, `deepseek`, `ai-budget`,
`retention`, `safe-next`, `watermark`, ...). No UI tests.

## Resilience

| Path | What |
| --- | --- |
| `src/lib/health.ts`, `src/app/api/health/route.ts` | `/api/health` (public, no cookies; calls `rms_today`); test `tests/health.test.ts` |
| `scripts/backup/` | `lib.sh` (helpers), `backup.sh`, `restore-drill.sh`, `audit-check.sh`, `pull-to-d-drive.ps1` |
| `.github/workflows/` | `backup`, `restore-drill`, `audit-check`, `uptime`, `ci`, `codeql`; `.github/dependabot.yml` |
| `docs/` | `backups.md`, `restore-drill.md`, `recovery-runbook.md`, `paper-fallback.md` |

Design: `docs/design/` (principles, checklist), `scripts/design-check/check.mjs`
(`npm run design-check`, axe-core + house checks), `.claude/agents/designer.md`.
QA: `docs/qa-checks.md` (one owner per check; tester groups).

Secret-dependent jobs skip (exit 0) when their GitHub secrets are missing.

## Docs: `docs/`

`system-analysis.md` (use cases, ERD), `user-manual.md`, `email-intake.md` (future Cloudflare Email Routing intake), `turnover-guide.md`,
`security-test-report.md`, `demo-video-script.md`, `role-access-review.md` (what each role reaches, 2026-11-26). Read only when the task is
about them.

