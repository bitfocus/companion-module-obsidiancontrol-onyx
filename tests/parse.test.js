import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { extractCuelists } from '../src/core/client.js'

describe('extractCuelists', () => {
	it('returns null when the buffer has no complete frame', () => {
		const raw = '200 Ok\r\npartial data'
		const { cuelists, remaining } = extractCuelists(raw)
		assert.strictEqual(cuelists, null)
		assert.strictEqual(remaining, raw)
	})

	it('ignores non-QLActive 200 Ok frames', () => {
		const raw = '200 Ok\r\nSome other response\r\n.\r\n'
		const { cuelists, remaining } = extractCuelists(raw)
		assert.strictEqual(cuelists, null)
		assert.strictEqual(remaining, '')
	})

	it('extracts "No Active Qlist in List"', () => {
		const raw = '200 Ok\r\nNo Active Qlist in List\r\n.\r\n'
		const { cuelists, remaining } = extractCuelists(raw)
		assert.deepStrictEqual(cuelists, [])
		assert.strictEqual(remaining, '')
	})

	it('extracts multiple cuelists', () => {
		const raw = '200 Ok\r\n00018 - Actual Chaos\r\n00101 - BOL 8/26\r\n.\r\n'
		const { cuelists } = extractCuelists(raw)
		assert.deepStrictEqual(cuelists, [18, 101])
	})

	it('handles fragmented buffers', () => {
		const part1 = '200 Ok\r\n00006 - Morning '
		const part2 = 'Prayer\r\n.\r\n200 Ok\r\nNo Active Qlist in List\r\n.\r\n'

		let res = extractCuelists(part1)
		assert.strictEqual(res.cuelists, null)
		assert.strictEqual(res.remaining, part1)

		res = extractCuelists(res.remaining + part2)
		// Last valid QLActive frame in the buffer wins
		assert.deepStrictEqual(res.cuelists, [])
		assert.strictEqual(res.remaining, '')
	})

	it('discards junk data before a valid frame', () => {
		const raw = 'garbage 200 Ok\r\nNo Active Qlist in List\r\n.\r\n'
		const { cuelists, remaining } = extractCuelists(raw)
		assert.deepStrictEqual(cuelists, [])
		assert.strictEqual(remaining, '')
	})
})
