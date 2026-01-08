import Button from '../../ui/Button';
import { Mail } from 'lucide-react';

export default function Newsletter() {
    return (
        <section className="w-full flex justify-center py-24 bg-surface border-b border-dark/10 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-primary/5 via-transparent to-transparent"></div>
            <div className="px-6 md:px-12 max-w-[700px] w-full text-center flex flex-col gap-8 relative z-10">
                <div className="flex flex-col gap-3">
                    <Mail size={36} className="text-primary mb-2" />
                    <h2 className="text-main text-3xl font-bold leading-tight">Join Our Community</h2>
                    <p className="text-muted text-base font-light">Subscribe to receive updates, special offers, and seasonal menu announcements directly to your inbox.</p>
                </div>
                <form className="flex flex-col sm:flex-row gap-4 w-full" onSubmit={(e) => e.preventDefault()}>
                    <input
                        className="flex-1 h-14 rounded-xl border border-dark/10 bg-dark/5 px-6 text-main placeholder:text-muted shadow-sm focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                        placeholder="Your email address"
                        required
                        type="email"
                    />
                    <Button className="shadow-sm">Subscribe</Button>
                </form>
            </div>
        </section>
    );
}
