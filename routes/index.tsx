import { define } from "../utils.ts";
import Nav from "../components/Nav.tsx";
import Hero from "../components/Hero.tsx";
import WhatIsAtmosphere from "../components/WhatIsAtmosphere.tsx";
import OpenWeb from "../components/OpenWeb.tsx";
import SkyFrame from "../components/SkyFrame.tsx";
import OnePlace from "../components/OnePlace.tsx";
import Features from "../components/Features.tsx";
import BlueskySection from "../components/BlueskySection.tsx";
import SamePost from "../components/SamePost.tsx";
import Sharing from "../components/Sharing.tsx";
import YourChoice from "../components/ModerationAndAlgorithms.tsx";
import Faq from "../components/Faq.tsx";
import Trinket from "../components/Trinket.tsx";
import Footer from "../components/Footer.tsx";
import JoinAtmosphere from "../islands/JoinAtmosphere.tsx";
import { getJazAccountCount } from "../lib/jaz-account-count.ts";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";

export default define.page(async function Home(ctx) {
  const accountCount = await getJazAccountCount({ waitForInitial: false });
  return (
    <div id="page-top">
      <div class="content-layer home-sky">
        <Nav home account={buildAccountMenuProps(ctx.state)} />
        <main class="landing" id="main-content">
          <Hero />
          <WhatIsAtmosphere />
          <OpenWeb />
          <OnePlace />
          <Features />
          <BlueskySection />
          <SamePost />
          <Sharing />
          <YourChoice />
          <Faq />
          {/* Beside the island, so its updates can't reset the GIF. */}
          <div class="sky-window join-frame">
            <SkyFrame />
            <JoinAtmosphere initialSnapshot={accountCount} />
            <Trinket name="disco" />
            <Trinket name="omg" />
          </div>
        </main>
        <Footer />
      </div>
    </div>
  );
});
