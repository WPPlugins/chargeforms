import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import App from './App.vue';
import './style.css';

// Scope Element Plus's global reset to just our mount point so it can't
// bleed into the rest of wp-admin — see assets/src/vue-admin/scope.css.
import '../scope.css';

document.addEventListener( 'DOMContentLoaded', () => {
	const el = document.getElementById( 'chargeforms-vue-forms-list' );
	if ( ! el ) {
		return;
	}

	const app = createApp( App );
	app.use( ElementPlus );
	app.mount( el );
} );
