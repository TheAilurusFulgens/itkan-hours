// Turns what a mentor texted ("Ahmad", "Ahmad G", "Ahmad Gori", "4518", or several of
// those in one text) into students.
//
// Rules:
//   - A first name alone works when only one active student has that first name.
//   - If two or more share it, add the last initial ("Ahmad G") or the full last name.
//   - Spelling must match exactly. Capitals don't matter ("ahmad" = "Ahmad").
//   - A 4-digit code still works too.

const norm = (s) => String(s ?? "").trim().toLowerCase();
const isCode = (t) => /^\d{4}$/.test(t);
const asInitial = (t) => (/^[a-z]\.?$/i.test(t) ? t[0].toLowerCase() : null);

/**
 * `text` is the message (without ALL/WHO). `students` is every active student.
 * Returns a list of { student, label } or { error, label }, in the order they were typed.
 */
export function resolveStudents(text, students) {
  const tokens = String(text ?? "").split(/[\s,;]+/).filter(Boolean);
  const results = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (isCode(token)) {
      const student = students.find((s) => s.code === token);
      results.push(student ? { student, label: token } : { error: `${token}: no student with that code.`, label: token });
      continue;
    }

    // First names can be two words ("Mary Ann"), so try the longer match first.
    let first = null;
    let candidates = [];
    for (const width of [2, 1]) {
      if (i + width > tokens.length) continue;
      const guess = norm(tokens.slice(i, i + width).join(" "));
      const found = students.filter((s) => norm(s.first_name) === guess);
      if (found.length > 0) {
        first = tokens.slice(i, i + width).join(" ");
        candidates = found;
        i += width - 1;
        break;
      }
    }
    if (!first) {
      results.push({ error: `${token}: no student with that name or code.`, label: token });
      continue;
    }

    // Is the next word a last initial or the last name of one of these students?
    const next = tokens[i + 1];
    let narrowed = null;
    if (next && !isCode(next)) {
      const initial = asInitial(next);
      const byLast = candidates.filter((s) =>
        initial ? norm(s.last_name).startsWith(initial) : norm(s.last_name) === norm(next)
      );
      if (byLast.length > 0) {
        narrowed = byLast;
        i += 1;
      }
    }

    const label = narrowed ? `${first} ${next}` : first;
    const pool = narrowed ?? candidates;
    if (pool.length === 1) {
      results.push({ student: pool[0], label });
    } else if (narrowed) {
      // Same first name and same last initial: only the full last name tells them apart.
      results.push({
        error: `${label}: more than one match (${pool.map((s) => `${s.first_name} ${s.last_name}`).join(", ")}). Text the full last name.`,
        label,
      });
    } else {
      results.push({
        error: `${label}: ${pool.length} students named ${first} (${pool
          .map((s) => `${s.first_name} ${s.last_name[0]}.`)
          .join(", ")}). Add a last initial, like "${first} ${pool[0].last_name[0]}".`,
        label,
      });
    }
  }
  return results;
}
