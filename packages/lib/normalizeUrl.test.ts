import { describe, expect, it } from "vitest";
import { normalizeUrlForDuplicateCheck } from "./normalizeUrl";

describe("normalizeUrlForDuplicateCheck", () => {
  it("ignores the casing of the scheme and the host", () => {
    expect(normalizeUrlForDuplicateCheck("HTTPS://Example.COM/page")).toBe(
      normalizeUrlForDuplicateCheck("https://example.com/page")
    );
  });

  it("treats www and non-www hosts as the same link", () => {
    expect(normalizeUrlForDuplicateCheck("https://www.example.com/page")).toBe(
      normalizeUrlForDuplicateCheck("https://example.com/page")
    );
  });

  it("ignores a trailing slash", () => {
    expect(normalizeUrlForDuplicateCheck("https://example.com/page/")).toBe(
      normalizeUrlForDuplicateCheck("https://example.com/page")
    );
  });

  it("ignores surrounding whitespace", () => {
    expect(normalizeUrlForDuplicateCheck("  https://example.com  ")).toBe(
      normalizeUrlForDuplicateCheck("https://example.com")
    );
  });

  it("keeps paths and queries case sensitive", () => {
    expect(normalizeUrlForDuplicateCheck("https://example.com/AbC")).not.toBe(
      normalizeUrlForDuplicateCheck("https://example.com/abc")
    );
    expect(
      normalizeUrlForDuplicateCheck("https://example.com/?q=AbC")
    ).not.toBe(normalizeUrlForDuplicateCheck("https://example.com/?q=abc"));
  });

  it("falls back to trimming for malformed URLs", () => {
    expect(normalizeUrlForDuplicateCheck("  not a url/  ")).toBe("not a url");
    expect(normalizeUrlForDuplicateCheck("")).toBe("");
  });
});
