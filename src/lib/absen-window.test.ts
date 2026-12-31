import { describe, expect, it } from "vitest";
import { windowProblem } from "./absen";

const m = (h: number, min = 0) => h * 60 + min;

describe("shift window", () => {
  it("opens clock in 30 min before start until the shift ends", () => {
    expect(windowProblem("in", "pagi", m(6, 29))).toMatch(/06\.30/);
    expect(windowProblem("in", "pagi", m(6, 30))).toBeNull();
    expect(windowProblem("in", "pagi", m(15))).toBeNull();
    expect(windowProblem("in", "pagi", m(15, 1))).toMatch(/sudah selesai/);
    expect(windowProblem("in", "malam", m(13, 59))).toMatch(/14\.00/);
    expect(windowProblem("in", "malam", m(14))).toBeNull();
  });
  it("allows clock out until 60 min after the shift ends", () => {
    expect(windowProblem("out", "malam", m(23, 30))).toBeNull();
    expect(windowProblem("out", "malam", m(23, 31))).toMatch(/23\.30/);
    expect(windowProblem("out", "pagi", m(16, 1))).toMatch(/16\.00|admin/);
  });
});
