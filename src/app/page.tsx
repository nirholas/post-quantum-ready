import { LatticeHero } from "@/components/lattice-hero";
import { Scanner } from "@/components/scanner";

export const dynamic = "force-static";

const DESKTOP_AUTOFOCUS_SCRIPT = `(function(){try{if(!window.location.hash&&window.matchMedia&&window.matchMedia('(hover: hover) and (pointer: fine)').matches){var el=document.getElementById('domain-input');var active=document.activeElement;if(el&&(!active||active===document.body||active===document.documentElement)){el.focus({preventScroll:true});if(el.value)el.setSelectionRange(el.value.length,el.value.length);}}}catch(e){}})();`;

export default function HomePage() {
  return (
    <main className="relative isolate">
      <LatticeHero />
      <Scanner />
      <script dangerouslySetInnerHTML={{ __html: DESKTOP_AUTOFOCUS_SCRIPT }} />
    </main>
  );
}
