#!/usr/bin/env node
/**
 * Regenerate market/index.json for the dsh-context-flow bundle.
 *
 * Usage (after publishing a new npm version):
 *   node scripts/gen-market-index.mjs --version 0.4.5 --timestamp 1796400000
 *
 * Or with a Git source pinned to a commit:
 *   node scripts/gen-market-index.mjs --version 0.4.5 --timestamp 1796400000 \
 *     --source git --git-url https://github.com/PengheLiu/DshContextFlow.git \
 *     --commit <40-hex-sha> --git-path plugin/dsh-context-flow
 *
 * publishTimestamp is Unix seconds. Optional:
 *   --out market/index.json   --plugin plugin/dsh-context-flow
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const args = new Map()
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1])
const pluginDir = path.resolve(root, args.get('plugin') || 'plugin/dsh-context-flow')
const outFile = path.resolve(root, args.get('out') || 'market/index.json')
const pkg = JSON.parse(readFileSync(path.join(pluginDir, 'package.json'), 'utf8'))
const en = JSON.parse(readFileSync(path.join(pluginDir, 'locale/en.json'), 'utf8'))
const zh = JSON.parse(readFileSync(path.join(pluginDir, 'locale/zh.json'), 'utf8'))
const version = args.get('version') || pkg.version
const timestamp = Number(args.get('timestamp')) || Math.floor(Date.now() / 1000)
const enginesDsh = pkg.engines?.dsh
const sourceType = args.get('source') || 'npm'
let source
if (sourceType === 'git') {
  const gitUrl = args.get('git-url')
  const commit = args.get('commit')
  if (!gitUrl || !/^https:\/\/[^\s?#]+(?:\.git)?$/.test(gitUrl)) throw new Error('--git-url must be an https Git URL')
  if (!commit || !/^[0-9a-f]{40}$/.test(String(commit))) throw new Error('--commit must be a 40-char lowercase hex SHA')
  source = { type: 'git', url: gitUrl, commit: String(commit) }
  const gitPath = args.get('git-path')
  if (gitPath) source.path = gitPath
} else {
  source = { type: 'npm' }
}

function semverParts(v) {
  return String(v).split('-')[0].split('.').map((n) => Number(n))
}
function semverDesc(a, b) {
  const x = semverParts(a.version)
  const y = semverParts(b.version)
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return y[i] - x[i]
  return String(b.version).localeCompare(String(a.version))
}

let previous = []
try {
  previous = JSON.parse(readFileSync(outFile, 'utf8'))?.plugins?.[0]?.versions || []
} catch { /* first run */ }

const versions = previous.filter((v) => v.version !== version)
versions.push({ version, publishTimestamp: timestamp, source, ...(enginesDsh ? { engines: { dsh: enginesDsh } } : {}) })
versions.sort(semverDesc)

const index = {
  format: 1,
  title: { en: 'Context Flow plugins', zh: '回流插件' },
  description: { en: 'Review artifacts in DSH and send annotations back to the conversation.', zh: '在 DSH 里审阅交付物，把批注意见送回当前对话。' },
  metadata: {
    categories: { review: { title: { en: 'Review & annotation', zh: '审阅与批注' } } },
  },
  plugins: [{
    name: pkg.name,
    title: { en: en.meta?.title || 'Context Flow', zh: zh.meta?.title || '回流' },
    description: { en: en.meta?.description || pkg.description, zh: zh.meta?.description || pkg.description },
    icon: 'icons/context-flow.svg',
    author: pkg.author,
    metadata: { category: 'review', keywords: pkg.keywords || [], labels: [], sortKeys: {} },
    versions,
  }],
}

writeFileSync(outFile, JSON.stringify(index, null, 2) + '\n')
console.log(`wrote ${path.relative(root, outFile)}: ${pkg.name}@${version} (${versions.length} version(s))`)
try {
  execFileSync(process.execPath, [path.join(root, 'scripts/validate-market-index.mjs'), outFile], { stdio: 'inherit' })
} catch {
  console.log('(validation skipped or failed; run scripts/validate-market-index.mjs separately)')
}
