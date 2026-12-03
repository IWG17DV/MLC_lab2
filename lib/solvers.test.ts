import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateSystem,
  hasStrictDiagonalDominance,
  parseSystemFile,
  residualNorm,
  solveGauss,
  solveIterative,
  solve,
  validateSystem,
} from "./solvers.ts";

describe("система варіанта 9", () => {
  it("генерує тридіагональну систему з відомим розв’язком", () => {
    const system = generateSystem(5, 1);
    assert.equal(system.A.length, 5);
    assert.deepEqual(system.A[0], [2, -1, 0, 0, 0]);
    assert.ok(Math.abs(system.exact![0] - Math.sin(1)) < 1e-12);
    assert.equal(hasStrictDiagonalDominance(system.A), true);
    assert.ok(residualNorm(system.A, system.exact!, system.b) < 1e-14);
  });

  it("залишає строгу діагональну перевагу для d = 0,1", () => {
    assert.equal(hasStrictDiagonalDominance(generateSystem(20, 0.1).A), true);
  });
});

describe("методи розв’язання", () => {
  it("метод Гаусса переставляє рядки, коли перший pivot дорівнює нулю", () => {
    const result = solveGauss({ A: [[0, 1], [1, 1]], b: [1, 2], exact: [1, 1] });
    assert.ok(Math.abs(result.x[0] - 1) < 1e-12);
    assert.ok(Math.abs(result.x[1] - 1) < 1e-12);
    assert.equal(result.trace.some((frame) => frame.label.includes("Перестановка")), true);
  });

  it("методи Якобі та Зейделя досягають заданої нев’язки", () => {
    const system = generateSystem(5, 1);
    for (const method of ["jacobi", "seidel"] as const) {
      const result = solveIterative(system, method, 1e-10, 20000, false);
      assert.equal(result.converged, true);
      assert.ok(result.residual <= 1e-10);
      assert.ok(result.error! < 1e-9);
    }
  });

  it("відхиляє ліміт ітерацій менший за 20 000", () => {
    assert.throws(() => solveIterative(generateSystem(5, 1), "jacobi", 1e-8, 100), /20 000/);
    assert.throws(() => solve(generateSystem(5, 1), "gauss", 1e-8, 100), /20 000/);
    assert.throws(() => solve(generateSystem(5, 1), "gauss", 0, 20000), /ε/);
  });

  it("повідомляє про сингулярну матрицю", () => {
    assert.throws(() => solveGauss({ A: [[1, 2], [2, 4]], b: [1, 2] }), /вироджена/);
  });
});

describe("перевірка введених систем", () => {
  it("читає CSV з розширеною матрицею", () => {
    assert.deepEqual(parseSystemFile("2,-1,1\n-1,2,1", "system.csv"), {
      A: [[2, -1], [-1, 2]],
      b: [1, 1],
    });
  });

  it("відхиляє неквадратну матрицю та нечислові дані", () => {
    assert.throws(() => validateSystem({ A: [[1, 2]], b: [1] }), /квадратною/);
    assert.throws(() => validateSystem({ A: [[Number.NaN]], b: [1] }), /скінченними/);
  });
});
