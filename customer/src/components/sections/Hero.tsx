import { Link } from 'react-router-dom';

export default function Hero() {
    return (
        <div className="w-full max-w-[1400px] px-4 md:px-10 lg:px-40 py-6 md:py-12 mx-auto">
            <div
                className="relative w-full overflow-hidden rounded-3xl bg-surface min-h-[600px] flex items-center justify-center p-8 lg:p-16 bg-cover bg-center shadow-2xl border border-white/5"
                style={{ backgroundImage: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.4) 100%), url("https://lh3.googleusercontent.com/aida-public/AB6AXuAtcQhPNwCDIw0LTrgmWiIOtCgC6PUg_CvSycF1b9fHRaCpydKAftKcIEjwBzUi1pd2ZXqzrpIXcqEGkopmlNwr3O6Iqo-qsJrwtx5EB5_cwwGJrH6qJNlKAIERDq15vvOUFegmb0BCviVt8_LJCWT86d7iaadSMwUArqB6V8L3MPrm8AQkPqyN9t52nlNjVaqFni51ozo1QQYbhOQgtsK7K9meddBTUqL2WAx-ub_ESHizMrh9_C3dlW0c0ZGANjmC_nX9IbRYK88")' }}
            >
                <div className="relative z-10 flex flex-col gap-8 text-center max-w-4xl items-center">
                    <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-black/60 text-primary border border-primary/30 text-xs font-bold uppercase tracking-[0.15em] backdrop-blur-md shadow-lg">
                        <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                        Opened Daily 11am - 10pm
                    </span>
                    <h1 className="text-white text-5xl md:text-7xl lg:text-8xl font-black leading-[1] tracking-tight drop-shadow-xl">
                        Taste of <br /><span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-[#F5E08C] to-primary">Elegance</span>
                    </h1>
                    <p className="text-gray-300 text-lg md:text-xl font-light max-w-2xl leading-relaxed drop-shadow-md">
                        Experience modern gastronomy in a sophisticated setting. Hand-crafted dishes made from locally sourced ingredients.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-5 mt-4 w-full sm:w-auto">
                        <button className="flex h-14 px-10 cursor-pointer items-center justify-center rounded-full bg-primary text-black text-base font-extrabold shadow-[0_0_20px_rgba(212,175,55,0.3)] hover:shadow-[0_0_30px_rgba(212,175,55,0.5)] hover:scale-105 transition-all duration-300">
                            Reserve a Table
                        </button>
                        <Link to="/menu" className="flex h-14 px-10 cursor-pointer items-center justify-center rounded-full bg-white/5 backdrop-blur-md border border-white/20 text-white text-base font-bold hover:bg-white/10 hover:border-primary/50 hover:text-primary transition-all duration-300">
                            View Full Menu
                        </Link>
                    </div>
                </div>
                <div className="absolute bottom-0 left-0 w-full h-32 bg-gradient-to-t from-black via-black/80 to-transparent"></div>
            </div>
        </div>
    );
}
