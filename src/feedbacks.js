import { colors } from './core/colors.js'

export async function UpdateFeedbacks(self) {
	self.setFeedbackDefinitions({
		ActiveCuelist: {
			name: 'Active Cuelist',
			type: 'boolean',
			defaultStyle: {
				bgcolor: colors.red,
				color: colors.black,
			},
			options: [
				{
					id: 'cuelist',
					type: 'textinput',
					label: 'Cuelist',
					default: 1,
					min: 1,
					asInteger: true,
				},
			],
			callback: (feedback) => {
				const active = Array.isArray(self.activeCuelists) ? self.activeCuelists : []
				return active.includes(parseInt(feedback.options.cuelist, 10))
			},
		},
	})
}
