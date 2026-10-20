const path = require( 'path' );
const { VueLoaderPlugin } = require( 'vue-loader' );
const MiniCssExtractPlugin = require( 'mini-css-extract-plugin' );

/**
 * Separate webpack config for the Vue 3 admin screens — @wordpress/scripts
 * (webpack.config.js) is React-only and can't compile .vue files, so this
 * runs as its own build (`npm run vue:build`) alongside it. Each admin
 * screen being migrated gets its own entry point here; screens not yet
 * migrated keep using the React bundle from webpack.config.js until they
 * are, so both builds coexist during the migration.
 */
module.exports = {
	entry: {
		'forms-list': path.resolve( __dirname, 'assets/src/vue-admin/forms-list/index.js' ),
	},
	output: {
		path: path.resolve( __dirname, 'assets/build/vue' ),
		filename: '[name].js',
		clean: false,
	},
	module: {
		rules: [
			{
				test: /\.vue$/,
				loader: 'vue-loader',
			},
			{
				test: /\.css$/,
				use: [ MiniCssExtractPlugin.loader, 'css-loader' ],
			},
		],
	},
	plugins: [
		new VueLoaderPlugin(),
		new MiniCssExtractPlugin( { filename: '[name].css' } ),
	],
	resolve: {
		extensions: [ '.js', '.vue' ],
	},
};
