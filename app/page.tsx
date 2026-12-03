"use client";

import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { Chart } from "@/components/Charts";
import { benchmark, generateSystem, hasStrictDiagonalDominance, MatrixSystem, MethodName, parseSystemFile, SolveResult, solve } from "@/lib/solvers";

const sizes = [5, 10, 20] as const;
const methods: { id: MethodName; label: string }[] = [
  { id: "gauss", label: "Гаусс" },
  { id: "jacobi", label: "Якобі" },
  { id: "seidel", label: "Зейдель" },
];
const colors = { exact: "#142d4e", gauss: "#2b78a5", jacobi: "#e49b35", seidel: "#50896e" };
const fmt = (value: number | null | undefined) => value == null ? "—" : value.toExponential(3);

export default function Home() {
  const [n, setN] = useState<number>(5);
  const [d, setD] = useState(1);
  const [epsilon, setEpsilon] = useState("1e-10");
  const [maxIterations, setMaxIterations] = useState("20000");
  const [method, setMethod] = useState<MethodName>("gauss");
  const [system, setSystem] = useState<MatrixSystem>(() => generateSystem(5, 1));
  const [result, setResult] = useState<SolveResult | null>(null);
  const [resultMilliseconds, setResultMilliseconds] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [isCustom, setIsCustom] = useState(false);
  const [traceIndex, setTraceIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  const analytical = useMemo(() => {
    const report: Record<string, ReturnType<typeof benchmark>> = {};
    for (const delta of [1, 0.1]) {
      for (const size of sizes) {
        const key = `${delta}-${size}`;
        report[key] = benchmark(generateSystem(size, delta), Number(epsilon) || 1e-10, Math.max(20000, Number(maxIterations) || 20000), 10);
      }
    }
    return report;
  }, [epsilon, maxIterations]);

  const displayedSolutions = useMemo(() => sizes.map((size) => {
    const current = generateSystem(size, d);
    return {
      size,
      exact: current.exact ?? [],
      solutions: methods.map((item) => {
        try {
          const solved = solve(current, item.id, Number(epsilon) || 1e-10, Math.max(20000, Number(maxIterations) || 20000), false);
          return { name: item.label, values: solved.x, color: colors[item.id] };
        } catch {
          return { name: item.label, values: [], color: colors[item.id] };
        }
      }),
    };
  }), [d, epsilon, maxIterations]);

  const activeFrame = result?.trace[traceIndex];

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setTraceIndex((current) => {
        if (!result || current >= result.trace.length - 1) {
          setPlaying(false);
          return Math.max(0, (result?.trace.length ?? 1) - 1);
        }
        return current + 1;
      });
    }, 350);
    return () => window.clearInterval(timer);
  }, [playing, result]);

  function regenerate(size = n, delta = d) {
    setSystem(generateSystem(size, delta));
    setIsCustom(false);
    setResult(null);
    setResultMilliseconds(null);
    setError("");
    setTraceIndex(0);
    setPlaying(false);
  }

  function runSolver() {
    setError("");
    setResult(null);
    setResultMilliseconds(null);
    setPlaying(false);
    try {
      const start = performance.now();
      solve(system, method, Number(epsilon), Number(maxIterations), false);
      setResultMilliseconds(performance.now() - start);
      const solved = solve(system, method, Number(epsilon), Number(maxIterations), true);
      setResult(solved);
      setTraceIndex(0);
      if (!solved.converged) setError(`Не досягнуто ε за ${solved.iterations} ітерацій. Збільште ліміт або перевірте вхідні дані.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не вдалося виконати обчислення.");
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = parseSystemFile(await file.text(), file.name);
      setSystem(parsed);
      setN(parsed.A.length);
      setIsCustom(true);
      setResult(null);
      setResultMilliseconds(null);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не вдалося прочитати файл.");
    } finally {
      event.target.value = "";
    }
  }

  function updateMatrix(text: string) {
    try {
      const parsed = parseSystemFile(text, "input.json");
      setSystem(parsed);
      setN(parsed.A.length);
      setIsCustom(true);
      setResult(null);
      setResultMilliseconds(null);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Перевірте формат системи.");
    }
  }

  const isStrictlyDominant = hasStrictDiagonalDominance(system.A);

  return (
    <main className="shell">
      <header className="hero">
        <div className="hero-top"><span className="eyebrow">ЧИСЕЛЬНІ МЕТОДИ · ВАРІАНТ 9</span><span className="status-pill"><i /> РОЗРАХУНОК У БРАУЗЕРІ</span></div>
        <h1>Розв’язування<br /><em>лінійних систем</em></h1>
        <p>Порівняйте метод Гаусса, Якобі та Зейделя на контрольованих системах Ax = b.</p>
        <div className="hero-formula">aᵢⱼ = −1 при |i − j| = 1 <b>·</b> x*ᵢ = sin(i) <b>·</b> b = Ax*</div>
      </header>

      <section className="controls panel">
        <div className="section-heading"><span className="step">01</span><div><h2>Параметри системи</h2><p>Налаштуйте тестовий випадок або завантажте власні дані.</p></div></div>
        <div className="control-grid">
          <label>Розмір системи <select value={n} onChange={(event) => { const size = Number(event.target.value); setN(size); regenerate(size, d); }}><option value={5}>n = 5</option><option value={10}>n = 10</option><option value={20}>n = 20</option></select></label>
          <label>Параметр d <select value={d} onChange={(event) => { const delta = Number(event.target.value); setD(delta); regenerate(n, delta); }}><option value={1}>d = 1 · базовий</option><option value={0.1}>d = 0,1 · дослідження</option></select></label>
          <label>Метод розв’язання <select value={method} onChange={(event) => { setMethod(event.target.value as MethodName); setResult(null); }} >{methods.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
          <label>Точність ε <input type="number" step="any" min="0" value={epsilon} onChange={(event) => setEpsilon(event.target.value)} /></label>
          <label>Максимум ітерацій <input type="number" min="20000" step="1" value={maxIterations} onChange={(event) => setMaxIterations(event.target.value)} /></label>
          <label className="file-control">Завантажити систему <input type="file" accept=".csv,.json" onChange={importFile} /><small>CSV: n рядків, n коефіцієнтів та bᵢ</small></label>
        </div>
        <div className="system-status">
          <span className={isStrictlyDominant ? "dominance-ok" : "dominance-warn"}><i />{isStrictlyDominant ? "Строга діагональна перевага" : "Немає строгої діагональної переваги"}</span>
          <span>{isCustom ? "Власна система" : "Матриця варіанта 9"} · {n} × {n} · d = {d}</span>
          <button className="text-button" onClick={() => regenerate()}>↺ Відновити тестову систему</button>
        </div>
        <details className="data-details">
          <summary>Переглянути A та b · або вставити JSON-систему</summary>
          <div className="data-grid">
            <pre>{`${system.A.map((row, i) => `[${row.map((v) => v.toFixed(2).padStart(6)).join(" ")} | ${system.b[i].toFixed(4)}]`).join("\n")}\n\nx* = ${system.exact ? `[${system.exact.map((value) => value.toFixed(5)).join(", ")}]` : "невідомий для імпортованої системи"}`}</pre>
            <textarea aria-label="JSON системи" placeholder={'{"A":[[2,-1],[-1,2]],"b":[1,1]}'} onBlur={(event) => { if (event.target.value.trim()) updateMatrix(event.target.value); }} />
          </div>
        </details>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <button className="primary-button" onClick={runSolver}>Обчислити розв’язок <span>→</span></button>
      </section>

      <section className="results-section">
        <div className="section-heading"><span className="step">02</span><div><h2>Результат обчислення</h2><p>Чисельна точність, нев’язка та час розв’язання.</p></div></div>
        {result ? <div className="result-layout">
          <div className="result-main panel">
            <div className="result-header"><span className="result-tag">{methods.find((item) => item.id === method)?.label}</span><span className={result.converged ? "converged" : "not-converged"}>{result.converged ? "Збіжність досягнута" : "Ліміт ітерацій"}</span></div>
            <div className="metrics"><div><small>||Ax − b||₂</small><strong>{fmt(result.residual)}</strong></div><div><small>||x − x*||₂</small><strong>{fmt(result.error)}</strong></div><div><small>Ітерації</small><strong>{method === "gauss" ? "—" : result.iterations}</strong></div><div><small>Час, мс</small><strong>{resultMilliseconds?.toFixed(3) ?? "—"}</strong></div></div>
            <div className="solution-vector"><h3>Вектор x</h3><div>{result.x.map((value, i) => <span key={i}><small>x{i + 1}</small>{value.toFixed(8)}</span>)}</div></div>
          </div>
          <div className="trace-card panel"><div className="trace-head"><div><small>ПОКРОКОВИЙ ПЕРЕГЛЯД</small><h3>{activeFrame?.label ?? "Немає кроків"}</h3></div><span>{result.trace.length ? `${traceIndex + 1} / ${result.trace.length}` : "—"}</span></div>
            <div className="trace-controls"><button onClick={() => { setPlaying(false); setTraceIndex(0); }}>Скинути</button><button onClick={() => setPlaying(!playing)} disabled={!result.trace.length}>{playing ? "Пауза" : "▶ Відтворити"}</button><button onClick={() => { setPlaying(false); setTraceIndex((i) => Math.min(i + 1, result.trace.length - 1)); }} disabled={!result.trace.length}>Наступний крок →</button></div>
            {activeFrame?.matrix && <div className="matrix-trace">{activeFrame.matrix.map((row, i) => <div key={i}>{row.map((value, j) => <span className={activeFrame.pivot?.[0] === i && activeFrame.pivot?.[1] === j ? "pivot" : ""} key={j}>{value.toFixed(3)}</span>)}</div>)}</div>}
            {activeFrame?.x && <p className="trace-vector">x = [{activeFrame.x.map((value) => value.toFixed(5)).join(", ")}]</p>}
          </div>
        </div> : <div className="empty-result"><span>↗</span><p>Оберіть параметри й запустіть розрахунок,<br />щоб побачити результат та анімацію методу.</p></div>}
      </section>

      <section className="analysis-section">
        <div className="section-heading"><span className="step">03</span><div><h2>Порівняльний аналіз</h2><p>Після одного прогрівального запуску усереднено десять вимірювань на метод. Критерій: ||Ax − b||₂ ≤ ε.</p></div></div>
        <div className="table-wrap panel"><table><thead><tr><th>d</th><th>n</th><th>Метод</th><th>Ітерації</th><th>||Ax − b||₂</th><th>||x − x*||₂</th><th>Час, мс / запуск</th><th>Стан</th></tr></thead><tbody>
          {[1, 0.1].flatMap((delta) => sizes.flatMap((size) => (analytical[`${delta}-${size}`] ?? []).map((item) => <tr key={`${delta}-${size}-${item.method}`}><td>{delta}</td><td>{size}</td><td>{methods.find((m) => m.id === item.method)?.label}</td><td>{item.iterations ?? "—"}</td><td>{fmt(item.residual)}</td><td>{fmt(item.error)}</td><td>{item.milliseconds.toFixed(4)}</td><td><span className={item.converged ? "table-good" : "table-bad"}>{item.converged ? "Збіжність" : "Ліміт"}</span></td></tr>)))}
        </tbody></table></div>
        <div className="insight"><strong>Інтерпретація.</strong> Для d = 1 і d = 0,1 матриця залишається строго діагонально переважною, тому збіжність ітераційних методів гарантована. Менший d зменшує запас діагонального домінування; порівняйте кількість ітерацій у таблиці. Час наведено як середнє п’яти запусків у браузері й може залежати від пристрою та навантаження.</div>
      </section>

      <section className="charts-section">
        <div className="section-heading"><span className="step">04</span><div><h2>Графіки та збіжність</h2><p>Шість графіків із автоматичним масштабуванням осей для d = {d}.</p></div></div>
        <h3 className="chart-group-title">Збіжність ітераційних методів <span>логарифмічна шкала Y</span></h3>
        <div className="chart-grid">{sizes.map((size) => {
          const data = generateSystem(size, d);
          const series = (["jacobi", "seidel"] as const).map((iterativeMethod) => {
            try {
              return { name: methods.find((item) => item.id === iterativeMethod)!.label, values: solve(data, iterativeMethod, Number(epsilon) || 1e-10, Math.max(20000, Number(maxIterations) || 20000), false).history, color: colors[iterativeMethod] };
            } catch {
              return { name: methods.find((item) => item.id === iterativeMethod)!.label, values: [], color: colors[iterativeMethod] };
            }
          });
          return <Chart key={`conv-${size}`} title={`Збіжність · n = ${size}`} xLabel="Номер ітерації" yLabel="||Ax − b||₂" logarithmic series={series} />;
        })}</div>
        <h3 className="chart-group-title">Компоненти розв’язку <span>точний та чисельні методи</span></h3>
        <div className="chart-grid">{displayedSolutions.map((item) => <Chart key={`solution-${item.size}`} title={`Розв’язок · n = ${item.size}`} xLabel="Індекс i" yLabel="Значення xᵢ" series={[
          { name: "Точний", values: item.exact, color: colors.exact },
          ...item.solutions,
        ]} xStart={1} />)}</div>
      </section>

      <footer><span>Лабораторна робота · Варіант 9</span><span>Next.js · TypeScript · чисельні методи</span></footer>
    </main>
  );
}
