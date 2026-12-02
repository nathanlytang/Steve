import { test } from "node:test";
import assert from "node:assert/strict";
import { formatAddress, isNonPublicAddress, parseAddress } from "../src/util/address.js";

test("parseAddress normalises hostnames and URLs", () => {
    assert.deepEqual(parseAddress("play.example.com"), { host: "play.example.com", port: null });
    assert.deepEqual(parseAddress(" <Play.Example.com> "), { host: "play.example.com", port: null });
    assert.deepEqual(parseAddress("https://mc.example.com/"), { host: "mc.example.com", port: null });
});

test("parseAddress splits host:port", () => {
    assert.deepEqual(parseAddress("203.0.113.5:25566"), { host: "203.0.113.5", port: 25566 });
    assert.deepEqual(parseAddress("[2001:db8::1]:25565"), { host: "2001:db8::1", port: 25565 });
    assert.deepEqual(parseAddress("2001:db8::1"), { host: "2001:db8::1", port: null });
});

test("parseAddress rejects invalid input", () => {
    for (const input of ["", "bad host", "a..b", "mc.example.com:0", "mc.example.com:99999", "-bad.example.com"]) {
        assert.equal(parseAddress(input), null, input);
    }
});

test("isNonPublicAddress flags private, loopback and local addresses", () => {
    for (const host of ["10.0.0.5", "127.0.0.1", "192.168.1.1", "172.16.0.1", "172.31.255.255", "100.64.0.1", "169.254.1.1", "0.0.0.0", "localhost", "server.local", "::1", "fd00::1", "fe80::1"]) {
        assert.equal(isNonPublicAddress(host), true, host);
    }
});

test("isNonPublicAddress allows public addresses and hostnames", () => {
    for (const host of ["203.0.113.5", "172.32.0.1", "100.128.0.1", "10.play.example.com", "play.example.com", "2001:db8::1"]) {
        assert.equal(isNonPublicAddress(host), false, host);
    }
});

test("formatAddress omits the default port and brackets IPv6", () => {
    assert.equal(formatAddress("play.example.com", "25565"), "play.example.com");
    assert.equal(formatAddress("play.example.com", 25570), "play.example.com:25570");
    assert.equal(formatAddress("2001:db8::1", "25566"), "[2001:db8::1]:25566");
});
