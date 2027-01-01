const overlay = 'rounded-lg shadow-(--app-shadow-overlay)'
const field = 'bg-(--app-field) shadow-(--app-shadow-control) focus-visible:ring-inverted/70 focus-visible:outline-0'
// A tinted box makes every notice shout. The icon carries the color, and the text stays readable.
const quietAlert = {
  root: 'bg-default ring ring-default [--tw-ring-inset:initial]! shadow-(--app-shadow-card)',
  title: 'text-highlighted',
  description: 'text-muted opacity-100',
}

// Same text size as the buttons next to them.
const small = { size: 'sm' as const, fixed: false, class: { base: 'md:text-sm/4' } }

export default defineAppConfig({
  icon: {
    // Lucide's 2px strokes look heavy at the 16px this app shows them at.
    customize: (content: string, _name?: string, prefix?: string) =>
      prefix === 'lucide' ? content.replaceAll('stroke-width="2"', 'stroke-width="1.75"') : content,
  },
  ui: {
    colors: {
      warning: 'amber',
    },
    button: {
      variants: {
        size: {
          sm: { base: 'text-sm/4', leadingIcon: 'size-3.5', trailingIcon: 'size-3.5' },
          md: { leadingIcon: 'size-4', trailingIcon: 'size-4' },
          lg: { leadingIcon: 'size-4', trailingIcon: 'size-4' },
        },
      },
      compoundVariants: [
        { color: 'neutral', variant: 'solid', class: 'shadow-xs hover:bg-inverted/85' },
        { color: 'neutral', variant: 'outline', class: 'bg-default hover:bg-elevated shadow-(--app-shadow-control)' },
        // Starts something: a new project, a new variable. Solid is kept for what saves or confirms it.
        { color: 'neutral', variant: 'subtle', class: 'lit ring-0 text-highlighted shadow-sm hover:brightness-97 active:translate-y-px dark:hover:brightness-125' },
        // `lit` draws its edge as a border, which would make the button taller than its neighbors.
        { color: 'neutral', variant: 'subtle', size: 'sm', class: 'px-[9px] py-[5px]' },
        { color: 'error', variant: 'solid', class: 'bg-red-600 text-white shadow-xs hover:bg-red-600/85 disabled:bg-red-600 aria-disabled:bg-red-600' },
      ],
    },
    input: { compoundVariants: [small, { variant: 'outline', class: { base: field } }] },
    textarea: { compoundVariants: [{ variant: 'outline', class: { base: field } }] },
    select: {
      slots: { content: overlay },
      compoundVariants: [small, { variant: 'outline', class: { base: field } }],
    },
    selectMenu: {
      slots: { content: overlay },
      compoundVariants: [small, { variant: 'outline', class: { base: field } }],
    },
    dropdownMenu: { slots: { content: overlay } },
    contextMenu: { slots: { content: overlay } },
    popover: { slots: { content: overlay } },
    tooltip: { slots: { content: 'rounded-md' } },
    modal: {
      slots: {
        overlay: 'bg-black/40 dark:bg-black/60 backdrop-blur-[2px]',
        content: 'shadow-(--app-shadow-overlay)',
        header: 'min-h-0 items-start px-5 py-4 sm:px-5',
        body: 'p-5 sm:p-5',
        footer: 'bg-muted px-5 py-3 sm:px-5',
        title: 'text-base',
      },
      variants: {
        fullscreen: { false: { content: 'rounded-xl' } },
      },
    },
    card: {
      slots: { root: 'shadow-(--app-shadow-card)' },
      variants: {
        variant: { subtle: { root: 'bg-default' } },
      },
    },
    alert: {
      compoundVariants: (['primary', 'neutral', 'info', 'success', 'warning', 'error'] as const).flatMap(color =>
        (['soft', 'subtle'] as const).map(variant => ({ color, variant, class: quietAlert }))),
    },
    badge: {
      variants: {
        size: {
          xs: { base: 'px-1.5 py-0 text-[11px]/4' },
          sm: { base: 'px-1.5 py-0.5 text-xs/4' },
          md: { base: 'rounded-sm px-1.5 py-0.5 text-xs/4', leadingIcon: 'size-3', trailingIcon: 'size-3' },
        },
      },
      compoundVariants: [{ color: 'neutral', variant: 'subtle', class: 'bg-elevated text-toned ring-default' }],
      defaultVariants: { color: 'neutral' },
    },
    tabs: {
      variants: {
        size: { md: { leadingIcon: 'size-4' } },
      },
      compoundVariants: [
        { variant: 'link', class: { list: 'gap-6 px-0 pt-0', trigger: 'px-0' } },
        // A raised tab instead of a solid white one, which reads as a primary button.
        { color: 'neutral', variant: 'pill', class: { indicator: 'bg-default ring ring-accented dark:bg-accented', trigger: 'data-[state=active]:text-highlighted' } },
      ],
      defaultVariants: { color: 'neutral' },
    },
    table: {
      slots: {
        root: 'panel',
        base: 'table-fixed min-w-3xl w-full',
        separator: 'bg-(--ui-border)',
        tbody: '[&>tr]:transition-colors [&>tr]:hover:bg-muted',
        th: 'h-10 px-4 py-0 text-xs font-normal text-muted first:pl-[max(1rem,var(--app-gutter))] last:pr-[max(1rem,var(--app-gutter))]',
        td: 'h-12 px-4 py-2 text-default first:font-medium first:text-highlighted first:pl-[max(1rem,var(--app-gutter))] last:pr-[max(1rem,var(--app-gutter))]',
        empty: 'py-12',
      },
    },
  },
})
