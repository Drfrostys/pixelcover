/**
 * Tracks object URLs created during image decoding and export preview rendering
 * so every URL is explicitly revoked on replacement, clearing, or disposal.
 */
export class ObjectUrlRegistry {
  private readonly active = new Set<string>();

  create(blob: Blob): string {
    const url = URL.createObjectURL(blob);
    this.active.add(url);
    return url;
  }

  revoke(url: string | null | undefined): void {
    if (!url) return;
    if (this.active.has(url)) {
      this.active.delete(url);
    }
    URL.revokeObjectURL(url);
  }

  revokeAll(): void {
    for (const url of this.active) {
      URL.revokeObjectURL(url);
    }
    this.active.clear();
  }

  activeCount(): number {
    return this.active.size;
  }
}
