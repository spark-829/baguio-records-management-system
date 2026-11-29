// Pure role checks shared by the layout, pages and tests (no server imports).
import type { Role } from "./types";

type Who = { role: Role; is_auditor?: boolean | null; office_id?: string | null };

/** Administrators, and Viewer accounts flagged as auditors, may read the audit trail and access history (QA-097). Mirror of rms_is_auditor(). */
export function canAudit(p: Who): boolean {
  return p.role === "admin" || (p.role === "viewer" && p.is_auditor === true);
}

/** An auditor with no office (for example a COA resident auditor): their work is the audit trail only, so they get the audit pages and nothing else. */
export function isAuditOnly(p: Who): boolean {
  return p.role === "viewer" && p.is_auditor === true && !p.office_id;
}

/** The auditor flag only sticks on Viewer accounts (the database refuses it on any other role). */
export function auditorFlag(role: string, checked: boolean): boolean {
  return role === "viewer" && checked;
}

/** Office field from the admin form: an empty choice means no office (auditors and administrators). */
export function officeFromForm(value: FormDataEntryValue | null): string | null {
  const v = typeof value === "string" ? value.trim() : "";
  return /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}

/** Who gets the Calendar page: the people who work records against due dates (records desk, office heads, staff).
 * Viewers only read, administrators run security and analytics, and office-less auditors only see the audit trail. */
export function hasCalendar(p: Who): boolean {
  return p.role === "records_officer" || p.role === "dept_head" || p.role === "staff";
}

/** Data Privacy Officer: the head of the City Legal Office (mirror of rms_is_dpo()). */
export function isDpo(p: { role: Role; office?: { code?: string | null } | null }): boolean {
  return p.role === "dept_head" && p.office?.code === "CLO";
}

/** Who may run "who viewed this person's records" (Data Privacy Act requests): admins, auditors and the DPO. */
export function canRunPersonReport(p: Who & { office?: { code?: string | null } | null }): boolean {
  return canAudit(p) || isDpo(p);
}
