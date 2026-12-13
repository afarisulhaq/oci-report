<div class="backdrop" aria-hidden="true"><i></i></div>

<style>
	.backdrop { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
	i { position: absolute; width: 60rem; height: 40rem; left: calc(50% - 30rem); top: -22rem; background: radial-gradient(closest-side, color-mix(in oklab, var(--accent) 18%, transparent), transparent); animation: breathe 12s ease-in-out infinite alternate; }
	@keyframes breathe { to { transform: scale(1.18); } }
</style>
