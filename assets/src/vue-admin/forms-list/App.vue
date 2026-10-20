<template>
	<div class="fc-vue-forms">
		<div class="fc-vue-forms__toolbar">
			<el-select v-model="status" placeholder="All Statuses" aria-label="Filter by status" style="width: 160px" @change="load">
				<el-option label="All Statuses" value="all" />
				<el-option label="Active" value="published" />
				<el-option label="Inactive" value="draft" />
			</el-select>

			<el-select v-model="sort" aria-label="Sort forms" style="width: 160px" @change="load">
				<el-option label="Newest First" value="newest" />
				<el-option label="Oldest First" value="oldest" />
				<el-option label="Title A–Z" value="title_asc" />
				<el-option label="Title Z–A" value="title_desc" />
			</el-select>

			<!-- roadmap issue #25 ("Vue Forms List Is Partial") — the PHP
			     forms-list fallback page has a category (Multi-step Form)
			     filter and a date-range filter this screen was missing
			     entirely, even though Form::query() has always supported
			     both. -->
			<el-select v-model="category" placeholder="All Categories" aria-label="Filter by category" style="width: 170px" @change="load">
				<el-option label="All Categories" value="all" />
				<el-option label="Multi-step Form" value="multistep" />
			</el-select>

			<el-select v-model="datePreset" aria-label="Filter by date" style="width: 150px" @change="load">
				<el-option label="All Time" value="all" />
				<el-option label="Today" value="today" />
				<el-option label="Yesterday" value="yesterday" />
				<el-option label="Last Week" value="last_week" />
				<el-option label="Last Month" value="last_month" />
				<el-option label="Custom Range" value="custom" />
			</el-select>

			<template v-if="datePreset === 'custom'">
				<el-date-picker v-model="customFrom" type="date" placeholder="From" aria-label="Custom range start" style="width: 140px" @change="load" />
				<el-date-picker v-model="customTo" type="date" placeholder="To" aria-label="Custom range end" style="width: 140px" @change="load" />
			</template>

			<el-input
				v-model="search"
				placeholder="Search forms…"
				aria-label="Search forms"
				:prefix-icon="Search"
				style="width: 240px"
				@keyup.enter="load"
			/>

			<el-button type="primary" plain @click="load">Filter</el-button>
		</div>

		<div class="fc-vue-forms__table-scroll">
		<el-table v-loading="loading" :data="items" style="width: 100%; min-width: 1100px" stripe>
			<template #empty>
				<div class="fc-vue-forms__empty">
					<p v-if="hasActiveFilters">No forms match your search or filter.</p>
					<p v-else>No forms yet.</p>
					<el-button v-if="hasActiveFilters" size="small" @click="clearFilters">Clear filters</el-button>
				</div>
			</template>

			<el-table-column prop="id" label="ID" width="70">
				<template #default="{ row }">#{{ row.id }}</template>
			</el-table-column>

			<el-table-column label="Title" min-width="220">
				<template #default="{ row }">
					<a :href="editUrl( row.id )" class="fc-vue-forms__title">{{ row.title }}</a>
					<el-tooltip v-if="row.has_payment" content="Collects payment" placement="top">
						<el-icon class="fc-vue-forms__payment-icon"><Money /></el-icon>
					</el-tooltip>
				</template>
			</el-table-column>

			<el-table-column label="Shortcode" width="170">
				<template #default="{ row }">
					<button
						type="button"
						class="fc-vue-forms__shortcode"
						:class="{ 'is-copied': copiedId === row.id }"
						:aria-label="`Copy shortcode for ${ row.title }`"
						@click="copyShortcode( row )"
					>
						<code>[chargeforms id="{{ row.id }}"]</code>
					</button>
				</template>
			</el-table-column>

			<el-table-column width="130">
				<template #header>
					Entries
					<el-tooltip content="Unread / Total entries" placement="top">
						<el-icon class="fc-vue-forms__col-info"><QuestionFilled /></el-icon>
					</el-tooltip>
				</template>
				<template #default="{ row }">
					<a :href="entriesUrl( row.id )" class="fc-vue-forms__entries-link">
						<span v-if="row.unread_entries" class="fc-vue-forms__unread">{{ row.unread_entries }} / </span>{{ row.entries }}
					</a>
				</template>
			</el-table-column>

			<el-table-column label="Status" width="140">
				<template #default="{ row }">
					<el-switch
						:model-value="row.status === 'published'"
						:aria-label="`Toggle active status for ${ row.title }`"
						active-text="Active"
						inline-prompt
						:loading="togglingId === row.id"
						@change="toggleStatus( row )"
					/>
				</template>
			</el-table-column>

			<el-table-column label="Updated" width="140">
				<template #default="{ row }">{{ formatDate( row.updated_at ) }}</template>
			</el-table-column>

			<el-table-column label="" width="260">
				<template #default="{ row }">
					<el-button size="small" :href="editUrl( row.id )" tag="a" :aria-label="`Edit ${ row.title }`">Edit</el-button>
					<el-button size="small" text :aria-label="`Duplicate ${ row.title }`" @click="duplicate( row )">Duplicate</el-button>
					<el-dropdown trigger="click">
						<el-button size="small" text :aria-label="`More actions for ${ row.title }`">More</el-button>
						<template #dropdown>
							<el-dropdown-menu>
								<el-dropdown-item><a :href="row.settings_url" class="fc-vue-forms__dropdown-link">Settings</a></el-dropdown-item>
								<el-dropdown-item><a :href="row.preview_url" target="_blank" rel="noopener noreferrer" class="fc-vue-forms__dropdown-link">Preview</a></el-dropdown-item>
								<el-dropdown-item><a :href="row.export_url" class="fc-vue-forms__dropdown-link">Export</a></el-dropdown-item>
							</el-dropdown-menu>
						</template>
					</el-dropdown>
					<el-button size="small" text type="danger" :aria-label="`Delete ${ row.title }`" @click="confirmDelete( row )">Delete</el-button>
				</template>
			</el-table-column>
		</el-table>
		</div>

		<div class="fc-vue-forms__pagination">
			<el-pagination
				v-model:current-page="page"
				v-model:page-size="perPage"
				:total="total"
				:page-sizes="[10, 20, 50, 100]"
				layout="total, sizes, prev, pager, next, jumper"
				@current-change="load"
				@size-change="load"
			/>
		</div>
	</div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { Search, QuestionFilled, Money } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';

