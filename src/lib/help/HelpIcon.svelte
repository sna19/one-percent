<script lang="ts">
	import Star from '@lucide/svelte/icons/star';
	import FilePen from '@lucide/svelte/icons/file-pen';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Target from '@lucide/svelte/icons/target';
	import Shapes from '@lucide/svelte/icons/shapes';
	import Layers from '@lucide/svelte/icons/layers';
	import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
	import CalendarPlus from '@lucide/svelte/icons/calendar-plus';
	import Plus from '@lucide/svelte/icons/plus';
	import Archive from '@lucide/svelte/icons/archive';
	import LinkIcon from '@lucide/svelte/icons/link';
	import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
	import Newspaper from '@lucide/svelte/icons/newspaper';
	import Folders from '@lucide/svelte/icons/folders';
	import Paperclip from '@lucide/svelte/icons/paperclip';
	import FolderPen from '@lucide/svelte/icons/folder-pen';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import History from '@lucide/svelte/icons/history';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import InboxIcon from '@lucide/svelte/icons/inbox';
	import Flag from '@lucide/svelte/icons/flag';
	import CalendarArrowRight from '@lucide/svelte/icons/calendar-arrow-right';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import PanelsTopLeft from '@lucide/svelte/icons/panels-top-left';
	import Anchor from '@lucide/svelte/icons/anchor';
	import Crosshair from '@lucide/svelte/icons/crosshair';
	import BadgeCheck from '@lucide/svelte/icons/badge-check';
	import Stethoscope from '@lucide/svelte/icons/stethoscope';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import Camera from '@lucide/svelte/icons/camera';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Candy from '@lucide/svelte/icons/candy';
	import Trophy from '@lucide/svelte/icons/trophy';
	import X from '@lucide/svelte/icons/x';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import CalendarRange from '@lucide/svelte/icons/calendar-range';
	import ChartLine from '@lucide/svelte/icons/chart-line';
	import Sprout from '@lucide/svelte/icons/sprout';
	import Tags from '@lucide/svelte/icons/tags';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Pin from '@lucide/svelte/icons/pin';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import House from '@lucide/svelte/icons/house';
	import type { Component } from 'svelte';
	import DayIcon from '../DayIcon.svelte';
	import { todayStr } from '../dates.js';

	let { name, size = 18 }: { name: string; size?: number } = $props();

	const MAP: Record<string, Component<{ size?: number }>> = {
		star: Star,
		note: FilePen,
		grip: GripVertical,
		map: LayoutDashboard,
		settings: SettingsIcon,
		pencil: Pencil,
		more: Ellipsis,
		left: ChevronLeft,
		right: ChevronRight,
		target: Target,
		shapes: Shapes,
		layers: Layers,
		'calendar-plus': CalendarPlus,
		plus: Plus,
		archive: Archive,
		link: LinkIcon,
		collapse: ChevronsDownUp,
		expand: ChevronsUpDown,
		feed: Newspaper,
		folders: Folders,
		paperclip: Paperclip,
		'folder-pen': FolderPen,
		history: History,
		help: CircleHelp,
		inbox: InboxIcon,
		flag: Flag,
		when: CalendarArrowRight,
		sliders: SlidersHorizontal,
		tabs: PanelsTopLeft,
		anchor: Anchor,
		crosshair: Crosshair,
		'badge-check': BadgeCheck,
		stethoscope: Stethoscope,
		'heart-pulse': HeartPulse,
		camera: Camera,
		sparkles: Sparkles,
		tags: Tags,
		candy: Candy,
		trophy: Trophy,
		x: X,
		maximize: Maximize2,
		trash: Trash2,
		'week-range': CalendarRange,
		stats: ChartLine,
		skin: Sprout,
		ate: CircleCheck,
		swap: ArrowLeftRight,
		undo: Undo2,
		pin: Pin,
		regen: RefreshCw,
		home: House
	};
	const Icon = $derived(MAP[name]);
</script>

<span class="hicon" aria-hidden="true"
	>{#if name === 'check'}<span class="box" style="width:{size}px;height:{size}px"></span>{:else if name === 'day'}<DayIcon day={Number(todayStr().slice(8))} {size} />{:else if Icon}<Icon {size} />{:else}?{/if}</span
>

<style>
	/* the card's mark box is drawn in CSS, not an icon — the same look here */
	.box {
		display: inline-block;
		box-sizing: border-box;
		border: 2px solid currentColor;
		border-radius: 6px;
	}
	.hicon {
		display: inline-flex;
		vertical-align: -3px;
		margin: 0 1px;
	}
</style>
