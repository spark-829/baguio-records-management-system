import { describe, expect, it } from "vitest";
import { FAQ, FAQ_GROUPS, buildFaqGroups, faqFor, groupFaq, searchFaq } from "../src/lib/help-faq";

const ids = (r: Parameters<typeof faqFor>[0]) => faqFor(r).map((i) => i.id);

describe("faqFor", () => {
  it("public list has no signed-in-only items", () => {
    expect(faqFor({ signedIn: false }).some((i) => i.signedInOnly)).toBe(false);
  });
  it("viewer gets viewer but not wrong or assign", () => {
    const v = ids({ signedIn: true, role: "viewer" });
    expect(v).toContain("viewer");
    expect(v).not.toContain("wrong");
    expect(v).not.toContain("assign");
  });
  it("admin gets inbox; dept_head gets assign", () => {
    expect(ids({ signedIn: true, role: "admin" })).toContain("inbox");
    expect(ids({ signedIn: true, role: "dept_head" })).toContain("assign");
    expect(ids({ signedIn: true, role: "staff" })).not.toContain("inbox");
  });
  it("every item has a unique id and a known group", () => {
    expect(new Set(FAQ.map((i) => i.id)).size).toBe(FAQ.length);
    const keys = FAQ_GROUPS.map((g) => g.key);
    for (const i of FAQ) expect(keys).toContain(i.group);
  });
});

describe("searchFaq", () => {
  const items = [
    { q: "I forgot my password", a: "Press the button" },
    { q: "Why locked?", a: "Too many tries" },
    { q: "Señor", a: "x" },
  ];
  it("matches across q and a, needs all words", () => {
    expect(searchFaq(items, "button forgot")).toHaveLength(1);
    expect(searchFaq(items, "button tries")).toHaveLength(0);
  });
  it("ignores case and accents but not typos", () => {
    expect(searchFaq(items, "PASSWORD")).toHaveLength(1);
    expect(searchFaq(items, "pasword")).toHaveLength(0);
    expect(searchFaq(items, "senor")).toHaveLength(1);
  });
  it("blank query returns all", () => {
    expect(searchFaq(items, "   ")).toBe(items);
  });
});

describe("groupFaq", () => {
  it("keeps the given order and drops empty groups", () => {
    const items = [{ group: "b", n: 1 }, { group: "a", n: 2 }, { group: "b", n: 3 }];
    const g = groupFaq(items, ["a", "c", "b"]);
    expect(g.map((x) => x.group)).toEqual(["a", "b"]);
    expect(g[1].items.map((i) => i.n)).toEqual([1, 3]);
  });
});

describe("buildFaqGroups", () => {
  it("translates and fills vars", () => {
    const g = buildFaqGroups(faqFor({ signedIn: false }), (s, v) => (v ? Object.entries(v).reduce((a, [k, x]) => a.split(`{${k}}`).join(String(x)), s) : s));
    const locked = g.flatMap((x) => x.items).find((i) => i.id === "locked");
    expect(locked?.a).toContain("After 5 wrong passwords");
    expect(g[0].label).toBe("Signing in");
  });
});