const config = window.ChargeFormsVueConfig || {};

const items = ref( [] );
const total = ref( 0 );
const page = ref( 1 );
const perPage = ref( 10 );
const status = ref( 'all' );
const sort = ref( 'newest' );
const search = ref( '' );
const category = ref( 'all' );
const datePreset = ref( 'all' );
const customFrom = ref( null );
const customTo = ref( null );
const loading = ref( false );
const togglingId = ref( null );
const copiedId = ref( null );

const hasActiveFilters = computed( () => (
	status.value !== 'all' || search.value !== '' || category.value !== 'all' || datePreset.value !== 'all'
) );

function clearFilters() {
	status.value = 'all';
	search.value = '';
	category.value = 'all';
	datePreset.value = 'all';
	customFrom.value = null;
	customTo.value = null;
	page.value = 1;
	load();
}

function editUrl( id ) {
	return `${ config.adminUrl }admin.php?page=chargeforms-builder&form_id=${ id }`;
}

function entriesUrl( id ) {
	return `${ config.adminUrl }admin.php?page=chargeforms-entries&form_id=${ id }`;
}

/** Mirrors the legacy PHP forms-list table's .chargeforms-shortcode-chip click-to-copy affordance (class-forms-list-page.php) — the Vue rewrite previously rendered this as static, unselectable-in-one-click text. */
async function copyShortcode( row ) {
	try {
		await navigator.clipboard.writeText( `[chargeforms id="${ row.id }"]` );
		copiedId.value = row.id;
		setTimeout( () => { if ( copiedId.value === row.id ) copiedId.value = null; }, 1400 );
	} catch ( e ) {
		ElMessage.error( 'Could not copy shortcode.' );
	}
}

