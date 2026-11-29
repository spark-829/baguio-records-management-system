import { describe, expect, it } from "vitest";
import { auditorFlag, canAudit, canRunPersonReport, hasCalendar, isAuditOnly, isDpo, officeFromForm } from "../src/lib/role-scope";

const OFFICE = "6f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f";

describe("canAudit", () => {
  it("lets administrators and flagged viewers read the audit trail", () => {
    expect(canAudit({ role: "admin" })).toBe(true);
    expect(canAudit({ role: "viewer", is_auditor: true })).toBe(true);
  });
  it("keeps plain viewers and every other role out", () => {
    expect(canAudit({ role: "viewer" })).toBe(false);
    expect(canAudit({ role: "viewer", is_auditor: false, office_id: OFFICE })).toBe(false);
    for (const role of ["records_officer", "dept_head", "staff"] as const) expect(canAudit({ role, is_auditor: true })).toBe(false);
  });
});

describe("isAuditOnly", () => {
  it("is true only for a flagged viewer without an office", () => {
    expect(isAuditOnly({ role: "viewer", is_auditor: true, office_id: null })).toBe(true);
    expect(isAuditOnly({ role: "viewer", is_auditor: true, office_id: OFFICE })).toBe(false);
    expect(isAuditOnly({ role: "viewer", is_auditor: false, office_id: null })).toBe(false);
    expect(isAuditOnly({ role: "admin", is_auditor: true, office_id: null })).toBe(false);
  });
});

describe("auditorFlag", () => {
  it("drops the flag when the role is not Viewer", () => {
    expect(auditorFlag("viewer", true)).toBe(true);
    expect(auditorFlag("viewer", false)).toBe(false);
    expect(auditorFlag("staff", true)).toBe(false);
  });
});

describe("officeFromForm", () => {
  it("turns an empty or odd value into no office", () => {
    expect(officeFromForm(OFFICE)).toBe(OFFICE);
    expect(officeFromForm("")).toBeNull();
    expect(officeFromForm(null)).toBeNull();
    expect(officeFromForm("x; drop")).toBeNull();
  });
});

describe("hasCalendar", () => {
  it("is for the people who handle due dates", () => {
    for (const role of ["records_officer", "dept_head", "staff"] as const) expect(hasCalendar({ role })).toBe(true);
  });
  it("is not for administrators, viewers or auditors", () => {
    expect(hasCalendar({ role: "admin" })).toBe(false);
    expect(hasCalendar({ role: "viewer" })).toBe(false);
    expect(hasCalendar({ role: "viewer", is_auditor: true, office_id: null })).toBe(false);
  });
});

describe("isDpo / canRunPersonReport", () => {
  it("treats only the City Legal head as the DPO", () => {
    expect(isDpo({ role: "dept_head", office: { code: "CLO" } })).toBe(true);
    expect(isDpo({ role: "staff", office: { code: "CLO" } })).toBe(false);
    expect(isDpo({ role: "dept_head", office: { code: "CPDO" } })).toBe(false);
    expect(isDpo({ role: "dept_head", office: null })).toBe(false);
  });
  it("lets admins, auditors and the DPO run the person report, nobody else", () => {
    expect(canRunPersonReport({ role: "admin" })).toBe(true);
    expect(canRunPersonReport({ role: "viewer", is_auditor: true })).toBe(true);
    expect(canRunPersonReport({ role: "dept_head", office: { code: "CLO" } })).toBe(true);
    expect(canRunPersonReport({ role: "dept_head", office: { code: "HRMO" } })).toBe(false);
    expect(canRunPersonReport({ role: "records_officer", office: { code: "CLO" } })).toBe(false);
    expect(canRunPersonReport({ role: "viewer", office: { code: "CLO" } })).toBe(false);
  });
});
