import { RESTAURANT_CONFIG } from '../../config/restaurant';
import { useCachedImage } from '../../hooks/useCachedImage';
import { Star } from 'lucide-react';

function TestimonialCard({ testimonial }: { testimonial: typeof RESTAURANT_CONFIG.testimonials[0] }) {
    const { cachedUrl: avatar } = useCachedImage(testimonial.image);

    return (
        <div className="max-w-3xl mx-auto flex flex-col items-center gap-8">
            <div className="flex gap-1.5 text-primary">
                {Array.from({ length: testimonial.rating }).map((_, i) => (
                    <Star key={i} className="fill-current" size={24} />
                ))}
            </div>
            <h3 className="text-2xl md:text-4xl font-serif italic leading-snug text-body">
                "{testimonial.quote}"
            </h3>
            <div className="flex flex-col items-center gap-3">
                <div className="size-16 rounded-full bg-dark border-2 border-primary/50 p-1">
                    <div
                        className="w-full h-full rounded-full bg-cover bg-center"
                        style={{ backgroundImage: `url("${avatar}")` }}
                    ></div>
                </div>
                <div className="text-base text-center">
                    <p className="font-bold text-main">{testimonial.name}</p>
                    <p className="text-primary text-sm uppercase tracking-wide font-medium">{testimonial.role}</p>
                </div>
            </div>
        </div>
    );
}

export default function Testimonials() {
    return (
        <div className="w-full py-20 text-center px-4 bg-darker border-t border-dark/5">
            {RESTAURANT_CONFIG.testimonials.map((t, idx) => (
                <TestimonialCard key={idx} testimonial={t} />
            ))}
        </div>
    );
}