function formatDate( iso ) {
	if ( ! iso ) return '';
	const d = new Date( iso.replace( ' ', 'T' ) );
	return d.toLocaleDateString( undefined, { month: 'short', day: 'numeric', year: 'numeric' } );
}

async function apiFetch( path, options = {} ) {
	const res = await fetch( `${ config.restUrl }${ path }`, {
		...options,
		headers: {
			'X-WP-Nonce': config.nonce,
			'Content-Type': 'application/json',
			...( options.headers || {} ),
		},
	} );
	if ( ! res.ok ) throw new Error( `Request failed: ${ res.status }` );
	return res.json();
}

/** Mirrors admin/class-forms-list-page.php's resolve_date_preset() so both screens' presets mean the same thing — [ date_from, date_to ] as 'Y-m-d' strings, or [ '', '' ] for 'all'/an incomplete custom range. */
function resolveDateRange() {
	const toYmd = ( d ) => d.toISOString().slice( 0, 10 );
	const today = new Date();
	const daysAgo = ( n ) => { const d = new Date( today ); d.setDate( d.getDate() - n ); return d; };

	switch ( datePreset.value ) {
		case 'today':
			return [ toYmd( today ), toYmd( today ) ];
		case 'yesterday': {
			const y = toYmd( daysAgo( 1 ) );
			return [ y, y ];
		}
		case 'last_week':
			return [ toYmd( daysAgo( 7 ) ), toYmd( today ) ];
		case 'last_month':
			return [ toYmd( daysAgo( 30 ) ), toYmd( today ) ];
		case 'custom':
			return customFrom.value && customTo.value ? [ toYmd( new Date( customFrom.value ) ), toYmd( new Date( customTo.value ) ) ] : [ '', '' ];
		default: // 'all'
			return [ '', '' ];
	}
}

async function load() {
	loading.value = true;
	try {
		const [ dateFrom, dateTo ] = resolveDateRange();
		const params = new URLSearchParams( {
			status: status.value,
			sort: sort.value,
			search: search.value,
			category: category.value === 'all' ? '' : category.value,
			date_from: dateFrom,
			date_to: dateTo,
			page: page.value,
			per_page: perPage.value,
		} );
		const result = await apiFetch( `/forms/query?${ params }` );
		items.value = result.items.map( ( f ) => ( { ...f, entries: f.entries ?? 0 } ) );
		total.value = result.total;
	} catch ( e ) {
		ElMessage.error( 'Could not load forms.' );
	} finally {
		loading.value = false;
	}
}

async function toggleStatus( row ) {
	togglingId.value = row.id;
	const newStatus = row.status === 'published' ? 'draft' : 'published';
	try {
		await apiFetch( `/forms/${ row.id }/status`, {
			method: 'PATCH',
			body: JSON.stringify( { status: newStatus } ),
		} );
		row.status = newStatus;
	} catch ( e ) {
		ElMessage.error( 'Could not update status.' );
	} finally {
		togglingId.value = null;
	}
}

async function duplicate( row ) {
	try {
		await apiFetch( `/forms/${ row.id }/duplicate`, { method: 'POST' } );
		ElMessage.success( 'Form duplicated.' );
		load();
	} catch ( e ) {
		ElMessage.error( 'Could not duplicate form.' );
	}
}

async function confirmDelete( row ) {
	try {
		await ElMessageBox.confirm(
			`Type the form's title to confirm: this deletes "${ row.title }" and all of its entries. This cannot be undone.`,
			'Delete Form',
			{ confirmButtonText: 'Delete', confirmButtonClass: 'el-button--danger', cancelButtonText: 'Cancel' }
		);
		await apiFetch( `/forms/${ row.id }`, { method: 'DELETE' } );
		ElMessage.success( 'Form deleted.' );
		load();
	} catch ( e ) {
		// User cancelled — no-op.
	}
}

onMounted( load );
</script>
