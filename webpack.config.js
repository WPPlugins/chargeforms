const defaultConfig = require( '@wordpress/scripts/config/webpack.config' );
const path = require( 'path' );

module.exports = {
	...defaultConfig,
	entry: {
		builder: path.resolve( __dirname, 'assets/src/builder/index.js' ),
		// The whole public front end's JS — multi-step/masking/signatures/
		// commerce/tabs/repeaters plus conditional-logic visibility — in
		// ONE built entry (roadmap issue #28: this used to be split between
		// a hand-authored assets/js/frontend.js with no build step and a
		// separately-built assets/src/frontend/conditional-entry.js bundle,
		// joined at runtime via a `window.ChargeFormsConditional` global).
		// Independent from `builder` so this public-facing bundle never
		// pulls in React/@wordpress/element; the logic engine it imports
		// has no framework dependency, so webpack's default splitChunks
		// config has nothing to extract into a shared vendor chunk between
		// the two entries.
		frontend: path.resolve( __dirname, 'assets/src/frontend/frontend-entry.js' ),
	},
	output: {
		...defaultConfig.output,
		path: path.resolve( __dirname, 'assets/build' ),
	},
};
