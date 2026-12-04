import { describe, expect, it } from "vitest";
import { parseOrigins } from "../src/config/origins.js";

describe("parseOrigins", () => {
  it("parses a comma-separated allow-list and trims each entry", () => {
    expect(parseOrigins("http://localhost:5173, http://192.168.1.50:5173")).toEqual([
      "http://localhost:5173",
      "http://192.168.1.50:5173",
    ]);
  });

  it("removes trailing slashes and drops empty entries", () => {
    expect(parseOrigins(" http://localhost:5173/ , ,http://127.0.0.1:5173/ ")).toEqual([
      "http://localhost:5173",
      "http://127.0.0.1:5173",
    ]);
  });

  it("de-duplicates origins without changing order", () => {
    expect(parseOrigins("http://localhost:5173,http://localhost:5173,http://10.0.0.5:5173")).toEqual([
      "http://localhost:5173",
      "http://10.0.0.5:5173",
    ]);
  });

  it("refuses a wildcard so CORS can never be opened globally", () => {
    expect(() => parseOrigins("http://localhost:5173,*")).toThrow(/explicit allow-list/);
  });
});
