( function() {
	function init() {
		if ( typeof wp === 'undefined' || ! wp.codeEditor || typeof ChargeFormsCodeEditor === 'undefined' ) {
			return;
		}

		var css = document.getElementById( 'chargeforms-custom-css' );
		if ( css && ChargeFormsCodeEditor.css ) {
			wp.codeEditor.initialize( css, ChargeFormsCodeEditor.css );
		}

		var js = document.getElementById( 'chargeforms-custom-js' );
		if ( js && ChargeFormsCodeEditor.js ) {
			wp.codeEditor.initialize( js, ChargeFormsCodeEditor.js );
		}
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
} )();
