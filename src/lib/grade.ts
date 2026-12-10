export type Grade = "A+" | "A" | "A-" | "B+" | "B" | "C" | "D" | "F";

/** Letter grade for a 0-100 score. The TLS report and the code scan share these thresholds. */
export function gradeForScore(score: number): Grade {
  if (score >= 97) return "A+";
  if (score >= 88) return "A";
  if (score >= 82) return "A-";
  if (score >= 75) return "B+";
  if (score >= 65) return "B";
  if (score >= 50) return "C";
  if (score >= 35) return "D";
  return "F";
}
