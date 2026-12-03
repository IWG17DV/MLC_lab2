export type MatrixSystem = { A: number[][]; b: number[]; exact?: number[] };
export type MethodName = "gauss" | "jacobi" | "seidel";
export type TraceFrame = {
  label: string;
  matrix?: number[][];
  pivot?: [number, number];
  x?: number[];
  iteration?: number;
};
export type SolveResult = {
  x: number[];
  iterations: number;
  residual: number;
  error?: number;
  converged: boolean;
  history: number[];
  trace: TraceFrame[];
};

const norm2 = (values: number[]) =>
  Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));

export function residualVector(A: number[][], x: number[], b: number[]) {
  return A.map((row, i) => row.reduce((sum, value, j) => sum + value * x[j], 0) - b[i]);
}

export function residualNorm(A: number[][], x: number[], b: number[]) {
  return norm2(residualVector(A, x, b));
}

export function errorNorm(x: number[], exact: number[]) {
  return norm2(x.map((value, i) => value - exact[i]));
}

export function validateSystem(system: MatrixSystem) {
  const { A, b } = system;
  if (!Array.isArray(A) || A.length === 0 || !Array.isArray(b) || A.length !== b.length) {
    throw new Error("Матриця A та вектор b мають бути непорожніми й узгодженими за розмірністю.");
  }
  const n = A.length;
  if (A.some((row) => !Array.isArray(row) || row.length !== n)) {
    throw new Error("Матриця A має бути квадратною.");
  }
  if (A.some((row) => row.some((value) => !Number.isFinite(value))) || b.some((value) => !Number.isFinite(value))) {
    throw new Error("Усі елементи A та b мають бути скінченними числами.");
  }
  if (system.exact && (system.exact.length !== n || system.exact.some((value) => !Number.isFinite(value)))) {
    throw new Error("Точний розв’язок має містити n скінченних чисел.");
  }
}

export function hasStrictDiagonalDominance(A: number[][]) {
  return A.every((row, i) => Math.abs(row[i]) > row.reduce((sum, value, j) => sum + (i === j ? 0 : Math.abs(value)), 0));
}

function matrixSnapshot(A: number[][], b: number[][]) {
  return A.map((row, i) => [...row, b[i][0]]);
}

export function solveGauss(system: MatrixSystem, withTrace = true): SolveResult {
  validateSystem(system);
  const A = system.A.map((row) => [...row]);
  const b = system.b.map((value) => [value]);
  const n = A.length;
  const trace: TraceFrame[] = [];
  const scale = Math.max(...A.flat().map(Math.abs));
  const threshold = Number.EPSILON * scale * n * 16;
  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    for (let i = k + 1; i < n; i++) {
      if (Math.abs(A[i][k]) > Math.abs(A[pivotRow][k])) pivotRow = i;
    }
    if (Math.abs(A[pivotRow][k]) <= threshold) {
      throw new Error(`Матриця вироджена або чисельно нестійка: опорний елемент у стовпці ${k + 1} близький до нуля.`);
    }
    if (pivotRow !== k) {
      [A[k], A[pivotRow]] = [A[pivotRow], A[k]];
      [b[k], b[pivotRow]] = [b[pivotRow], b[k]];
      if (withTrace) trace.push({ label: `Перестановка рядків ${k + 1} ↔ ${pivotRow + 1}`, matrix: matrixSnapshot(A, b), pivot: [k, k] });
    }
    if (withTrace) trace.push({ label: `Обрано головний елемент (${k + 1}, ${k + 1})`, matrix: matrixSnapshot(A, b), pivot: [k, k] });
    for (let i = k + 1; i < n; i++) {
      const factor = A[i][k] / A[k][k];
      A[i][k] = 0;
      for (let j = k + 1; j < n; j++) A[i][j] -= factor * A[k][j];
      b[i][0] -= factor * b[k][0];
      if (withTrace) trace.push({ label: `Занулення a${i + 1},${k + 1}`, matrix: matrixSnapshot(A, b), pivot: [k, k] });
    }
  }
  const x = Array(n).fill(0) as number[];
  for (let i = n - 1; i >= 0; i--) {
    if (Math.abs(A[i][i]) <= threshold) throw new Error(`Нульовий діагональний елемент під час зворотного ходу (рядок ${i + 1}).`);
    x[i] = (b[i][0] - A[i].slice(i + 1).reduce((sum, value, offset) => sum + value * x[i + offset + 1], 0)) / A[i][i];
  }
  if (withTrace) trace.push({ label: "Зворотний хід завершено", x: [...x], matrix: matrixSnapshot(A, b) });
  const residual = residualNorm(system.A, x, system.b);
  if (!Number.isFinite(residual) || x.some((value) => !Number.isFinite(value))) {
    throw new Error("Метод Гаусса призвів до переповнення або нечислового результату.");
  }
  return { x, iterations: 0, residual, error: system.exact ? errorNorm(x, system.exact) : undefined, converged: true, history: [residual], trace };
}

