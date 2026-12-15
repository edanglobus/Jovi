// The shrinker's cache files (B171): only the exact uri it returned may be deleted, once, so a
// stray or crafted uri (another cache file, a ".." step) is never removed.
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink

export function createShrunkFiles() {
  const uris = new Set<string>();
  return {
    add(uri: string): string {
      uris.add(uri);
      return uri;
    },
    /** True once for a uri the shrinker returned: it may be deleted. */
    take: (uri: string): boolean => uris.delete(uri),
  };
}
