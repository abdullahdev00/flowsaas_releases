import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { Features } from "@/components/Features";
import { Ecosystem } from "@/components/Ecosystem";
import { Infrastructure } from "@/components/Infrastructure";
import { DemoForm } from "@/components/DemoForm";
import { Footer } from "@/components/Footer";

export default function Home() {
  return (
    <main className="min-h-screen">
      <Navbar />
      <Hero />
      <Features />
      <Ecosystem />
      <Infrastructure />

      {/* Social Proof Section */}
      <section className="border-y border-[var(--border)] bg-[var(--surface)]">
        <div className="max-w-7xl mx-auto px-6 flex flex-col items-center">
          <p className="text-[var(--color-brand-text-muted)] uppercase tracking-[0.5em] text-[10px] font-black mb-16">
            Trusted by Modern Restaurants
          </p>
          <div className="flex flex-wrap justify-center gap-12 md:gap-24 opacity-30 grayscale group hover:grayscale-0 transition-all font-black text-2xl text-[var(--foreground)]">
            <div className="tracking-tighter uppercase italic">RESTAURANT A</div>
            <div className="tracking-tighter uppercase italic">RESTAURANT B</div>
            <div className="tracking-tighter uppercase italic">RESTAURANT C</div>
            <div className="tracking-tighter uppercase italic">RESTAURANT D</div>
          </div>
        </div>
      </section>

      <DemoForm />
      <Footer />
    </main>
  );
}
