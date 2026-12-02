import net from "net";

export interface ParsedAddress {
    host: string;
    port: number | null;
}

/**
 * Normalise user input for a server address.
 * Strips surrounding <>, whitespace, a URL scheme and trailing slashes, and splits off a ":port" suffix.
 * Returns null if the result is not a valid hostname or IP address.
 */
export function parseAddress(input: string): ParsedAddress | null {
    let value = input.trim().replace(/^<|>$/g, "").trim();
    value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/\/+$/, "");

    let port: number | null = null;

    // [IPv6]:port or [IPv6]
    const bracketed = value.match(/^\[([^\]]+)\](?::(\d+))?$/);
    if (bracketed) {
        value = bracketed[1];
        port = bracketed[2] ? Number(bracketed[2]) : null;
    } else if (!net.isIPv6(value)) {
        // host:port (a bare IPv6 address has several colons and is left alone)
        const hostPort = value.match(/^([^:]+):(\d+)$/);
        if (hostPort) {
            value = hostPort[1];
            port = Number(hostPort[2]);
        }
    }

    if (port !== null && (port < 1 || port > 65535)) return null;
    if (net.isIP(value)) return { host: value, port };
    if (isValidHostname(value)) return { host: value.toLowerCase(), port };
    return null;
}

function isValidHostname(host: string): boolean {
    if (host.length === 0 || host.length > 253) return false;
    const labels = host.replace(/\.$/, "").split(".");
    return labels.every((label) => /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?$/i.test(label));
}

/**
 * True if the address cannot be reached from the public internet (private, loopback, link-local, CGNAT, etc.)
 */
export function isNonPublicAddress(host: string): boolean {
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;

    if (net.isIPv4(host)) {
        const [a, b] = host.split(".").map(Number);
        return (
            a === 0 || // "this" network
            a === 10 || // private
            a === 127 || // loopback
            (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
            (a === 169 && b === 254) || // link-local
            (a === 172 && b >= 16 && b <= 31) || // private
            (a === 192 && b === 168) // private
        );
    }

    if (net.isIPv6(host)) {
        const h = host.toLowerCase();
        return (
            h === "::" ||
            h === "::1" ||
            /^f[cd]/.test(h) || // unique local fc00::/7
            /^fe[89ab]/.test(h) || // link-local fe80::/10
            h.startsWith("::ffff:") // IPv4-mapped; treat conservatively
        );
    }

    return false;
}

/**
 * Format a stored host/port for display, omitting the default port and bracketing IPv6 addresses
 */
export function formatAddress(host: string, port: string | number): string {
    const displayHost = net.isIPv6(host) ? `[${host}]` : host;
    return String(port) === "25565" ? displayHost : `${displayHost}:${port}`;
}
