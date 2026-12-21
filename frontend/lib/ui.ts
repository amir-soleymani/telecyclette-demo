// Shared class names for the "Warm companion" look, so every card looks the same.

// A rounded panel on the cream background. The shadow is a thin line under the
// card (like paper on a table), and print: removes the decoration on paper.
export const card =
  "rounded-3xl bg-card p-6 shadow-[0_2px_0_var(--color-line)] ring-1 ring-line print:rounded-none print:p-0 print:shadow-none print:ring-0";

// A secondary button: outlined in teal.
export const outlineButton =
  "self-start rounded-2xl border-2 border-brand px-5 py-2.5 text-lg font-bold text-brand hover:bg-brand-soft focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-brand";
