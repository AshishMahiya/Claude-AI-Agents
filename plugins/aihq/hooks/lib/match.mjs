// Zero-dependency glob matcher for scope enforcement. Supports ** (any
// depth), * (single segment), and literal segments — enough for the globs
// AIHQ itself generates (e.g. "src/api/**", "**/*.css"). Not a general
// purpose glob library; deliberately small since it runs on a hook's hot
// path for every matched tool call.
export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      // "**" optionally followed by "/"
      if (glob[i + 2] === "/") {
        re += "(?:.*/)?";
        i += 2;
      } else {
        re += ".*";
        i += 1;
      }
    } else if (c === "*") {
      re += "[^/]*";
    } else if (c === "?") {
      re += "[^/]";
    } else if (".+^${}()|[]\\".includes(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  return new RegExp("^" + re + "$");
}

export function matchesAny(relPath, globs) {
  return globs.some((g) => globToRegExp(g).test(relPath));
}

// Very small "is a path" heuristic for pulling likely file paths out of a
// Bash command string. Deliberately conservative — false negatives (a path
// we miss) are the known, documented leak; false positives just mean an
// allowed-looking token gets checked against scope and passes harmlessly.
export function extractPathLikeTokens(command) {
  const tokens = command.split(/\s+/);
  return tokens
    .map((t) => t.replace(/^['"]|['"]$/g, ""))
    .filter((t) => /[\\/]/.test(t) || /\.[A-Za-z0-9]{1,8}$/.test(t))
    .filter((t) => !t.startsWith("-"));
}
