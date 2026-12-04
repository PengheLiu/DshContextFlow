#!/usr/bin/env node
/**
 * Validate a plugin market index with the running DSH's own validator.
 *
 * Run inside a DSH shell (DSH_INSTALL_DIR set):
 *   ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" scripts/validate-market-index.mjs market/index.json
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const file = path.resolve(process.argv[2] || 'market/index.json')
const installDir = process.env.DSH_INSTALL_DIR
if (!installDir) {
  console.error('DSH_INSTALL_DIR is not set; run this inside a DSH shell.')
  process.exit(2)
}
const validatorPath = path.join(installDir, '..', 'dsh-plugin-market-index', 'lib', 'index.js')
const { parseMarketIndex } = await import(pathToFileURL(validatorPath).href)
const parsed = parseMarketIndex(JSON.parse(readFileSync(file, 'utf8')), 'https://market.invalid/' + path.basename(file))
console.log(`ok: format ${parsed.format}, ${parsed.plugins.length} plugin(s), ${parsed.plugins[0]?.versions.length || 0} version(s)`)
