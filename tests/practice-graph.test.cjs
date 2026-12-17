const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadTypeScript } = require("./helpers/load-typescript.cjs");
const expr = loadTypeScript("lib/figure-expr.ts");
const { practiceGraph } = loadTypeScript("lib/practice-graph.ts", (id) => {
  if (id === "@/lib/figure-expr") return expr;
  throw Error(id);
});

test("an existing text-only AI practice question draws its own rational function", () => {
  const graph = practiceGraph("Câu 2. Cho hàm số f(x) = (3x - 2)/(x + 1). Tìm tọa độ giao điểm của hai đường tiệm cận.");
  assert.ok(graph);
  assert.equal(graph.functions[0].expr, "(3x - 2)/(x + 1)");
  const fn = expr.parseFigureExpr(graph.functions[0].expr);
  assert.equal(fn(0), -2);
  assert.equal(fn(1), 0.5);
  assert.equal(Number.isFinite(fn(-1)), false);
  assert.ok(graph.yMin < -2 && graph.yMax > 3);
  assert.deepEqual(graph.points, [], "do not mark the answer on the graph");
});

test("Unicode powers, decimal commas and an explicit interval keep the same mathematics", () => {
  const graph = practiceGraph("Cho hàm số y = f(x) = x³ − 3x trên đoạn [−2; 3]. Tính giá trị lớn nhất.");
  assert.ok(graph);
  assert.equal(graph.functions[0].expr, "x^3 - 3x");
  assert.equal(graph.xMin, -2);
  assert.equal(graph.xMax, 3);
  assert.ok(graph.yMax >= 18 && graph.yMin <= -2, "interval endpoints must remain visible");
  const decimal = practiceGraph("Cho hàm số y = 0,5x² + 1. Tìm giá trị.");
  assert.equal(expr.parseFigureExpr(decimal.functions[0].expr)(2), 3);
});

test("ambiguous, parameterized, restricted or executable input never invents a graph", () => {
  for (const content of [
    "Cho f(x)=x² và g(x)=x³. Tìm giao điểm.",
    "Cho f(x)=mx+1. Tìm m.",
    "Cho f(x)=x² khi x > 2.",
    "Cho f(x)=x² trên đoạn [a; b].",
    "Cho f(x)=window.alert(1).",
    "Cho f(x)=x² + unknown(2).",
    "Tìm tâm đường tròn (x−1)²+(y−2)²=4.",
    "Tìm f'(x)=2x+1.",
    "Cho f(x)=\\frac{x}{2}.",
  ]) assert.equal(practiceGraph(content), null, content);
});
