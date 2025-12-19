export default function MenuHero() {
    return (
        <div className="relative w-full h-[350px] md:h-[450px] flex items-center justify-center overflow-hidden">
            <div
                className="absolute inset-0 w-full h-full bg-cover bg-center"
                style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuCxNHlm7o1RERoiXcSvvQbpPz5j8fyKDXyWU_1DPigymcvZgW3Ylpkaq168kSmK8xOBRKoimD4pFwZ18A8HzE9IdgSB-oImvk2VtbFwRoREhGkMxof4PU5xUV1J0aGdelN1B4wEYU4mVP2ScCJsnCHoXRIp18pYU8bQTiAVzfdEBHaX3Ik9Waa_VjI5zIw9gO_c_YUcxf9QKAVsDtlWWlBvk212JPQb8O1RyZ1TiIdm1ZQBrMVCW0F5EfXXQz7AY4Jn79s98BzmeFI")' }}
            ></div>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm"></div>
            <div className="relative z-10 text-center px-4 max-w-4xl">
                <span className="text-primary font-bold uppercase tracking-[0.25em] text-xs md:text-sm mb-4 block animate-pulse">Culinary Excellence</span>
                <h1 className="text-5xl md:text-7xl font-black text-white tracking-tight mb-6 drop-shadow-2xl">Our Menu</h1>
                <p className="text-gray-300 text-lg font-light leading-relaxed">A culinary journey through texture, flavor, and tradition, curated for the modern palate using only the finest seasonal ingredients.</p>
            </div>
        </div>
    );
}