export function solveIterative(
  system: MatrixSystem,
  method: "jacobi" | "seidel",
  epsilon: number,
  maxIterations: number,
  withTrace = true,
): SolveResult {
  validateSystem(system);
  if (!Number.isFinite(epsilon) || epsilon <= 0) throw new Error("ε має бути додатним скінченним числом.");
  if (!Number.isInteger(maxIterations) || maxIterations < 20000) throw new Error("Максимальна кількість ітерацій має бути цілим числом не менше 20 000.");
  const { A, b } = system;
  const n = b.length;
  if (!hasStrictDiagonalDominance(A)) throw new Error("Матриця не має строгої діагональної переваги; збіжність ітераційного методу не гарантована.");
  const scale = Math.max(...A.flat().map(Math.abs));
  const threshold = Number.EPSILON * scale * n * 16;
  if (A.some((row, i) => Math.abs(row[i]) <= threshold)) throw new Error("Діагональний елемент близький до нуля.");
  let x = Array(n).fill(0) as number[];
  const history = [residualNorm(A, x, b)];
  const trace: TraceFrame[] = withTrace ? [{ label: "Початкове наближення x⁽⁰⁾ = 0", x: [...x], iteration: 0 }] : [];
  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const previous = x;
    const next = [...previous];
    for (let i = 0; i < n; i++) {
      let sum = b[i];
      for (let j = 0; j < n; j++) if (i !== j) sum -= A[i][j] * (method === "jacobi" ? previous[j] : next[j]);
      next[i] = sum / A[i][i];
    }
    x = next;
    const residual = residualNorm(A, x, b);
    if (!Number.isFinite(residual) || x.some((value) => !Number.isFinite(value))) {
      throw new Error(`Метод ${method === "jacobi" ? "Якобі" : "Зейделя"} розбігся: отримано нечислове значення.`);
    }
    history.push(residual);
    if (withTrace) trace.push({ label: `Ітерація ${iteration}`, x: [...x], iteration });
    if (residual <= epsilon) {
      return { x, iterations: iteration, residual, error: system.exact ? errorNorm(x, system.exact) : undefined, converged: true, history, trace };
    }
  }
  return { x, iterations: maxIterations, residual: history[history.length - 1], error: system.exact ? errorNorm(x, system.exact) : undefined, converged: false, history, trace };
}

export function solve(system: MatrixSystem, method: MethodName, epsilon: number, maxIterations: number, withTrace = true) {
  if (!Number.isFinite(epsilon) || epsilon <= 0) throw new Error("ε має бути додатним скінченним числом.");
  if (!Number.isInteger(maxIterations) || maxIterations < 20000) throw new Error("Максимальна кількість ітерацій має бути цілим числом не менше 20 000.");
  return method === "gauss" ? solveGauss(system, withTrace) : solveIterative(system, method, epsilon, maxIterations, withTrace);
}

export function generateSystem(n: number, d: number): MatrixSystem {
  const exact = Array.from({ length: n }, (_, i) => Math.sin(i + 1));
  const A = Array.from({ length: n }, (_, i) => {
    const row = Array(n).fill(0) as number[];
    for (let j = 0; j < n; j++) {
      if (i !== j && Math.abs(i - j) === 1) row[j] = -1;
    }
    row[i] = row.reduce((sum, value) => sum + Math.abs(value), 0) + d;
    return row;
  });
  const b = A.map((row) => row.reduce((sum, value, j) => sum + value * exact[j], 0));
  return { A, b, exact };
}

export function parseSystemFile(text: string, fileName: string): MatrixSystem {
  if (fileName.toLowerCase().endsWith(".json")) {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || !("A" in parsed) || !("b" in parsed)) {
      throw new Error('JSON має містити поля "A" та "b".');
    }
    const system = parsed as MatrixSystem;
    validateSystem(system);
    return system;
  }
  const rows = text.trim().split(/\r?\n/).map((line) => line.split(/[;,\s]+/).filter(Boolean).map(Number));
  if (!rows.length || rows.some((row) => row.length !== rows.length + 1)) {
    throw new Error("CSV має містити n рядків і n+1 чисел у кожному: коефіцієнти матриці A, потім елемент bᵢ.");
  }
  const system = { A: rows.map((row) => row.slice(0, -1)), b: rows.map((row) => row[row.length - 1]) };
  validateSystem(system);
  return system;
}

export type Benchmark = { method: MethodName; iterations: number | null; residual: number; error: number | null; milliseconds: number; converged: boolean };

export function benchmark(system: MatrixSystem, epsilon: number, maxIterations: number, repeats = 10): Benchmark[] {
  const methods: MethodName[] = ["gauss", "jacobi", "seidel"];
  return methods.map((method) => {
    solve(system, method, epsilon, maxIterations, false);
    let result: SolveResult | undefined;
    const start = performance.now();
    for (let run = 0; run < repeats; run++) result = solve(system, method, epsilon, maxIterations, false);
    const milliseconds = (performance.now() - start) / repeats;
    if (!result) throw new Error("Вимірювання не повернуло результат.");
    return {
      method,
      iterations: method === "gauss" ? null : result.iterations,
      residual: result.residual,
      error: result.error ?? null,
      milliseconds,
      converged: result.converged,
    };
  });
}
