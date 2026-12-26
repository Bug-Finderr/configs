// One Bun process instead of bash + jq + sd + rg: each spawn costs ~0.1-0.3s on Windows and this runs before every command.
const input = JSON.parse(await Bun.stdin.text())
const raw = String(input.tool_input?.command ?? "")
// Codex names every shell call Bash, so its hook passes --powershell on Windows.
const powershell = input.tool_name === "PowerShell" || process.argv.includes("--powershell")

// A JSON deny, not exit code 2: Codex treats exit 2 as a failed hook and runs the command anyway.
function block(reason: string): never {
  const hookSpecificOutput = { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason }
  console.log(JSON.stringify({ hookSpecificOutput }))
  process.exit(0)
}

if (raw.length > 7000) block("this command is over 7,000 characters: write the script to a file and run it.")

const runsPython = /(^|[\s|;&(`/\\])(python3?|py)(\.exe)?([^\S\n]|$)/g
const pythonScripts: string[] = []
const lineBefore = (s: string, at: number) => s.slice(s.lastIndexOf("\n", at) + 1, at)
// Heredoc and here-string bodies are text, not commands: drop them, keeping the ones fed to Python for the open() check.
const text = powershell
  ? raw.replace(/@(['"])[^\S\n]*\n((?:[\s\S]*?\n)??)\1@([^\n]*)/g, (_, q: string, body: string, tail: string, at: number, s: string) => {
      if (new RegExp(runsPython.source).test(lineBefore(s, at) + tail)) pythonScripts.push(body)
      return `@${q}${q}@${tail}`
    })
  : raw.replace(
      /(?<!<)<<(?!<)-?[^\S\n]*(['"]?)([A-Za-z_][\w-]*)\1([^\n]*)\n((?:[\s\S]*?\n)??)[^\S\n]*\2[^\S\n]*(?=\n|$)/g,
      (_, q: string, tag: string, rest: string, body: string, at: number, s: string) => {
        if (new RegExp(runsPython.source).test(lineBefore(s, at) + rest)) pythonScripts.push(body)
        return `<<${q}${tag}${q}${rest}`
      },
    )

// Quoted text is blanked to the same length, so search patterns like "a|grep" don't count as commands
// while match positions still point at the real arguments in `text`.
const fill = (m: string) => m[0] + "_".repeat(m.length - 2) + m[0]
const blanked = text.replace(/'[^']*'/g, fill).replace(/"[^"]*"/g, fill)

// A command word sits at the start of a line, after a separator or pipe, after $( or a backtick, or after xargs or fd -x/-X.
// [^\S\n] keeps whitespace matches on one line.
const commandAt = (names: string) =>
  blanked.matchAll(
    new RegExp(
      String.raw`(^|[|;&(${"`"}\n]|\$\(|(xargs|[^\S\n]-[xX]|--exec(-batch)?)([^\S\n]+-\S+)*)[^\S\n]*((sudo|do|then|else|!|\w+=[^\s(]*)[^\S\n]+)*(${names})([^\S\n]|$)`,
      powershell ? "gim" : "gm",
    ),
  )

// Shell words from index i up to the next unquoted separator, with quotes removed.
function wordsAt(i: number) {
  const words: string[] = []
  let word: string | undefined
  for (; i < text.length && !/[|;&)\n]/.test(text[i]); i++) {
    const c = text[i]
    if (c === "'" || c === '"') {
      const close = text.indexOf(c, i + 1)
      const end = close < 0 ? text.length : close
      word = (word ?? "") + text.slice(i + 1, end)
      i = end
    } else if (/\s/.test(c)) {
      if (word !== undefined) words.push(word)
      word = undefined
    } else word = (word ?? "") + c
  }
  if (word !== undefined) words.push(word)
  return words
}

for (const m of blanked.matchAll(runsPython)) {
  const args = wordsAt(m.index + m[0].length)
  const c = args.indexOf("-c")
  if (c >= 0) pythonScripts.push(args[c + 1] ?? "")
}
const writesText = (src: string) =>
  [...src.matchAll(/\bopen\(/g)].some((m) => {
    let end = m.index + m[0].length
    for (let depth = 1; end < src.length && depth; end++) depth += src[end] === "(" ? 1 : src[end] === ")" ? -1 : 0
    const args = src.slice(m.index + m[0].length, end)
    return /(,|mode\s*=)\s*(['"])[wax]t?\+?\2/.test(args) && !/\bnewline\s*=/.test(args)
  })
if (pythonScripts.some(writesText))
  block("Python's open() in text mode writes CRLF line endings on Windows: pass newline='' or write the file with your file-editing tool.")

const editsInPlace = (m: RegExpExecArray) => wordsAt(m.index + m[0].length).some((w) => /^(-[a-zA-Z]*i|--in-place)/.test(w))
if (commandAt("find|e?grep|fgrep|du").next().value || [...commandAt("sed")].some(editsInPlace))
  block("grep, find, du and sed -i are blocked here: always use rg, fd, dust and sd.")
if (powershell)
  for (const m of commandAt("Get-ChildItem|gci|dir|ls"))
    if (wordsAt(m.index + m[0].length).some((w) => /^-r(e(c(u(r(se?)?)?)?)?)?$/i.test(w)))
      block("a recursive Get-ChildItem is blocked here: always use fd.")

const sdOption =
  /^(-[pFsAhV]*(?<short>[nf](?<shortValue>\S*))?|--(preview|fixed-strings|string-mode|across|help|version|(?<long>max-replacements|flags)(?<longValue>=\S*)?))$/
for (const m of commandAt("sd")) {
  const words = wordsAt(m.index + m[0].length)
  const operands: string[] = []
  let fixed = false
  let across = false
  for (let i = 0; i < words.length; i++) {
    const option = words[i] === "--" ? undefined : sdOption.exec(words[i])
    if (words[i] === "--") {
      operands.push(...words.slice(i + 1))
      break
    }
    if (option) {
      fixed ||= /^-[pFsAhV]*[Fs]|^--(fixed-strings|string-mode)$/.test(words[i])
      across ||= /^-[pFsAhV]*A|^--across$/.test(words[i])
      const g = option.groups
      if ((g?.short && !g.shortValue) || (g?.long && !g.longValue)) i++
    } else if (words[i].startsWith("-") && operands.length < 2)
      block("sd reads a leading - as an option: use sd -F -- for patterns starting with -.")
    else operands.push(words[i])
  }
  const newline = fixed ? /\n/ : powershell ? /\n|(^|[^\\])(\\\\)*\\n|`n/ : /\n|(^|[^\\])(\\\\)*\\n/
  if (!across && newline.test(operands[0] ?? ""))
    block("sd works one line at a time: use your file-editing tool for multi-line changes.")
}
