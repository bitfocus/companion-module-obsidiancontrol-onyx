import { InstanceStatus, TelnetHelper } from '@companion-module/base'

const payloadRegex = /200 Ok\r\n(.*?)\r\n\.\r\n/s
const cueRegex = /^(\d+)\s+-\s+(.+)$/

// Function to send Telnet command to Onyx console
export function sendCommand(cmd, self) {
	try {
		self.socket?.send(cmd + '\r\n')
		self.log('debug', `[client] Command sent: ${cmd}`)
	} catch (err) {
		self.log('error', `[client] Error when sending command ${cmd}: ${err}`)
	}
}

/**
 * Extracts all complete QLActive payloads from a buffer
 * @param {string} buffer
 * @returns {{ cuelists: number[] | null, remaining: string }}
 */
export function extractCuelists(buffer) {
	let remaining = buffer
	let match
	let latestCuelists = null

	while ((match = remaining.match(payloadRegex))) {
		const content = match[1]

		if (content === 'No Active Qlist in List') {
			latestCuelists = []
		} else {
			const parsed = content
				.split('\r\n')
				.filter((line) => line.length > 0)
				.flatMap((line) => {
					const m = line.match(cueRegex)
					return m ? [parseInt(m[1], 10)] : []
				})

			if (parsed.length > 0) {
				latestCuelists = parsed
			}
		}

		remaining = remaining.slice(match.index + match[0].length)
	}

	return { cuelists: latestCuelists, remaining }
}

/** Create new TCP/Telnet socket and attempt to connect */
export function createTelnetClient(self) {
	if (self.pollTimer) {
		clearInterval(self.pollTimer)
		self.pollTimer = undefined
	}
	if (self.socket) {
		self.socket.destroy()
		self.socket = null
	}
	self.receiveBuffer = ''
	self.activeCuelists = []

	self.socket = new TelnetHelper(self.config.host, self.config.port, { reconnect: true, reconnect_interval: 2000 })

	self.socket.on('status_change', (status, message) => {
		self.log('debug', 'New status from telnet: ' + status + ' ' + message)
		self.updateStatus(status, message)
	})

	self.socket.on('connect', () => {
		self.log('debug', 'Connected to Onyx console')
		self.updateStatus(InstanceStatus.Ok)

		// Start polling for active cuelists, only if using ONYX Manager
		if (self.config.usingManager) {
			self.log('debug', `Polling interval: ${self.config.polling_interval}`)
			if (self.pollTimer) clearInterval(self.pollTimer)
			self.pollTimer = setInterval(() => {
				sendCommand('QLActive', self)
			}, self.config.polling_interval)
		}
	})

	self.socket.on('error', (err) => {
		self.log('error', 'Error with connection to console: ' + err.message)
		self.updateStatus(InstanceStatus.ConnectionFailure)
	})

	self.socket.on('close', (hadError) => {
		if (hadError) {
			self.log('error', 'Socket closed due to an error.')
		} else {
			self.log('error', 'Socket closed.')
		}

		if (self.pollTimer) {
			clearInterval(self.pollTimer)
			self.pollTimer = undefined
		}
	})

	// Stop polling on 'end' event in case of peaceful disconnect
	self.socket.on('end', () => {
		if (self.pollTimer) clearInterval(self.pollTimer)
	})

	self.socket.on('data', (buffer) => {
		self.receiveBuffer += buffer.toString('utf8')

		const { cuelists, remaining } = extractCuelists(self.receiveBuffer)
		self.receiveBuffer = remaining

		if (cuelists !== null) {
			self.activeCuelists = cuelists

			self.setVariableValues({
				activeCuelists: self.activeCuelists.join(', ') || 'None',
			})
			self.checkFeedbacks('ActiveCuelist')
		}
	})
}
