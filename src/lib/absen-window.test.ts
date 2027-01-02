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
  it("allows clock out until 6 hours after the shift ends, past midnight for malam", () => {
    expect(windowProblem("out", "malam", m(23, 30))).toBeNull();
    expect(windowProblem("out", "malam", m(28, 30))).toBeNull();
    expect(windowProblem("out", "malam", m(28, 31))).toMatch(/04\.30/);
    expect(windowProblem("out", "pagi", m(21))).toBeNull();
    expect(windowProblem("out", "pagi", m(21, 1))).toMatch(/21\.00/);
  });
});
