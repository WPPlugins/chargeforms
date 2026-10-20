import {
	User, Mail, Type, AlignLeft, Hash, Phone, MapPin, Link, Braces, Palette,
	PenTool, Calendar, Clock, ChevronDownSquare, ListChecks, CircleDot,
	SquareCheck, LayoutGrid, Globe, Lock, Upload, Image, CalendarClock,
	ToggleLeft, Images, SquareDashed, BoxSelect, Rows3, Columns2, Repeat2,
	Folder, FileText, ShieldCheck, CircleCheck, Shield, ShieldQuestion,
	Cloud, SlidersHorizontal, Star, BarChart3, Code, TextQuote, Minus,
	SeparatorHorizontal, EyeOff, FileSearch, Award, Wand2, Save,
	ArrowUpDown, GitFork, ShoppingCart, CircleDollarSign, CreditCard,
	Receipt, Package, Tag, Truck, Percent, BadgePercent, ListPlus, Equal,
	Calculator, Sigma, Ticket, Heading, ImagePlus, FolderTree, Circle,
	Accessibility, ChevronRight, Monitor, Tablet, Smartphone,
	AlertTriangle, Info, X, CopyPlus, Eye, Trash2, MousePointerClick,
} from 'lucide-react';

/**
 * kebab-case Lucide name -> the actual imported component. Only the ~75
 * icons this plugin's field-type map (fields/lucideIcons.js) references
 * are imported by name above — `import * as` from lucide-react would
 * pull in the whole ~1500-icon library regardless of which ones a
 * computed-name lookup ends up using, since that defeats webpack's
 * tree-shaking; this table keeps the bundle to only what's actually used.
 */
const COMPONENTS = {
	user: User, mail: Mail, type: Type, 'align-left': AlignLeft, hash: Hash,
	phone: Phone, 'map-pin': MapPin, link: Link, braces: Braces, palette: Palette,
	'pen-tool': PenTool, calendar: Calendar, clock: Clock,
	'chevron-down-square': ChevronDownSquare, 'list-checks': ListChecks,
	'circle-dot': CircleDot, 'square-check': SquareCheck, 'layout-grid': LayoutGrid,
	globe: Globe, lock: Lock, upload: Upload, image: Image,
	'calendar-clock': CalendarClock, 'toggle-left': ToggleLeft, images: Images,
	'square-dashed': SquareDashed, 'box-select': BoxSelect, 'rows-3': Rows3,
	'columns-2': Columns2, 'repeat-2': Repeat2, folder: Folder, 'file-text': FileText,
	'shield-check': ShieldCheck, 'circle-check': CircleCheck, shield: Shield,
	'shield-question': ShieldQuestion, cloud: Cloud,
	'sliders-horizontal': SlidersHorizontal, star: Star, 'bar-chart-3': BarChart3,
	code: Code, 'text-quote': TextQuote, minus: Minus,
	'separator-horizontal': SeparatorHorizontal, 'eye-off': EyeOff,
	'file-search': FileSearch, award: Award, 'wand-2': Wand2, save: Save,
	'arrow-up-down': ArrowUpDown, 'git-fork': GitFork, 'shopping-cart': ShoppingCart,
	'circle-dollar-sign': CircleDollarSign, 'credit-card': CreditCard,
	receipt: Receipt, package: Package, tag: Tag, truck: Truck, percent: Percent,
	'badge-percent': BadgePercent, 'list-plus': ListPlus, equal: Equal,
	calculator: Calculator, sigma: Sigma, ticket: Ticket, heading: Heading,
	'image-plus': ImagePlus, 'folder-tree': FolderTree, circle: Circle,
	accessibility: Accessibility, 'chevron-right': ChevronRight,
	monitor: Monitor, tablet: Tablet, smartphone: Smartphone,
	'alert-triangle': AlertTriangle, info: Info, x: X,
	'copy-plus': CopyPlus, eye: Eye, 'trash-2': Trash2,
	'mouse-pointer-click': MousePointerClick,
};

/**
 * Renders a Lucide icon by its kebab-case name (the same names used in
 * design_handoff_chargeforms's .dc.html files' `data-lucide="…"`
 * attributes). Falls back to Circle for any name not in COMPONENTS —
 * matches the fallback pattern lucideIconForType() already uses one
 * level up, so a typo'd/unmapped name reads as "a plain circle showed up
 * somewhere" rather than a hard crash.
 */
export default function Icon( { name, size = 16, className, strokeWidth = 1.9, ...rest } ) {
	const Component = COMPONENTS[ name ] || Circle;
	return <Component size={ size } className={ className } strokeWidth={ strokeWidth } aria-hidden="true" { ...rest } />;
}
