// Run as the operator. Read {publicKey, admins: [email, ...], sysops: [id, ...]}
// on stdin. Write to a new private file. Never log the input or directory.
import { readFileSync, writeFileSync } from "node:fs";
import { createHmac } from "node:crypto";

const [source, destination] = process.argv.slice(2);
const { key, users } = JSON.parse(readFileSync(source, "utf8"));
const { publicKey, admins, sysops } = JSON.parse(readFileSync(0, "utf8"));
if (!/^[\w-]{43}$/.test(publicKey) || !/^[a-f0-9]{64}$/.test(key) || !Array.isArray(users) ||
    !Array.isArray(sysops) || !sysops.every(id => Number.isSafeInteger(id) && id > 0) ||
    !Array.isArray(admins) || !admins.every(value => /^[^@\s]+@[^@\s]+$/.test(value))) throw Error("Invalid enrollment configuration");
const adminDigests = admins.map(email => createHmac("sha256", Buffer.from(key, "hex")).update(email.toLowerCase()).digest("hex"));
const matches = adminDigests.map(digest => users.filter(row => row.digest === digest));
if (matches.some(rows => rows.length > 1 && rows.filter(row => sysops.includes(row.id)).length !== 1)) throw Error("Review ambiguous administrator addresses");
writeFileSync(destination, JSON.stringify({ key, users, publicKey, adminDigests, sysops }), { flag: "wx", mode: 0o600 });
console.log({ eligible: users.length, adminMatches: matches.map(rows => rows.length), eligibleSysops: users.filter(row => sysops.includes(row.id)).length });
