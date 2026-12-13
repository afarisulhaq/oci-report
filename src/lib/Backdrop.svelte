<script lang="ts">
	const bits = ['oci compute instance list', 'VM.Standard.A1.Flex', '4 OCPU · 24 GB', 'cron: 0 7 * * *', 'ap-batam-1', 'Block Volume 200 GB', 'cost: 0.00', 'instance principal', '$ systemctl status', 'egress 10 TB'];
</script>

<div class="backdrop" aria-hidden="true">
	<i></i><i></i>
	{#each bits as b, n (b)}
		<span style="left:{(n * 37 + 4) % 88}%; top:{(n * 53 + 7) % 92}%; animation-delay:-{n * 1.3}s">{b}</span>
	{/each}
</div>

<style>
	.backdrop { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
	span { position: absolute; font: 13px var(--mono); color: var(--muted); opacity: 0.2; white-space: nowrap; animation: float 9s ease-in-out infinite; }
	i { position: absolute; width: 46rem; height: 46rem; border-radius: 50%; background: radial-gradient(closest-side, color-mix(in oklab, var(--accent) 20%, transparent), transparent); top: -22rem; left: -10rem; animation: breathe 12s ease-in-out infinite alternate; }
	i + i { top: auto; left: auto; right: -18rem; bottom: -24rem; background: radial-gradient(closest-side, color-mix(in oklab, var(--oxide) 16%, transparent), transparent); animation-delay: -6s; }
	@keyframes float { 50% { transform: translateY(-14px); } }
	@keyframes breathe { to { transform: scale(1.18); } }
</style>
