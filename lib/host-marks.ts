// The login page must not ping a user's PDS or a host-supplied image URL
// just because the account is remembered. Reuse the site's own marks.
export const HOST_MARKS: ReadonlyMap<string, string> = new Map([
  ["blacksky.community", "blacksky.jpg"],
  // Redrawn from the avatar on https://bsky.app/profile/eurosky.social
  ["eurosky.social", "eurosky.png"],
  ["northsky.social", "northsky.jpg"],
  ["sprk.so", "spark.png"],
  ["tangled.org", "tangled.jpg"],
  ["pckt.cafe", "pckt.jpg"],
  ["margin.cafe", "margin.jpg"],
  // These have no picture on Bluesky, or a broken one. Each is the host's own
  // logo, from its website or profile on 17 December 2026.
  ["pds.agave.technology", "hosts/agave.webp"],
  ["gist.afrilingua.ai", "hosts/afrilingua.webp"],
  ["aster.id", "hosts/aster.webp"],
  ["bytescape.social", "hosts/bytescape.webp"],
  ["pds.clear.community", "hosts/clearcommunity.webp"],
  ["pds.coldwa.st", "hosts/coldwast.webp"],
  ["pds.cuddlepile.eu", "hosts/cuddlepile.webp"],
  ["pds.delve.town", "hosts/delve.webp"],
  ["pds.dinakernel.com", "hosts/dina.webp"],
  ["pds.dogpark.space", "hosts/dogpark.webp"],
  ["pds.ebil.club", "hosts/ebil.webp"],
  ["fazen.social", "hosts/fazen.webp"],
  ["pds.feedclassic.com", "hosts/feedclassic.webp"],
  ["peopleandplanet.id", "hosts/goodmarket.webp"],
  ["grilledcheese.app", "hosts/grilledcheese.webp"],
  ["social.groovyverse.com", "hosts/groovyverse.webp"],
  ["iiinova.com", "hosts/iiinova.webp"],
  ["jockstrap.cloud", "hosts/jockstrap.webp"],
  ["pds.jessyos.com", "hosts/jessy.webp"],
  ["pds.kart.sh", "hosts/kart.webp"],
  ["pds.kartar.ai", "hosts/kartar.webp"],
  ["pds.kinspaces.social", "hosts/kinspaces.webp"],
  ["groups.kinspaces.social", "hosts/kinspaces.webp"],
  ["pds.notorganic.info", "hosts/notorganic.webp"],
  ["pds.oniondao.dev", "hosts/oniondao.webp"],
  ["etna.pyroclastic.cloud", "hosts/pyroclastic.webp"],
  ["seiran.org", "hosts/seiran.webp"],
  ["serverless.social", "hosts/serverless.webp"],
  ["pds.starhaven.dev", "hosts/starhaven.webp"],
  ["snrd.social", "hosts/sunred.webp"],
  ["pds.techne.town", "hosts/techne.webp"],
  ["pds.touchgrass.network", "hosts/touchgrass.webp"],
  ["pds.verifiedletters.com", "hosts/verifiedletters.webp"],
  ["pds.voxcrowd.app", "hosts/voxcrowd.webp"],
  ["pds.vulpe.systems", "hosts/vulpe.webp"],
  ["social.w3bs.org", "hosts/w3bs.webp"],
  ["pds.workolio.app", "hosts/workolio.webp"],
  // Their own Bluesky pictures, from 22 December 2026.
  ["2ndscreen.social", "hosts/2ndscreen.webp"],
  ["coseeker.org", "hosts/coseeker.webp"],
  ["pds.oso.social", "hosts/oso.webp"],
  ["pds.radial.fan", "hosts/radial.webp"],
  ["pds.wsocial.network", "hosts/wsocial.webp"],
  // Their own logos, from their websites on 22 December 2026.
  ["gh1.host.atmo.garden", "hosts/atmogarden.webp"],
  ["pds1.host.atmo.social", "hosts/atmosocial.webp"],
  ["pds.chicago.com", "hosts/chicago.webp"],
  ["greenhouse.lgbt", "hosts/greenhouse.webp"],
  ["pds.kakuna.garden", "hosts/kakuna.webp"],
  ["arc.shxre.one", "hosts/shxre.webp"],
  ["sparknexus.tech", "hosts/sparknexus.webp"],
]);

export function bundledHostMark(domain: string): string | undefined {
  return HOST_MARKS.get(domain.toLowerCase());
}
