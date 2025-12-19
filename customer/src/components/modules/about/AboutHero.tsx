export default function AboutHero() {
    return (
        <section className="w-full flex justify-center px-4 md:px-10 py-8 md:py-12">
            <div className="w-full max-w-[1280px]">
                <div
                    className="relative flex min-h-[500px] flex-col gap-6 bg-cover bg-center bg-no-repeat rounded-[2rem] items-center justify-center p-8 overflow-hidden shadow-2xl ring-1 ring-white/5"
                    style={{ backgroundImage: 'linear-gradient(rgba(0, 0, 0, 0.4) 0%, rgba(0, 0, 0, 0.7) 100%), url("https://lh3.googleusercontent.com/aida-public/AB6AXuB2d-aaPKIB2Xg0zYOD-WxW82Q9oqGQeKRNmbymlMDZRJbdp5MKwqaTGIyRAs_-sC2dswc83Pk_zAEJb4x3TOM4wXmM4jcdKuUL7OmCH5TYMKhKLEzMDMdHyo-iZFQw-IEe2HscUvK9ZtjcVtpAx3TYkfyNwFQ_A9DFvns-9j1fnW7Wr1QnH3GeibjeizqlVcZwoTvzCVH7y0dkD93T8DZU_jKGrD53L7pl96PvM3AkeQT83RdcX1CMQA-pX2PCyG2jxCEOl5x798w")' }}
                >
                    <div className="absolute inset-0 border-[1px] border-white/10 rounded-[2rem] m-4 pointer-events-none"></div>
                    <div className="flex flex-col gap-6 text-center max-w-3xl relative z-10">
                        <span className="text-primary font-bold tracking-[0.2em] uppercase text-xs md:text-sm">Est. 2015</span>
                        <h1 className="text-white text-5xl md:text-6xl lg:text-7xl font-bold leading-tight tracking-tight">
                            Taste the <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-primary-light to-primary">Tradition</span>
                        </h1>
                        <p className="text-white/80 text-lg md:text-xl font-light leading-relaxed max-w-2xl mx-auto">
                            Where culinary excellence meets warm hospitality. Experience farm-to-table freshness in every bite within an atmosphere of refined elegance.
                        </p>
                        <div className="pt-4">
                            <span className="material-symbols-outlined text-white/50 animate-bounce">keyboard_arrow_down</span>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
