/** Decorative layers reuse one cacheable silhouette. Keep the order stable
 * when a compact viewport hides the low cloud. */
export default function GlassClouds() {
  return (
    <div class="cloud-layer" aria-hidden="true">
      <span class="glass-cloud cloud-north" />
      <span class="glass-cloud cloud-east" />
      <span class="glass-cloud cloud-west" />
      <span class="glass-cloud cloud-south" />
      <span class="glass-cloud cloud-low" />
    </div>
  );
}
