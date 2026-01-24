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
      <section className="py-20 border-y border-brand-border bg-brand-surface/20">
        <div className="max-w-7xl mx-auto px-6 flex flex-col items-center">
          <p className="text-brand-text-muted uppercase tracking-[0.3em] text-xs font-bold mb-10">
            Trusted by Modern Restaurants
          </p>
          <div className="flex flex-wrap justify-center gap-12 md:gap-24 opacity-40 grayscale group hover:grayscale-0 transition-all">
            <div className="text-2xl font-black text-white">RESTAURANT A</div>
            <div className="text-2xl font-black text-white">RESTAURANT B</div>
            <div className="text-2xl font-black text-white">RESTAURANT C</div>
            <div className="text-2xl font-black text-white">RESTAURANT D</div>
          </div>
        </div>
      </section>

      <DemoForm />
      <Footer />
    </main>
  );
}
