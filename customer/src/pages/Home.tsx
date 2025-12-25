import Hero from '../components/sections/Hero';
import PromotionalDeals from '../components/sections/PromotionalDeals';
import MenuPreview from '../components/sections/MenuPreview';
import Features from '../components/sections/Features';
import Heritage from '../components/sections/Heritage';
import Testimonials from '../components/sections/Testimonials';
import DownloadApp from '../components/sections/DownloadApp';

export default function Home() {
    return (
        <>
            <Hero />
            <PromotionalDeals />
            <MenuPreview />
            <Features />
            <DownloadApp />
            <Heritage />
            <Testimonials />
        </>
    );
}
