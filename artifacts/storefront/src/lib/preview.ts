/**
 * True only in the special "Claude preview" build made by
 * scripts/build-claude-preview.mjs: a copy of the site that runs as a private
 * page inside Claude, with a snapshot of the products, a pretend cart and
 * checkout switched off. Always false on the real site.
 */
export const IS_CLAUDE_PREVIEW = import.meta.env.VITE_CLAUDE_PREVIEW === '1';
