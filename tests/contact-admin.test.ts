import { describe, expect, it } from "vitest";
import { MESSAGE_MAX, validateContact } from "../src/lib/contact-admin";

const base = { topic: "signin", message: "I cannot sign in at all" };

describe("validateContact", () => {
  it("signed in needs only topic and message", () => {
    const r = validateContact({ ...base, name: "x", replyTo: "y" }, true);
    expect(r).toEqual({ ok: true, value: { name: null, replyTo: null, topic: "signin", message: base.message, page: null } });
  });
  it("anonymous needs name and reply contact", () => {
    const r = validateContact(base, false);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.name).toBe("Enter your name.");
      expect(r.errors.replyTo).toBe("Enter an email or mobile number so the administrator can answer you.");
    }
    expect(validateContact({ ...base, name: "Ana", replyTo: "ana@x.ph" }, false).ok).toBe(true);
  });
  it("rejects unknown topic, short and long message, long name", () => {
    const bad = validateContact({ topic: "zzz", message: "abc", name: "A".repeat(101), replyTo: "ana@x.ph" }, false);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.topic).toBe("Choose what your message is about.");
      expect(bad.errors.message).toBe("Write your message (at least 5 characters).");
      expect(bad.errors.name).toBe("Keep your name under 100 characters.");
    }
    const long = validateContact({ ...base, message: "a".repeat(MESSAGE_MAX + 1) }, true);
    expect(long.ok === false && long.errors.message).toBe("Keep the message under {n} characters.");
    expect(validateContact({ ...base, message: "a".repeat(MESSAGE_MAX) }, true).ok).toBe(true);
  });
  it("keeps only known pages", () => {
    const page = (p: string) => { const r = validateContact({ ...base, page: p }, true); return r.ok ? r.value.page : "bad"; };
    expect(page("/login")).toBe("/login");
    expect(page("/help")).toBe("/help");
    expect(page("/evil")).toBeNull();
  });
  it("masks ID numbers, keeps tracking numbers, trims", () => {
    const r = validateContact({ ...base, message: "  TIN 123-456-789-000 and IN-2026-0037  " }, true);
    expect(r.ok && r.value.message).toBe("TIN [number] and IN-2026-0037");
  });
});
