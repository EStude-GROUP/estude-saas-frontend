import { parseFigureExpr } from "@/lib/figure-expr";
import type { QuestionFigure } from "@/types/assessment";

// Old AI practice sets contain text only. Draw only an explicit, unambiguous
// function from that text; never reuse a graph from a different exam question.
export function practiceGraph(content: string): QuestionFigure | null {
  if (content.length > 4000 || /[\\$\{\}]/.test(content)) return null;
  const assignments = [...content.matchAll(/(?:\by\s*=\s*)?(?:[fgh]\s*\(\s*x\s*\)|\by)\s*=\s*/g)];
  if (assignments.length !== 1) return null;
  const assignment = assignments[0];
  const tail = content.slice(assignment.index! + assignment[0].length);
  const formula = tail.split(/(?:\.(?=\s|$)|[;?!:\n]|\s+(?:trên|với|có|và|cho|tìm|Tìm|Xét|xác|biết|Tính|Hỏi|là|được)\b)/u)[0].trim();
  const superscripts = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  const expr = formula.replace(/[−–]/g, "-").replace(/[×·]/g, "*").replace(/π/g, "pi")
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (power) => `^${[...power].map((digit) => superscripts.indexOf(digit)).join("")}`)
    .replace(/(?<=\d),(?=\d)/g, ".");
  if (!expr.includes("x") || expr.length > 120) return null;
  const evaluate = parseFigureExpr(expr);
  if (!evaluate) return null;

  let xMin = -4, xMax = 4;
  const interval = content.match(/trên\s+(?:đoạn|khoảng)\s*[\[(]\s*([−-]?\d+(?:[.,]\d+)?)\s*;\s*([−-]?\d+(?:[.,]\d+)?)\s*[\])]/u);
  if (interval) {
    xMin = Number(interval[1].replace("−", "-").replace(",", "."));
    xMax = Number(interval[2].replace("−", "-").replace(",", "."));
    if (xMax <= xMin || Math.max(Math.abs(xMin), Math.abs(xMax)) > 100 || xMax - xMin < 0.01) return null;
  } else if (/trên\s+(?:đoạn|khoảng)|(?:khi|với)\s+x\s*[<>≤≥]/u.test(content)) {
    return null; // Do not guess a restricted domain.
  }
  const values = Array.from({ length: 401 }, (_, i) => evaluate(xMin + (xMax - xMin) * i / 400))
    .filter((value) => Number.isFinite(value) && Math.abs(value) < 1e5).sort((a, b) => a - b);
  if (values.length < 80 || (interval && values.length !== 401)) return null;
  // Ignore the tails near poles when choosing a readable vertical window.
  const low = values[interval ? 0 : Math.floor(values.length * 0.08)];
  const high = values[interval ? values.length - 1 : Math.floor(values.length * 0.92)];
  const pad = Math.max(1, (high - low) * 0.15);
  return {
    kind: "GRAPH", functions: [{ expr, label: "" }], xMin, xMax, yMin: low - pad, yMax: high + pad,
    points: [], segments: [], circles: [], rightAngles: [], caption: `Đồ thị hàm số y = ${formula}`,
  };
}
