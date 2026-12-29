#!/usr/bin/env node
/**
 * EN/ID coverage checks for the internal SPA (root CLAUDE.md, "EN/ID language
 * toggle"). Part of `npm run check`; no build, no emulator.
 *
 *   node functions/test/i18n.mjs
 *
 * A missing translation is invisible to tsc and to anyone testing in English:
 * the page just shows an English line in Indonesian mode. This parses `src/`
 * with the TypeScript compiler API and fails on the ways that happens.
 *
 * Not covered: text built outside JSX and `tx()` (a raw status code rendered on
 * its own; use `codeLabel` or the module's label map for those).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import ts from 'typescript'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
/** Bilingual on their own `{ en, id }` strings, or not user-facing pages. */
const SKIP = ['src/i18n/', 'src/features/documents/bible/']
const KEEP = ['src/features/documents/bible/OutletMenuPage.tsx']
/** Names and codes that read the same in both languages. */
const SAME_IN_BOTH = /^(NourishOS|Nourish Group Indonesia|Nourish|[A-Z][A-Z _+/]*)$/
const COPY_ATTRIBUTES = new Set(['title', 'label', 'placeholder', 'description', 'aria-label', 'alt'])

let failures = 0
let checksRun = 0
function check(label, problems, detail) {
  checksRun += 1
  if (problems.length === 0) return console.log(`  ✓ ${label}${detail ? ` — ${detail}` : ''}`)
  failures += 1
  console.error(`  ✗ ${label}`)
  for (const problem of problems.slice(0, 40)) console.error(`      ${problem}`)
  if (problems.length > 40) console.error(`      … and ${problems.length - 40} more`)
}

const walk = (dir) =>
  readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`
    if (statSync(path.join(ROOT, rel)).isDirectory()) return walk(rel)
    return /\.tsx?$/.test(name) ? [rel] : []
  })
const parse = (rel) =>
  ts.createSourceFile(
    rel,
    readFileSync(path.join(ROOT, rel), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
const isText = (node) => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
const placeholders = (text) => new Set(text.match(/\{\w+\}/g) ?? [])

// --- The dictionary -------------------------------------------------------

/** `const name = { 'English': 'Indonesian' }` maps in one file. */
function dictionaryMaps(rel) {
  const maps = {}
  parse(rel).forEachChild((node) => {
    if (!ts.isVariableStatement(node)) return
    for (const { name, initializer } of node.declarationList.declarations) {
      if (!initializer || !ts.isObjectLiteralExpression(initializer)) continue
      maps[name.text] = initializer.properties.filter(ts.isPropertyAssignment).map((p) => [p.name.text, p.initializer.text])
    }
  })
  return maps
}

const DICTIONARY_DIR = 'src/i18n/id'
const pageEntries = walk(DICTIONARY_DIR)
  .filter((rel) => !/\/(index|server)\.ts$/.test(rel))
  .flatMap((rel) => Object.values(dictionaryMaps(rel)).flat().map(([en, id]) => ({ en, id, rel })))
const server = dictionaryMaps(`${DICTIONARY_DIR}/server.ts`)
const serverEntries = Object.values(server).flat().map(([en, id]) => ({ en, id, rel: `${DICTIONARY_DIR}/server.ts` }))
const translated = new Set([...pageEntries, ...serverEntries].map((entry) => entry.en))

// --- The pages ------------------------------------------------------------

const used = new Map()
const bareText = []
const badCalls = []
const notReactive = []

for (const rel of walk('src').filter((file) => KEEP.includes(file) || !SKIP.some((prefix) => file.startsWith(prefix)))) {
  const source = parse(rel)
  const at = (node) => `${rel}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`
  const use = (node) => used.has(node.text) || used.set(node.text, at(node))
  const flagIfCopy = (node, text) => {
    const trimmed = text.replace(/&\w+;/g, ' ').trim()
    if (/[A-Za-z]{3}/.test(trimmed) && !SAME_IN_BOTH.test(trimmed)) bareText.push(`${at(node)} "${trimmed.slice(0, 70)}"`)
  }

  const visit = (node, inFunction) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText()
      const [first] = node.arguments
      if (callee === 'tx' || callee === 'txKey') {
        const collect = (arg) => {
          if (isText(arg)) use(arg)
          else if (ts.isConditionalExpression(arg)) [arg.whenTrue, arg.whenFalse].forEach(collect)
          else if (ts.isTemplateExpression(arg)) badCalls.push(`${at(arg)} pass values as tx('… {x}', { x }), not a template string`)
        }
        collect(first)
        if (callee === 'tx' && !inFunction && rel !== 'src/lib/i18n.ts')
          badCalls.push(`${at(node)} tx() at module level is fixed to one language; use txMap or a getter`)
      }
      if (callee === 'txMap' && ts.isObjectLiteralExpression(first))
        first.properties.filter(ts.isPropertyAssignment).forEach((p) => isText(p.initializer) && use(p.initializer))
      if (/^toast\.\w+$/.test(callee) && first && isText(first)) flagIfCopy(first, first.text)
    }
    if (ts.isJsxText(node)) flagIfCopy(node, node.text)
    if (ts.isJsxAttribute(node) && COPY_ATTRIBUTES.has(node.name.getText()) && node.initializer && isText(node.initializer))
      flagIfCopy(node, node.initializer.text)

    // Only a component (or hook) can subscribe to the toggle; tx() alone does not re-render it.
    if (ts.isFunctionDeclaration(node) && /^[A-Z]/.test(node.name?.text ?? '') && node.body) {
      const body = node.body.getText()
      if (/\btx\(/.test(body) && !/\buseLang\(\)/.test(body)) notReactive.push(`${at(node)} ${node.name.text}`)
    }
    const enters = ts.isFunctionLike(node)
    ts.forEachChild(node, (child) => visit(child, inFunction || enters))
  }
  visit(source, false)
}

// --- Report ---------------------------------------------------------------

console.log('\nEN/ID coverage')
check(
  'every tx()/txKey()/txMap() text has an Indonesian entry in src/i18n/id/',
  [...used].filter(([en]) => !translated.has(en)).map(([en, where]) => `${where} "${en}"`),
  `${used.size} texts`,
)
check(
  'no page entry is left over from text that changed or went away',
  pageEntries.filter(({ en }) => !used.has(en)).map(({ en, rel }) => `${rel} "${en}"`),
)
check(
  'translations are filled in and only use placeholders the English has',
  [...pageEntries, ...serverEntries].flatMap(({ en, id, rel }) => {
    if (!id?.trim()) return [`${rel} "${en}" is empty`]
    const known = placeholders(en)
    return [...placeholders(id)].filter((name) => !known.has(name)).map((name) => `${rel} "${en}" has no ${name}`)
  }),
)
check('no page text is written outside tx()', bareText)
check('tx() is called with plain text, while rendering', badCalls)
check('every component that calls tx() also calls useLang()', notReactive)

const checklistLabels = ['functions/src/hr/employees/offboardingItems.ts', 'functions/src/recruitment/onboardingItems.ts'].flatMap(
  (rel) => [...readFileSync(path.join(ROOT, rel), 'utf8').matchAll(/label: '([^']+)'/g)].map((match) => match[1]),
)
check(
  'every onboarding/offboarding checklist label is translated',
  checklistLabels.filter((label) => !translated.has(label)),
  `${checklistLabels.length} labels`,
)

console.log(`\n${failures ? '✗' : '✓'} ${checksRun - failures}/${checksRun} EN/ID checks passed`)
process.exit(failures ? 1 : 0)
