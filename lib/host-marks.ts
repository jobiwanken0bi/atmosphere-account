// The login page must not ping a user's PDS or a host-supplied image URL
// just because the account is remembered. Reuse the site's own marks.
const hostMarks = new Map([
  ["blacksky.community", "blacksky.jpg"],
  ["northsky.social", "northsky.jpg"],
  ["sprk.so", "spark.png"],
  ["tangled.org", "tangled.jpg"],
  ["pckt.cafe", "pckt.jpg"],
  ["margin.cafe", "margin.jpg"],
]);

export function bundledHostMark(domain: string): string | undefined {
  return hostMarks.get(domain.toLowerCase());
}
