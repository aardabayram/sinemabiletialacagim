interface Cookie {
  name: string;
  value: string;
  domain: string;
  path: string;
}

export class CookieJar {
  private cookies = new Map<string, Cookie>();

  absorb(url: string, setCookieHeader: string): void {
    const parts = setCookieHeader.split(";").map((s) => s.trim());
    const [nameValue] = parts;
    if (!nameValue) return;
    const eq = nameValue.indexOf("=");
    if (eq === -1) return;
    const name = nameValue.slice(0, eq);
    const value = nameValue.slice(eq + 1);
    const host = new URL(url).hostname;
    let domain = host;
    let path = "/";
    for (const p of parts.slice(1)) {
      const [k, v] = p.split("=");
      if (!k) continue;
      const kl = k.toLowerCase();
      if (kl === "domain" && v) domain = v.replace(/^\./, "");
      else if (kl === "path" && v) path = v;
    }
    this.cookies.set(`${domain}|${name}`, { name, value, domain, path });
  }

  headerFor(url: string): string {
    const host = new URL(url).hostname;
    const matched: string[] = [];
    for (const c of this.cookies.values()) {
      if (host === c.domain || host.endsWith("." + c.domain)) {
        matched.push(`${c.name}=${c.value}`);
      }
    }
    return matched.join("; ");
  }
}
